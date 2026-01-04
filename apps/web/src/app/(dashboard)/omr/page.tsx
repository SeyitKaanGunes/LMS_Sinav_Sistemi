'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@/context/LocaleContext';
import CalibrationWizard from '@/components/omr/CalibrationWizard';
import { CalibrationConfig, getCalibrationTemplates, saveCalibrationTemplate } from '@/lib/omr-config';
import type { Point } from '@/lib/omr-processor';
import { api } from '@/lib/api';

export default function OMRScannerPage() {
    const router = useRouter();
    const { t } = useLocale();
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<string | null>(null);
    const [processing, setProcessing] = useState(false);
    const [result, setResult] = useState<any>(null);
    const [showCalibration, setShowCalibration] = useState(false);
    const [calibrationConfig, setCalibrationConfig] = useState<CalibrationConfig | null>(null);
    const [imageDimensions, setImageDimensions] = useState({ width: 0, height: 0 });

    // Answer key state
    const [answerKey, setAnswerKey] = useState<string>('');
    const [showAnswerKeyInput, setShowAnswerKeyInput] = useState(false);
    const [scoreResult, setScoreResult] = useState<any>(null);

    // Perspective correction state
    const [showPerspective, setShowPerspective] = useState(false);
    const [perspectiveCorners, setPerspectiveCorners] = useState<Point[]>([]);
    const [selectingCorner, setSelectingCorner] = useState<number>(0);
    const [autoDetecting, setAutoDetecting] = useState(false);
    const imageRef = useRef<HTMLImageElement>(null);

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file && file.type.startsWith('image/')) {
            setSelectedFile(file);
            const reader = new FileReader();
            reader.onload = () => {
                const dataUrl = reader.result as string;
                setPreview(dataUrl);

                // Get actual image dimensions
                const img = new Image();
                img.onload = () => {
                    setImageDimensions({ width: img.width, height: img.height });
                };
                img.src = dataUrl;
            };
            reader.readAsDataURL(file);
            setResult(null);
        }
    };

    const handleProcess = async () => {
        if (!selectedFile || !preview) return;

        setProcessing(true);
        try {
            const { OMRProcessor } = await import('@/lib/omr-processor');
            const processor = new OMRProcessor();

            // Note: perspectiveCorners are cleared after applying correction to preview
            // So no need to apply again here - the preview image is already corrected

            if (calibrationConfig) {
                processor.setCalibration(calibrationConfig);
            }

            const omrResult = await processor.processImage(preview);

            setResult({
                scanId: `scan_${Date.now()}`,
                timestamp: new Date().toISOString(),
                templateId: calibrationConfig?.id || 'default',
                booklet: omrResult.booklet,
                classNumber: omrResult.classNumber,
                studentNumber: omrResult.studentNumber,
                answers: omrResult.answers,
                quality: omrResult.quality,
            });
        } catch (error: any) {
            console.error('Processing error:', error);
            alert('Error processing form: ' + error.message);
        } finally {
            setProcessing(false);
        }
    };

    // Handle corner selection on image click
    const handleImageClick = async (e: React.MouseEvent<HTMLImageElement>) => {
        if (!showPerspective || selectingCorner >= 4) return;

        const img = imageRef.current;
        if (!img) return;

        const rect = img.getBoundingClientRect();
        const scaleX = imageDimensions.width / rect.width;
        const scaleY = imageDimensions.height / rect.height;

        const x = (e.clientX - rect.left) * scaleX;
        const y = (e.clientY - rect.top) * scaleY;

        const newCorners = [...perspectiveCorners, { x, y }];
        setPerspectiveCorners(newCorners);
        setSelectingCorner(selectingCorner + 1);

        if (newCorners.length === 4) {
            setShowPerspective(false);
            // Apply perspective correction immediately
            await applyPerspectiveToPreview(newCorners);
            alert('Perspektif düzeltildi! Şimdi kalibre edebilirsiniz.');
        }
    };

    // Auto-detect corners
    const handleAutoDetect = async () => {
        if (!preview) return;

        setAutoDetecting(true);
        try {
            const { OMRProcessor } = await import('@/lib/omr-processor');
            const processor = new OMRProcessor();
            const corners = await processor.detectCorners(preview);

            if (corners) {
                setPerspectiveCorners(corners);
                setSelectingCorner(4);
                setShowPerspective(false);
                // Apply perspective correction immediately
                await applyPerspectiveToPreview(corners);
                alert('Köşeler tespit edildi ve perspektif düzeltildi!');
            } else {
                alert('Köşeler otomatik tespit edilemedi. Manuel olarak seçin.');
            }
        } catch (error) {
            console.error('Auto-detect error:', error);
            alert('Köşe tespiti hatası');
        } finally {
            setAutoDetecting(false);
        }
    };

    // Apply perspective correction and update preview
    const applyPerspectiveToPreview = async (corners: Point[]) => {
        if (!preview || corners.length !== 4) return;

        try {
            const { OMRProcessor } = await import('@/lib/omr-processor');
            const processor = new OMRProcessor();
            processor.setPerspectiveCorners(corners);

            // Get corrected image
            const correctedDataUrl = await processor.getCorrectedImage(preview);
            if (correctedDataUrl) {
                setPreview(correctedDataUrl);
                // Update dimensions
                const img = new Image();
                img.onload = () => {
                    setImageDimensions({ width: img.width, height: img.height });
                };
                img.src = correctedDataUrl;
                // Clear corners since image is now corrected
                setPerspectiveCorners([]);
                setSelectingCorner(0);
            }
        } catch (error) {
            console.error('Perspective correction error:', error);
        }
    };

    // Reset perspective selection
    const resetPerspective = () => {
        setPerspectiveCorners([]);
        setSelectingCorner(0);
    };

    const cornerLabels = ['Top-Left', 'Top-Right', 'Bottom-Right', 'Bottom-Left'];

    const handleCalibrationComplete = (config: CalibrationConfig) => {
        saveCalibrationTemplate(config);
        setCalibrationConfig(config);
        setShowCalibration(false);
        alert(`Template "${config.name}" saved!`);
    };

    // Calculate score by comparing student answers with answer key
    const calculateScore = (studentAnswers: any[], answerKey: string) => {
        const keyArray = answerKey.toUpperCase().split('');
        let correct = 0;
        let wrong = 0;
        let empty = 0;

        const details = studentAnswers.map((item, index) => {
            const studentAnswer = item.answer || '';
            const correctAnswer = keyArray[index] || '';
            const isCorrect = studentAnswer && studentAnswer === correctAnswer;

            if (!studentAnswer) {
                empty++;
            } else if (isCorrect) {
                correct++;
            } else {
                wrong++;
            }

            return {
                question: item.question,
                studentAnswer,
                correctAnswer,
                isCorrect,
                isEmpty: !studentAnswer,
            };
        });

        const total = studentAnswers.length;
        const percentage = total > 0 ? (correct / total) * 100 : 0;

        return {
            total,
            correct,
            wrong,
            empty,
            percentage: Math.round(percentage * 10) / 10,
            details,
        };
    };

    // Handle answer key submission
    const handleAnswerKeySubmit = () => {
        if (!result || !answerKey) return;

        const score = calculateScore(result.answers, answerKey);
        setScoreResult(score);
        setShowAnswerKeyInput(false);
    };

    const handleSubmit = async () => {
        if (!result) return;

        console.log('[OMR Submit] Starting submission...');
        console.log('[OMR Submit] Result data:', result);
        console.log('[OMR Submit] Preview available:', !!preview);

        try {
            const submitData = {
                templateId: result.templateId,
                scanData: {
                    booklet: result.booklet,
                    classNumber: result.classNumber,
                    studentNumber: result.studentNumber,
                    answers: result.answers,
                    quality: result.quality,
                },
                imageBase64: preview || undefined,
            };

            console.log('[OMR Submit] Sending data to API:', {
                ...submitData,
                imageBase64: submitData.imageBase64 ? '[BASE64_DATA]' : undefined
            });

            const response = await api.submitOMRScan(submitData);

            console.log('[OMR Submit] Response:', response);
            alert('OMR scan submitted successfully!');
            router.push('/dashboard');
        } catch (error: any) {
            console.error('[OMR Submit] Error:', error);
            console.error('[OMR Submit] Error message:', error.message);
            console.error('[OMR Submit] Error stack:', error.stack);
            alert('Error submitting: ' + (error.message || 'Unknown error'));
        }
    };

    return (
        <div className="max-w-6xl mx-auto">
            <div className="mb-8">
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
                    📷 OMR Scanner
                </h1>
                <p className="text-gray-600 dark:text-gray-400">
                    Upload an optical answer form to scan and process
                </p>
            </div>

            {!selectedFile && (
                <div className="card">
                    <label className="flex flex-col items-center justify-center h-64 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg cursor-pointer hover:border-blue-500 dark:hover:border-blue-400 transition-colors">
                        <div className="flex flex-col items-center text-center px-4">
                            <svg className="w-16 h-16 text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                            </svg>
                            <p className="text-lg font-medium text-gray-700 dark:text-gray-300 mb-2">
                                Click to upload answer form
                            </p>
                            <p className="text-sm text-gray-500 dark:text-gray-400">
                                PNG, JPG (max 10MB)
                            </p>
                        </div>
                        <input type="file" className="hidden" accept="image/*" onChange={handleFileSelect} />
                    </label>
                </div>
            )}

            {selectedFile && !result && (
                <div className="grid md:grid-cols-2 gap-6">
                    <div className="card">
                        <h2 className="text-lg font-semibold mb-4">Preview</h2>
                        <div className="relative">
                            {preview && (
                                <img
                                    ref={imageRef}
                                    src={preview}
                                    alt="Form"
                                    className={`w-full rounded-lg border ${showPerspective ? 'cursor-crosshair' : ''}`}
                                    onClick={handleImageClick}
                                />
                            )}
                            {/* Corner markers overlay */}
                            {perspectiveCorners.length > 0 && imageRef.current && (
                                <svg
                                    className="absolute top-0 left-0 w-full h-full pointer-events-none"
                                    viewBox={`0 0 ${imageDimensions.width} ${imageDimensions.height}`}
                                    preserveAspectRatio="none"
                                >
                                    {perspectiveCorners.map((corner, idx) => (
                                        <g key={idx}>
                                            <circle
                                                cx={corner.x}
                                                cy={corner.y}
                                                r={15}
                                                fill="#22c55e"
                                                stroke="#fff"
                                                strokeWidth={3}
                                            />
                                            <text
                                                x={corner.x}
                                                y={corner.y + 5}
                                                textAnchor="middle"
                                                fill="#fff"
                                                fontSize="14"
                                                fontWeight="bold"
                                            >
                                                {idx + 1}
                                            </text>
                                        </g>
                                    ))}
                                    {perspectiveCorners.length === 4 && (
                                        <polygon
                                            points={perspectiveCorners.map(c => `${c.x},${c.y}`).join(' ')}
                                            fill="rgba(34, 197, 94, 0.2)"
                                            stroke="#22c55e"
                                            strokeWidth={3}
                                        />
                                    )}
                                </svg>
                            )}
                        </div>
                        {showPerspective && (
                            <div className="mt-3 p-3 bg-blue-50 dark:bg-blue-900/30 rounded-lg">
                                <p className="text-sm text-blue-700 dark:text-blue-300">
                                    <strong>Step {selectingCorner + 1}/4:</strong> Click on {cornerLabels[selectingCorner]} corner of the form
                                </p>
                            </div>
                        )}
                    </div>

                    <div className="card">
                        <h2 className="text-lg font-semibold mb-4">Actions</h2>
                        <div className="space-y-2 text-sm mb-6">
                            <div className="flex justify-between">
                                <span className="text-gray-600 dark:text-gray-400">Name:</span>
                                <span className="font-medium">{selectedFile.name}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-600 dark:text-gray-400">Size:</span>
                                <span className="font-medium">{(selectedFile.size / 1024).toFixed(2)} KB</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-600 dark:text-gray-400">Dimensions:</span>
                                <span className="font-medium">{imageDimensions.width} x {imageDimensions.height}</span>
                            </div>
                            {perspectiveCorners.length === 4 && (
                                <div className="flex justify-between text-green-600 dark:text-green-400">
                                    <span>Perspective:</span>
                                    <span className="font-medium">4 corners set ✓</span>
                                </div>
                            )}
                            {calibrationConfig && (
                                <div className="flex justify-between text-green-600 dark:text-green-400">
                                    <span>Template:</span>
                                    <span className="font-medium">{calibrationConfig.name}</span>
                                </div>
                            )}
                        </div>

                        <div className="space-y-3">
                            {/* Perspective Correction Section */}
                            <div className="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                <h3 className="text-sm font-semibold mb-2 text-gray-700 dark:text-gray-300">
                                    📐 Perspective Correction
                                </h3>
                                <div className="flex gap-2">
                                    <button
                                        onClick={handleAutoDetect}
                                        disabled={autoDetecting}
                                        className="btn btn-secondary flex-1 text-sm py-2"
                                    >
                                        {autoDetecting ? 'Detecting...' : '🔄 Auto Detect'}
                                    </button>
                                    <button
                                        onClick={() => {
                                            resetPerspective();
                                            setShowPerspective(true);
                                        }}
                                        className="btn btn-secondary flex-1 text-sm py-2"
                                    >
                                        ✏️ Manual
                                    </button>
                                    {perspectiveCorners.length > 0 && (
                                        <button
                                            onClick={resetPerspective}
                                            className="btn btn-secondary text-sm py-2 px-3"
                                            title="Clear corners"
                                        >
                                            ✕
                                        </button>
                                    )}
                                </div>
                            </div>

                            <button onClick={() => setShowCalibration(true)} className="btn btn-secondary w-full">
                                🎯 Calibrate Bubbles
                            </button>
                            <button onClick={handleProcess} disabled={processing} className="btn btn-primary w-full">
                                {processing ? 'Processing...' : '🔍 Process Now'}
                            </button>
                            <button onClick={() => { setSelectedFile(null); setPreview(null); resetPerspective(); }} className="btn btn-secondary w-full">
                                Change File
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {result && (
                <div className="space-y-6">
                    <div className="card bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 bg-green-100 dark:bg-green-900/40 rounded-full flex items-center justify-center">
                                <svg className="w-6 h-6 text-green-600 dark:text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                            </div>
                            <div>
                                <h3 className="font-semibold text-green-900 dark:text-green-100">Form Processed Successfully</h3>
                                <p className="text-sm text-green-700 dark:text-green-300">Quality: {(result.quality.overall * 100).toFixed(0)}%</p>
                            </div>
                        </div>
                    </div>

                    {/* Score Display */}
                    {scoreResult && (
                        <div className="card bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800">
                            <h2 className="text-xl font-bold text-blue-900 dark:text-blue-100 mb-4">📊 Score Result</h2>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                                <div className="text-center p-3 bg-white dark:bg-gray-800 rounded-lg">
                                    <div className="text-3xl font-bold text-blue-600 dark:text-blue-400">{scoreResult.percentage}%</div>
                                    <div className="text-sm text-gray-600 dark:text-gray-400">Score</div>
                                </div>
                                <div className="text-center p-3 bg-white dark:bg-gray-800 rounded-lg">
                                    <div className="text-3xl font-bold text-green-600 dark:text-green-400">{scoreResult.correct}</div>
                                    <div className="text-sm text-gray-600 dark:text-gray-400">✓ Correct</div>
                                </div>
                                <div className="text-center p-3 bg-white dark:bg-gray-800 rounded-lg">
                                    <div className="text-3xl font-bold text-red-600 dark:text-red-400">{scoreResult.wrong}</div>
                                    <div className="text-sm text-gray-600 dark:text-gray-400">✗ Wrong</div>
                                </div>
                                <div className="text-center p-3 bg-white dark:bg-gray-800 rounded-lg">
                                    <div className="text-3xl font-bold text-gray-600 dark:text-gray-400">{scoreResult.empty}</div>
                                    <div className="text-sm text-gray-600 dark:text-gray-400">- Empty</div>
                                </div>
                            </div>
                            <div className="text-center text-lg font-semibold text-blue-900 dark:text-blue-100">
                                {scoreResult.correct} / {scoreResult.total} correct answers
                            </div>
                        </div>
                    )}

                    <div className="grid md:grid-cols-2 gap-6">
                        <div className="card">
                            <h2 className="text-lg font-semibold mb-4">Form Information</h2>
                            <div className="space-y-2">
                                <div className="flex justify-between">
                                    <span className="text-gray-600 dark:text-gray-400">Booklet:</span>
                                    <span className="font-medium">{result.booklet}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-gray-600 dark:text-gray-400">Class:</span>
                                    <span className="font-medium">{result.classNumber}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-gray-600 dark:text-gray-400">Student #:</span>
                                    <span className="font-medium">{result.studentNumber}</span>
                                </div>
                            </div>
                        </div>

                        <div className="card">
                            <h2 className="text-lg font-semibold mb-4">Answers ({result.answers.length})</h2>
                            <div className="grid grid-cols-5 gap-2 max-h-64 overflow-auto">
                                {scoreResult ? (
                                    scoreResult.details.map((detail: any) => (
                                        <div
                                            key={detail.question}
                                            className={`text-center p-2 rounded ${detail.isEmpty
                                                ? 'bg-gray-100 dark:bg-gray-800'
                                                : detail.isCorrect
                                                    ? 'bg-green-100 dark:bg-green-900/30 border border-green-300 dark:border-green-700'
                                                    : 'bg-red-100 dark:bg-red-900/30 border border-red-300 dark:border-red-700'
                                                }`}
                                        >
                                            <div className="text-xs text-gray-500 dark:text-gray-400">{detail.question}</div>
                                            <div className={`font-bold ${detail.isEmpty
                                                ? 'text-gray-400 dark:text-gray-500'
                                                : detail.isCorrect
                                                    ? 'text-green-600 dark:text-green-400'
                                                    : 'text-red-600 dark:text-red-400'
                                                }`}>
                                                {detail.studentAnswer || '-'}
                                                {detail.isCorrect && ' ✓'}
                                                {!detail.isEmpty && !detail.isCorrect && ' ✗'}
                                            </div>
                                            {scoreResult && detail.correctAnswer && (
                                                <div className="text-xs text-gray-500 dark:text-gray-400">({detail.correctAnswer})</div>
                                            )}
                                        </div>
                                    ))
                                ) : (
                                    result.answers.map((ans: any) => (
                                        <div key={ans.question} className="text-center p-2 bg-gray-100 dark:bg-gray-800 rounded">
                                            <div className="text-xs text-gray-500 dark:text-gray-400">{ans.question}</div>
                                            <div className="font-bold text-blue-600 dark:text-blue-400">{ans.answer || '-'}</div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="flex gap-4">
                        {!scoreResult && (
                            <button
                                onClick={() => setShowAnswerKeyInput(true)}
                                className="btn btn-secondary flex-1"
                            >
                                🔑 Enter Answer Key
                            </button>
                        )}
                        <button onClick={() => { setSelectedFile(null); setPreview(null); setResult(null); setScoreResult(null); setAnswerKey(''); }} className="btn btn-secondary flex-1">
                            Scan Another Form
                        </button>
                        <button onClick={handleSubmit} className="btn btn-primary flex-1">
                            ✓ Confirm & Submit
                        </button>
                    </div>
                </div>
            )}

            {showCalibration && preview && selectedFile && imageDimensions.width > 0 && (
                <CalibrationWizard
                    imageUrl={preview}
                    imageWidth={imageDimensions.width}
                    imageHeight={imageDimensions.height}
                    onComplete={handleCalibrationComplete}
                    onCancel={() => setShowCalibration(false)}
                />
            )}

            {/* Answer Key Input Modal */}
            {showAnswerKeyInput && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="card max-w-2xl w-full">
                        <h2 className="text-2xl font-bold mb-4">🔑 Enter Answer Key</h2>
                        <p className="text-gray-600 dark:text-gray-400 mb-4">
                            Enter the correct answers for each question (e.g., "ABCDEABCDE...").
                            Total questions: {result?.answers.length || 0}
                        </p>

                        <div className="mb-4">
                            <label className="block text-sm font-medium mb-2">
                                Answer Key (separate characters, e.g., ABCDEABCDE)
                            </label>
                            <textarea
                                value={answerKey}
                                onChange={(e) => setAnswerKey(e.target.value.toUpperCase())}
                                placeholder="Enter answers: ABCDEABCDE..."
                                className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-800 text-gray-900 dark:text-white font-mono"
                                rows={4}
                            />
                            <div className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                                Characters entered: {answerKey.length} / {result?.answers.length || 0}
                            </div>
                        </div>

                        <div className="flex gap-3">
                            <button
                                onClick={() => {
                                    setShowAnswerKeyInput(false);
                                    setAnswerKey('');
                                }}
                                className="btn btn-secondary flex-1"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleAnswerKeySubmit}
                                disabled={!answerKey}
                                className="btn btn-primary flex-1"
                            >
                                Calculate Score
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
