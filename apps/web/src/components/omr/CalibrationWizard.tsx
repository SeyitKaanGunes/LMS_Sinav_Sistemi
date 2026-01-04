'use client';

import { useState, useRef, useEffect } from 'react';
import { ReferencePoints, CalibrationConfig, calculateGridFromPoints } from '@/lib/omr-config';

interface CalibrationWizardProps {
    imageUrl: string;
    imageWidth: number;
    imageHeight: number;
    onComplete: (config: CalibrationConfig) => void;
    onCancel: () => void;
}

type CalibrationStep = 'bookletA' | 'q1a' | 'q1e' | 'q52a' | 'q53a' | 'preview';

const stepInstructions: Record<CalibrationStep, string> = {
    bookletA: 'Kitapçık A şıkkının merkezine tıklayın (sol üst)',
    q1a: 'Soru 1 - A şıkkının merkezine tıklayın (ilk soru, ilk şık)',
    q1e: 'Soru 1 - E şıkkının merkezine tıklayın (ilk soru, son şık)',
    q52a: 'Soru 52 - A şıkkının merkezine tıklayın (1. sütunun son sorusu)',
    q53a: 'Soru 53 - A şıkkının merkezine tıklayın (2. sütunun ilk sorusu)',
    preview: 'Tespit edilen grid\'i kontrol edin',
};

