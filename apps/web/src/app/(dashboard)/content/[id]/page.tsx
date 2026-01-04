'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useLocale } from '@/context/LocaleContext';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import LoadingSpinner from '@/components/LoadingSpinner';

export default function ContentViewPage() {
  const { id } = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const courseId = searchParams.get('courseId');
  const { t } = useLocale();
  const { isStudent } = useAuth();

  const [content, setContent] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');
  const [originalNote, setOriginalNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteMessage, setNoteMessage] = useState<string | null>(null);
  const [progress, setProgress] = useState<any>(null);
  const [isCompleted, setIsCompleted] = useState(false);

  useEffect(() => {
    loadContent();
    loadNote();
    loadProgress();
  }, [id]);

  const loadContent = async () => {
    try {
      // We need to fetch content from module contents
      // For now, we'll get course and find the content
      if (courseId) {
        const { course } = await api.getCourse(courseId);
        let foundContent = null;
        for (const module of course.modules || []) {
          const c = module.contents?.find((c: any) => c.id === id);
          if (c) {
            foundContent = { ...c, module, course };
            break;
          }
        }
        if (foundContent) {
          setContent(foundContent);
        } else {
          router.push('/courses');
        }
      }
    } catch (error) {
      console.error('Failed to load content:', error);
      router.push('/courses');
    } finally {
      setLoading(false);
    }
  };

  const loadNote = async () => {
    try {
      const { note: existingNote } = await api.getNote(id as string);
      if (existingNote) {
        setNote(existingNote.text);
        setOriginalNote(existingNote.text);
      }
    } catch (error) {
      // Note might not exist yet, that's okay
    }
  };

  const loadProgress = async () => {
    try {
      const { progress: prog } = await api.getContentProgress(id as string);
      if (prog) {
        setProgress(prog);
        setIsCompleted(prog.completed);
      }
    } catch (error) {
      // Progress might not exist yet
    }
  };

  const handleSaveNote = async () => {
    setSavingNote(true);
    setNoteMessage(null);
    try {
      if (note.trim()) {
        await api.saveNote(id as string, note);
        setOriginalNote(note);
        setNoteMessage(t('noteSaved'));
      } else if (originalNote) {
        await api.deleteNote(id as string);
        setOriginalNote('');
        setNoteMessage(t('noteDeleted'));
      }
    } catch (error) {
      console.error('Failed to save note:', error);
    } finally {
      setSavingNote(false);
      setTimeout(() => setNoteMessage(null), 3000);
    }
  };

  const handleMarkComplete = async () => {
    try {
      await api.markContentComplete(id as string);
      setIsCompleted(true);
    } catch (error) {
      console.error('Failed to mark complete:', error);
    }
  };

  const getYouTubeEmbedUrl = (url: string) => {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    if (match && match[2].length === 11) {
      return `https://www.youtube.com/embed/${match[2]}`;
    }
    return url;
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (!content) return null;

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
  const fileUrl = content.filePath ? `${API_URL.replace('/api', '')}${content.filePath}` : null;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <Link
            href={courseId ? `/courses/${courseId}` : '/courses'}
            className="text-blue-600 hover:text-blue-700 text-sm mb-2 inline-block"
          >
            ← {t('back')}
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            {content.title}
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            {content.module?.title} • {content.course?.title}
          </p>
        </div>

        {isStudent && !isCompleted && (
          <button
            onClick={handleMarkComplete}
            className="btn btn-primary"
          >
            {t('markAsComplete')}
          </button>
        )}
        {isCompleted && (
          <span className="px-3 py-1 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 rounded-full text-sm">
            {t('completed')}
          </span>
        )}
      </div>

      {/* Content Viewer */}
      <div className="card">
        {content.type === 'VIDEO' && content.url && (
          <div className="aspect-video">
            <iframe
              src={getYouTubeEmbedUrl(content.url)}
              className="w-full h-full rounded-lg"
              allowFullScreen
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            />
          </div>
        )}

        {content.type === 'PDF' && fileUrl && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-gray-700 dark:text-gray-300">
                {t('pdf')}
              </span>
              <a
                href={fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary text-sm"
              >
                {t('viewDetails')} →
              </a>
            </div>
            <iframe
              src={fileUrl}
              className="w-full h-[600px] rounded-lg border dark:border-gray-700"
            />
          </div>
        )}
      </div>

      {/* Notes Section */}
      {isStudent && (
        <div className="card">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              {t('notes')}
            </h2>
            {noteMessage && (
              <span className="text-sm text-green-600 dark:text-green-400">
                {noteMessage}
              </span>
            )}
          </div>

          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('notePlaceholder')}
            className="input min-h-[150px] resize-y"
            rows={6}
          />

          <div className="mt-4 flex justify-end">
            <button
              onClick={handleSaveNote}
              disabled={savingNote || note === originalNote}
              className="btn btn-primary"
            >
              {savingNote ? t('loading') : t('save')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
