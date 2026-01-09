'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useLocale } from '@/context/LocaleContext';
import { api } from '@/lib/api';
import LoadingSpinner from '@/components/LoadingSpinner';
import HotspotViewer from '@/components/HotspotViewer';
import { useExamMode } from '@/hooks/useExamMode';
import { ExamModeBanner } from '@/components/ExamModeBanner';
import { ProctoringProvider, ProctoringOverlay, ProctoringSettings, IdentityVerification } from '@/components/proctoring';
import QuestionRenderer from '@/components/QuestionRenderer';

export default function QuizAttemptPage() {
  const { id } = useParams();
  const router = useRouter();
  const { canTakeQuizzes, isGuest, isAssistant } = useAuth();
  const { t } = useLocale();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState<any>(null);
  const [quiz, setQuiz] = useState<any>(null);
  const [questions, setQuestions] = useState<any[]>([]);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [examModeEnabled, setExamModeEnabled] = useState(false);
  const [allowedDomains, setAllowedDomains] = useState<string[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState<Record<string, boolean>>({});
  const [uploadedFiles, setUploadedFiles] = useState<Record<string, any[]>>({});

  // Proctoring state
  const [proctoringEnabled, setProctoringEnabled] = useState(false);
  const [proctoringSettings, setProctoringSettings] = useState<ProctoringSettings>({
    webcamRequired: false,
    screenShareRequired: false,
    identityVerification: false,
    recordingRequired: false,
    faceDetectionRequired: false,
  });
  const [proctoringReady, setProctoringReady] = useState(false);

  // Identity verification state
  const [identityVerificationRequired, setIdentityVerificationRequired] = useState(false);
  const [identityVerified, setIdentityVerified] = useState(false);
  const [identitySubmitting, setIdentitySubmitting] = useState(false);
  const [referenceFaceUrl, setReferenceFaceUrl] = useState<string | undefined>(undefined);

  // Exam mode hook - handles fullscreen, copy/paste blocking, devtools detection
  const { isFullscreen, warningCount, enterFullscreen } = useExamMode({
    enabled: examModeEnabled && !result, // Disable when quiz is completed
    allowedDomains,
    onViolation: (type, details) => {
      console.log(`[ExamMode] Violation: ${type}`, details);
      // Could send violations to backend here for auditing
    },
  });

  useEffect(() => {
    startQuiz();
  }, [id]);

  useEffect(() => {
    // Don't start timer until proctoring is ready (if enabled)
    if (timeRemaining <= 0 || result || (proctoringEnabled && !proctoringReady)) return;

    const timer = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [timeRemaining, result, proctoringEnabled, proctoringReady]);

  const startQuiz = async () => {
    try {
      const data = await api.startAttempt(id as string);
      setAttempt(data.attempt);
      setQuiz(data.quiz);
      setQuestions(data.questions);
      setTimeRemaining(data.quiz.durationMinutes * 60);

      // Enable exam mode if quiz has it enabled
      if (data.quiz.examModeEnabled) {
        setExamModeEnabled(true);
        // Parse allowed domains
        if (data.quiz.allowedDomainsJson) {
          try {
            const domains = JSON.parse(data.quiz.allowedDomainsJson);
            setAllowedDomains(domains);
          } catch {
            setAllowedDomains([]);
          }
        }
      }

      // Enable proctoring if quiz has it enabled
      if (data.quiz.proctoringEnabled) {
        setProctoringEnabled(true);
        setProctoringSettings({
          webcamRequired: data.quiz.webcamRequired ?? true,
          screenShareRequired: data.quiz.screenShareRequired ?? false,
          identityVerification: data.quiz.identityVerification ?? false,
          recordingRequired: data.quiz.recordingRequired ?? true,
          faceDetectionRequired: data.quiz.faceDetectionRequired ?? true,
        });

        // Check if identity verification is required
        if (data.quiz.identityVerification) {
          setIdentityVerificationRequired(true);
          // Check if user already verified for this attempt
          if (data.attempt.identityVerified) {
            setIdentityVerified(true);
          }
        } else {
          setIdentityVerified(true);
        }
      } else {
        // If proctoring is not enabled, mark as ready immediately
        setProctoringReady(true);
        setIdentityVerified(true);
      }
    } catch (err: any) {
      setError(err.message || 'Quiz başlatılamadı');
    } finally {
      setLoading(false);
    }
  };

  const handleAnswerChange = useCallback((questionId: string, answer: any) => {
    setAnswers((prev) => ({ ...prev, [questionId]: answer }));
  }, []);

  const handleFileUpload = useCallback(async (questionId: string, files: FileList) => {
    if (!attempt) return;

    setUploadingFiles(prev => ({ ...prev, [questionId]: true }));

    try {
      // Create a temporary answer to get answerId
      // First, we need to submit with empty files to create the answer record
      const fileArray = Array.from(files);

      // For now, store files in state and upload on submit
      // Or upload immediately if we have an answerId
      const uploadedFileData = await api.uploadAnswerFiles(
        attempt.id,
        questionId, // Use questionId as answerId for now
        fileArray
      );

      setUploadedFiles(prev => ({
        ...prev,
        [questionId]: uploadedFileData.files
      }));

      // Update answer with file metadata
      // We call setAnswers directly to avoid dependency on handleAnswerChange if it wasn't stable
      setAnswers((prev) => ({ ...prev, [questionId]: { files: uploadedFileData.files } }));
    } catch (error: any) {
      alert('Dosya yükleme hatası: ' + (error.message || 'Bilinmeyen hata'));
    } finally {
      setUploadingFiles(prev => ({ ...prev, [questionId]: false }));
    }
  }, [attempt]);

  const handleSubmit = useCallback(async () => {
    if (submitting || result) return;
    setSubmitting(true);

    try {
      const answerList = questions.map((q) => ({
        questionId: q.id,
        answer: answers[q.id] ?? null,
      }));

      const data = await api.submitAttempt(attempt.id, answerList);
      setResult(data.result);
    } catch (err: any) {
      setError(err.message || 'Gönderilemedi');
    } finally {
      setSubmitting(false);
    }
  }, [attempt, answers, questions, submitting, result]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Handle identity verification submission
  const handleIdentityVerification = useCallback(async (idDocument: File, faceCapture: File) => {
    if (!attempt) return;
    setIdentitySubmitting(true);

    try {
      const formData = new FormData();
      formData.append('idDocument', idDocument);
      formData.append('faceCapture', faceCapture);

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/proctoring/identity/${attempt.id}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${api.getToken() || ''}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Kimlik dogrulama gonderilemedi');
      }

      const data = await response.json();

      // Store the face capture URL for face recognition during exam
      if (data.verification?.faceCaptureUrl) {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
        const baseUrl = apiUrl.replace(/\/api$/, '');
        setReferenceFaceUrl(`${baseUrl}${data.verification.faceCaptureUrl}`);
      }

      setIdentityVerified(true);
    } catch (err: any) {
      throw new Error(err.message || 'Kimlik dogrulama hatasi');
    } finally {
      setIdentitySubmitting(false);
    }
  }, [attempt]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  // Block GUEST and ASSISTANT from taking quizzes
  if (!canTakeQuizzes) {
    return (
      <div className="card text-center py-12">
        <div className="text-6xl mb-4">🚫</div>
        <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
          {isGuest ? t('guestCannotTakeQuizzes') : t('assistantCannotTakeQuizzes')}
        </h2>
        <p className="text-gray-500 dark:text-gray-400 mb-6">
          {isGuest
            ? t('guestQuizMessage')
            : t('assistantQuizMessage')
          }
        </p>
        <button
          onClick={() => router.back()}
          className="btn btn-secondary"
        >
          {t('back')}
        </button>
      </div>
    );
  }

  if (error) {
    const quizId = id;
    return (
      <div className="card text-center py-12">
        <p className="text-red-600 dark:text-red-400 mb-4">{error}</p>
        {error.includes('SEB') && (
          <>
            <p className="text-gray-500 dark:text-gray-400 text-sm mb-4">
              {t('sebRequiredMessage')}
            </p>
            <button
              onClick={async () => {
                try {
                  const blob = await api.downloadSebConfig(quizId as string);
                  const url = window.URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `quiz-${quizId}-seb-config.seb`;
                  document.body.appendChild(a);
                  a.click();
                  window.URL.revokeObjectURL(url);
                  document.body.removeChild(a);
                } catch (err) {
                  console.error('SEB config download failed:', err);
                  alert('SEB config indirilemedi');
                }
              }}
              className="btn btn-primary mb-4"
            >
              📥 SEB Config İndir
            </button>
            <p className="text-xs text-gray-400 mb-4">
              İndirilen .seb dosyasını çift tıklayarak Safe Exam Browser'ı açın
            </p>
          </>
        )}
        <button
          onClick={() => router.back()}
          className="btn btn-secondary mt-4"
        >
          {t('back')}
        </button>
      </div>
    );
  }

  // Show identity verification screen if required and not yet verified
  if (identityVerificationRequired && !identityVerified && !result) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <IdentityVerification
          required={true}
          onComplete={handleIdentityVerification}
        />
      </div>
    );
  }

  if (result) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="card text-center">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
            Quiz Tamamlandı!
          </h1>
          <div className="text-6xl mb-4">
            {parseFloat(result.percentage) >= 70 ? '🎉' : '📝'}
          </div>
          <div className="space-y-2 mb-6">
            <p className="text-gray-600 dark:text-gray-400">
              {t('score')}: <span className="font-bold text-gray-900 dark:text-white">{result.scoreTotal}</span> / {result.maxScore}
            </p>
            <p className="text-gray-600 dark:text-gray-400">
              {t('percentage')}: <span className="font-bold text-gray-900 dark:text-white">%{result.percentage}</span>
            </p>
          </div>
          <button
            onClick={() => router.push('/courses')}
            className="btn btn-primary"
          >
            Derslere Dön
          </button>
        </div>
      </div>
    );
  }

  // Main quiz content JSX
  const quizContent = (
    <div className="max-w-3xl mx-auto">
      {/* Exam Mode Banner */}
      {examModeEnabled && (
        <ExamModeBanner
          warningCount={warningCount}
          isFullscreen={isFullscreen}
          onEnterFullscreen={enterFullscreen}
        />
      )}

      {/* Proctoring Waiting Screen */}
      {proctoringEnabled && !proctoringReady && (
        <div className="card mb-6 bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800">
          <div className="flex items-center gap-3">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-yellow-600"></div>
            <div>
              <h3 className="font-medium text-yellow-800 dark:text-yellow-200">
                Gozetim Sistemi Baslatiliyor
              </h3>
              <p className="text-sm text-yellow-600 dark:text-yellow-400">
                Kameraniza erisim izni vermeniz gerekmektedir. Quiz, gozetim sistemi hazir oldugunda baslatilacaktir.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Proctoring Overlay */}
      {proctoringEnabled && attempt && (
        <ProctoringOverlay
          attemptId={attempt.id}
          quizId={id as string}
          settings={proctoringSettings}
          referenceFaceUrl={referenceFaceUrl}
          onReady={() => setProctoringReady(true)}
          onError={(err) => setError(`Gozetim hatasi: ${err}`)}
        />
      )}

      {/* Header */}
      <div className="card mb-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">
              {quiz?.title}
            </h1>
            <p className="text-sm text-gray-500">
              {questions.length} soru
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm text-gray-500">{t('timeRemaining')}</p>
            <p className={`text-2xl font-bold ${timeRemaining < 60 ? 'text-red-600' : 'text-gray-900 dark:text-white'}`}>
              {formatTime(timeRemaining)}
            </p>
          </div>
        </div>
      </div>

      {/* Questions */}
      <div className="space-y-6">
        {questions.map((question, index) => (
          <div key={question.id} className="card">
            <div className="flex items-start space-x-3">
              <span className="flex-shrink-0 w-8 h-8 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-full flex items-center justify-center font-medium">
                {index + 1}
              </span>
              <div className="flex-1">
                <p className="text-gray-900 dark:text-white mb-4">
                  {question.prompt}
                </p>
                <QuestionRenderer
                  question={question}
                  answer={answers[question.id] || null} // Pass null if undefined to ensure controlled input
                  onAnswerChange={handleAnswerChange}
                  onFileUpload={handleFileUpload}
                  uploadingFiles={uploadingFiles[question.id]}
                  uploadedFiles={uploadedFiles[question.id]}
                  t={t as any}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Submit */}
      <div className="mt-6 flex justify-end">
        <button
          onClick={handleSubmit}
          disabled={submitting || (proctoringEnabled && !proctoringReady)}
          className="btn btn-primary"
        >
          {submitting ? t('loading') : t('submitQuiz')}
        </button>
      </div>
    </div>
  );

  // Wrap with ProctoringProvider if proctoring is enabled
  if (proctoringEnabled) {
    return (
      <ProctoringProvider>
        {quizContent}
      </ProctoringProvider>
    );
  }

  return quizContent;
}