export default function CalibrationWizard({
    imageUrl,
    imageWidth,
    imageHeight,
    onComplete,
    onCancel,
}: CalibrationWizardProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [step, setStep] = useState<CalibrationStep>('bookletA');
    const [points, setPoints] = useState<Partial<ReferencePoints>>({});
    const [templateName, setTemplateName] = useState('My Template');
    const [vSpacingAdjust, setVSpacingAdjust] = useState(1.0); // Vertical spacing multiplier
    const [hSpacingAdjust, setHSpacingAdjust] = useState(1.0); // Horizontal spacing multiplier

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d')!;
        const img = new Image();
        img.onload = () => {
            canvas.width = img.width;
            canvas.height = img.height;
            ctx.drawImage(img, 0, 0);
            drawMarkers(ctx);
        };
        img.src = imageUrl;
    }, [imageUrl, points, step, vSpacingAdjust, hSpacingAdjust]);

    const drawMarkers = (ctx: CanvasRenderingContext2D) => {
        // Debug: log all points when in preview
        if (step === 'preview') {
            console.log('Calibration points:', points);
            console.log('Image dimensions:', { imageWidth, imageHeight });
            console.log('Canvas dimensions:', { width: ctx.canvas.width, height: ctx.canvas.height });
        }

        // Draw collected points
        Object.entries(points).forEach(([key, point]) => {
            if (point) {
                ctx.fillStyle = '#22c55e';
                ctx.beginPath();
                ctx.arc(point.x, point.y, 8, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = '#fff';
                ctx.font = '12px Arial';
                ctx.fillText(key, point.x + 12, point.y + 4);
            }
        });

        // Draw grid preview if in preview mode
        if (step === 'preview' && isComplete()) {
            const grid = calculateGridFromPoints(points as ReferencePoints, imageWidth, imageHeight);

            // Debug: log grid info
            console.log('Grid calculated:', {
                startY: grid.startY,
                hSpacing: grid.horizontalSpacing,
                vSpacing: grid.verticalSpacing,
                bubbleSize: grid.bubbleSize,
                columns: grid.columns
            });

            // Draw grid with more visible styling + SKEW COMPENSATION
            ctx.strokeStyle = 'rgba(255, 0, 0, 0.8)'; // Red, more visible
            ctx.lineWidth = 2;

            const skew = (grid.skewPerRow || 0) * hSpacingAdjust;
            const adjustedVSpacing = grid.verticalSpacing * vSpacingAdjust;
            const adjustedHSpacing = grid.horizontalSpacing * hSpacingAdjust;

            // Draw only first 15 rows for preview (less clutter)
            grid.columns.forEach((col, colIdx) => {
                const rowsToDraw = Math.min(col.questions, 20); // Show 20 rows
                for (let row = 0; row < rowsToDraw; row++) {
                    // Apply skew: X shifts right as row increases
                    const skewOffset = row * skew;

                    for (let opt = 0; opt < 5; opt++) {
                        const x = col.startX + skewOffset + opt * adjustedHSpacing;
                        const y = grid.startY + row * adjustedVSpacing;

                        ctx.strokeStyle = 'rgba(255, 0, 0, 0.8)';
                        ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.arc(x, y, grid.bubbleSize / 2, 0, Math.PI * 2);
                        ctx.stroke();

                        // Draw cross at center for first row
                        if (row === 0) {
                            ctx.beginPath();
                            ctx.moveTo(x - 5, y);
                            ctx.lineTo(x + 5, y);
                            ctx.moveTo(x, y - 5);
                            ctx.lineTo(x, y + 5);
                            ctx.stroke();
                        }
                    }
                }

                // Draw row 52 (last of first column) if this is first column
                if (colIdx === 0 && col.questions >= 52) {
                    const row51 = 51; // 0-indexed, so row 51 = question 52
                    const skewOffset52 = row51 * skew;

                    for (let opt = 0; opt < 5; opt++) {
                        const x = col.startX + skewOffset52 + opt * adjustedHSpacing;
                        const y = grid.startY + row51 * adjustedVSpacing;

                        ctx.strokeStyle = 'rgba(0, 255, 0, 0.9)'; // Green for row 52
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.arc(x, y, grid.bubbleSize / 2, 0, Math.PI * 2);
                        ctx.stroke();
                    }
                }
            });
        }
    };

    const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
        if (step === 'preview') return;

        const canvas = canvasRef.current!;
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;

        const x = (e.clientX - rect.left) * scaleX;
        const y = (e.clientY - rect.top) * scaleY;

        setPoints(prev => ({ ...prev, [step]: { x, y } }));

        // Auto-advance to next step
        const steps: CalibrationStep[] = ['bookletA', 'q1a', 'q1e', 'q52a', 'q53a', 'preview'];
        const currentIndex = steps.indexOf(step);
        if (currentIndex < steps.length - 1) {
            setStep(steps[currentIndex + 1]);
        }
    };

    const isComplete = (): boolean => {
        return !!(points.bookletA && points.q1a && points.q1e && points.q52a && points.q53a);
    };

    const handleSave = () => {
        if (!isComplete()) return;

        const baseGrid = calculateGridFromPoints(points as ReferencePoints, imageWidth, imageHeight);

        // Apply user adjustments to the grid
        const adjustedGrid = {
            ...baseGrid,
            verticalSpacing: baseGrid.verticalSpacing * vSpacingAdjust,
            horizontalSpacing: baseGrid.horizontalSpacing * hSpacingAdjust,
            skewPerRow: (baseGrid.skewPerRow || 0) * hSpacingAdjust,
        };

        const config: CalibrationConfig = {
            id: `template_${Date.now()}`,
            name: templateName,
            imageWidth,
            imageHeight,
            referencePoints: points as ReferencePoints,
            calculatedGrid: adjustedGrid,
            createdAt: new Date().toISOString(),
        };

        onComplete(config);
    };

    return (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-gray-800 rounded-lg max-w-6xl w-full max-h-[90vh] overflow-hidden flex flex-col">
                {/* Header */}
                <div className="p-4 border-b border-gray-200 dark:border-gray-700">
                    <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                        Calibration Wizard
                    </h2>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                        {stepInstructions[step]}
                    </p>

                    {/* Progress */}
                    <div className="flex gap-2 mt-3">
                        {(['bookletA', 'q1a', 'q1e', 'q52a', 'q53a'] as const).map((s) => (
                            <div
                                key={s}
                                className={`h-2 flex-1 rounded ${points[s]
                                    ? 'bg-green-500'
                                    : s === step
                                        ? 'bg-blue-500'
                                        : 'bg-gray-300 dark:bg-gray-600'
                                    }`}
                            />
                        ))}
                    </div>
                </div>

                {/* Canvas */}
                <div className="flex-1 overflow-auto p-4 bg-gray-100 dark:bg-gray-900">
                    <canvas
                        ref={canvasRef}
                        onClick={handleCanvasClick}
                        className="max-w-full h-auto cursor-crosshair mx-auto border-2 border-gray-300 dark:border-gray-600"
                    />
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-gray-200 dark:border-gray-700">
                    {step === 'preview' && (
                        <div className="mb-4 p-3 bg-gray-100 dark:bg-gray-700 rounded-lg">
                            <div className="text-sm font-medium mb-2 text-gray-700 dark:text-gray-300">
                                Fine-tune Ayarları (Grid hizalanamıyorsa kullan)
                            </div>
                            <div className="flex gap-6 flex-wrap">
                                <div className="flex items-center gap-2">
                                    <span className="text-sm text-gray-600 dark:text-gray-400">Dikey:</span>
                                    <button
                                        onClick={() => setVSpacingAdjust(v => Math.max(0.8, v - 0.01))}
                                        className="px-2 py-1 bg-gray-200 dark:bg-gray-600 rounded hover:bg-gray-300"
                                    >
                                        -
                                    </button>
                                    <span className="w-16 text-center text-sm font-mono">
                                        {(vSpacingAdjust * 100).toFixed(0)}%
                                    </span>
                                    <button
                                        onClick={() => setVSpacingAdjust(v => Math.min(1.2, v + 0.01))}
                                        className="px-2 py-1 bg-gray-200 dark:bg-gray-600 rounded hover:bg-gray-300"
                                    >
                                        +
                                    </button>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-sm text-gray-600 dark:text-gray-400">Yatay:</span>
                                    <button
                                        onClick={() => setHSpacingAdjust(v => Math.max(0.8, v - 0.01))}
                                        className="px-2 py-1 bg-gray-200 dark:bg-gray-600 rounded hover:bg-gray-300"
                                    >
                                        -
                                    </button>
                                    <span className="w-16 text-center text-sm font-mono">
                                        {(hSpacingAdjust * 100).toFixed(0)}%
                                    </span>
                                    <button
                                        onClick={() => setHSpacingAdjust(v => Math.min(1.2, v + 0.01))}
                                        className="px-2 py-1 bg-gray-200 dark:bg-gray-600 rounded hover:bg-gray-300"
                                    >
                                        +
                                    </button>
                                </div>
                                <button
                                    onClick={() => { setVSpacingAdjust(1.0); setHSpacingAdjust(1.0); }}
                                    className="text-sm text-blue-600 hover:underline"
                                >
                                    Sıfırla
                                </button>
                            </div>
                        </div>
                    )}

                    <div className="flex gap-3">
                        <button onClick={onCancel} className="btn btn-secondary">
                            Cancel
                        </button>

                        {step === 'preview' && (
                            <>
                                <input
                                    type="text"
                                    value={templateName}
                                    onChange={(e) => setTemplateName(e.target.value)}
                                    placeholder="Template name..."
                                    className="flex-1 px-3 py-2 border rounded dark:bg-gray-700 dark:border-gray-600"
                                />
                                <button onClick={handleSave} className="btn btn-primary">
                                    Save & Use Template
                                </button>
                            </>
                        )}

                        {step !== 'preview' && Object.keys(points).length > 0 && (
                            <button
                                onClick={() => setStep('preview')}
                                className="btn btn-secondary ml-auto"
                            >
                                Skip to Preview
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
