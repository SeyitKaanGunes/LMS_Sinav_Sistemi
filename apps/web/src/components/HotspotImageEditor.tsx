'use client';

import { useRef, useEffect, useState } from 'react';

interface Hotspot {
    x: number;
    y: number;
    radius: number;
    label: string;
    isCorrect: boolean;
}

interface HotspotImageEditorProps {
    imageUrl: string;
    imageWidth: number;
    imageHeight: number;
    hotspots: Hotspot[];
    onHotspotsChange: (hotspots: Hotspot[]) => void;
    editable?: boolean;
}

export default function HotspotImageEditor({
    imageUrl,
    imageWidth,
    imageHeight,
    hotspots,
    onHotspotsChange,
    editable = true,
}: HotspotImageEditorProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [image, setImage] = useState<HTMLImageElement | null>(null);
    const [selectedHotspot, setSelectedHotspot] = useState<number | null>(null);
    const [hoveredHotspot, setHoveredHotspot] = useState<number | null>(null);
    const [isAddingHotspot, setIsAddingHotspot] = useState(false);

    // Load image
    useEffect(() => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => setImage(img);
        img.src = imageUrl;
    }, [imageUrl]);

    // Draw canvas
    useEffect(() => {
        if (!canvasRef.current || !image) return;

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Draw image
        ctx.drawImage(image, 0, 0, imageWidth, imageHeight);

        // Draw hotspots
        hotspots.forEach((hotspot, index) => {
            const isSelected = index === selectedHotspot;
            const isHovered = index === hoveredHotspot;

            // Draw circle
            ctx.beginPath();
            ctx.arc(hotspot.x, hotspot.y, hotspot.radius, 0, 2 * Math.PI);

            if (isSelected) {
                ctx.strokeStyle = '#3b82f6';
                ctx.lineWidth = 3;
                ctx.fillStyle = 'rgba(59, 130, 246, 0.2)';
            } else if (isHovered) {
                ctx.strokeStyle = '#60a5fa';
                ctx.lineWidth = 2;
                ctx.fillStyle = 'rgba(96, 165, 250, 0.15)';
            } else if (hotspot.isCorrect) {
                ctx.strokeStyle = '#10b981';
                ctx.lineWidth = 2;
                ctx.fillStyle = 'rgba(16, 185, 129, 0.15)';
            } else {
                ctx.strokeStyle = '#ef4444';
                ctx.lineWidth = 2;
                ctx.fillStyle = 'rgba(239, 68, 68, 0.15)';
            }

            ctx.fill();
            ctx.stroke();

            // Draw label
            if (hotspot.label) {
                ctx.fillStyle = isSelected ? '#3b82f6' : '#1f2937';
                ctx.font = 'bold 14px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(hotspot.label, hotspot.x, hotspot.y);
            }

            // Draw index
            ctx.fillStyle = 'white';
            ctx.fillRect(hotspot.x - 15, hotspot.y - hotspot.radius - 20, 30, 20);
            ctx.fillStyle = hotspot.isCorrect ? '#10b981' : '#ef4444';
            ctx.font = 'bold 12px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`#${index + 1}`, hotspot.x, hotspot.y - hotspot.radius - 10);
        });
    }, [image, hotspots, selectedHotspot, hoveredHotspot, imageWidth, imageHeight]);

    const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
        if (!editable || !canvasRef.current) return;

        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * imageWidth;
        const y = ((e.clientY - rect.top) / rect.height) * imageHeight;

        // Check if clicked on existing hotspot
        const clickedIndex = hotspots.findIndex((h) => {
            const distance = Math.sqrt((h.x - x) ** 2 + (h.y - y) ** 2);
            return distance <= h.radius;
        });

        if (clickedIndex !== -1) {
            setSelectedHotspot(clickedIndex);
            setIsAddingHotspot(false);
        } else if (isAddingHotspot) {
            // Add new hotspot
            const newHotspot: Hotspot = {
                x: Math.round(x),
                y: Math.round(y),
                radius: 30,
                label: `Spot ${hotspots.length + 1}`,
                isCorrect: false,
            };
            onHotspotsChange([...hotspots, newHotspot]);
            setSelectedHotspot(hotspots.length);
            setIsAddingHotspot(false);
        }
    };

    const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
        if (!canvasRef.current) return;

        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * imageWidth;
        const y = ((e.clientY - rect.top) / rect.height) * imageHeight;

        // Check if hovering over hotspot
        const hoveredIndex = hotspots.findIndex((h) => {
            const distance = Math.sqrt((h.x - x) ** 2 + (h.y - y) ** 2);
            return distance <= h.radius;
        });

        setHoveredHotspot(hoveredIndex !== -1 ? hoveredIndex : null);

        // Change cursor
        canvas.style.cursor = hoveredIndex !== -1 || isAddingHotspot ? 'pointer' : 'default';
    };

    const updateSelectedHotspot = (updates: Partial<Hotspot>) => {
        if (selectedHotspot === null) return;

        const newHotspots = [...hotspots];
        newHotspots[selectedHotspot] = { ...newHotspots[selectedHotspot], ...updates };
        onHotspotsChange(newHotspots);
    };

    const deleteSelectedHotspot = () => {
        if (selectedHotspot === null) return;

        const newHotspots = hotspots.filter((_, index) => index !== selectedHotspot);
        onHotspotsChange(newHotspots);
        setSelectedHotspot(null);
    };

    return (
        <div className="space-y-4">
            {/* Canvas */}
            <div className="relative border-2 border-gray-300 dark:border-gray-600 rounded-lg overflow-hidden">
                <canvas
                    ref={canvasRef}
                    width={imageWidth}
                    height={imageHeight}
                    onClick={handleCanvasClick}
                    onMouseMove={handleCanvasMouseMove}
                    className="max-w-full h-auto"
                    style={{ display: 'block' }}
                />

                {isAddingHotspot && (
                    <div className="absolute top-2 left-2 bg-blue-500 text-white px-3 py-1 rounded text-sm">
                        Click on image to add hotspot
                    </div>
                )}
            </div>

            {/* Controls */}
            {editable && (
                <div className="space-y-4">
                    {/* Add Hotspot Button */}
                    <button
                        onClick={() => setIsAddingHotspot(!isAddingHotspot)}
                        className={`btn ${isAddingHotspot ? 'btn-secondary' : 'btn-primary'}`}
                    >
                        {isAddingHotspot ? '✕ Cancel' : '+ Add Hotspot'}
                    </button>

                    {/* Selected Hotspot Editor */}
                    {selectedHotspot !== null && (
                        <div className="card bg-blue-50 dark:bg-blue-900/20 p-4">
                            <h4 className="font-semibold mb-3">Edit Hotspot #{selectedHotspot + 1}</h4>

                            <div className="space-y-3">
                                <div>
                                    <label className="label">Label</label>
                                    <input
                                        type="text"
                                        value={hotspots[selectedHotspot].label}
                                        onChange={(e) => updateSelectedHotspot({ label: e.target.value })}
                                        className="input"
                                    />
                                </div>

                                <div>
                                    <label className="label">Radius (pixels)</label>
                                    <input
                                        type="number"
                                        value={hotspots[selectedHotspot].radius}
                                        onChange={(e) => updateSelectedHotspot({ radius: parseInt(e.target.value) || 30 })}
                                        className="input"
                                        min={10}
                                        max={100}
                                    />
                                </div>

                                <div className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        id={`correct-${selectedHotspot}`}
                                        checked={hotspots[selectedHotspot].isCorrect}
                                        onChange={(e) => updateSelectedHotspot({ isCorrect: e.target.checked })}
                                    />
                                    <label htmlFor={`correct-${selectedHotspot}`} className="text-sm font-medium">
                                        This is a correct answer
                                    </label>
                                </div>

                                <div className="text-xs text-gray-600 dark:text-gray-400">
                                    <strong>Position:</strong> ({hotspots[selectedHotspot].x}, {hotspots[selectedHotspot].y})
                                </div>

                                <button onClick={deleteSelectedHotspot} className="btn btn-danger btn-sm w-full">
                                    Delete Hotspot
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Hotspot List */}
                    <div className="card p-4">
                        <h4 className="font-semibold mb-2">Hotspots ({hotspots.length})</h4>
                        <div className="space-y-1 text-sm">
                            {hotspots.map((hotspot, index) => (
                                <div
                                    key={index}
                                    onClick={() => setSelectedHotspot(index)}
                                    className={`p-2 rounded cursor-pointer flex items-center justify-between ${index === selectedHotspot
                                            ? 'bg-blue-100 dark:bg-blue-900/30'
                                            : 'hover:bg-gray-100 dark:hover:bg-gray-700'
                                        }`}
                                >
                                    <span>
                                        #{index + 1}: {hotspot.label}
                                    </span>
                                    <span className={`text-xs font-medium ${hotspot.isCorrect ? 'text-green-600' : 'text-red-600'}`}>
                                        {hotspot.isCorrect ? '✓ Correct' : '✗ Wrong'}
                                    </span>
                                </div>
                            ))}
                            {hotspots.length === 0 && (
                                <p className="text-gray-500 text-center py-2">No hotspots yet. Click "Add Hotspot" to start.</p>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
