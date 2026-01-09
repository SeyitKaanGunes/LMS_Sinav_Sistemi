'use client';

import { useRef, useEffect, useState } from 'react';

interface Hotspot {
    x: number;
    y: number;
    radius: number;
    label: string;
}

interface HotspotViewerProps {
    imageUrl: string;
    imageWidth: number;
    imageHeight: number;
    hotspots: Hotspot[];
    selectedHotspots: number[];
    onSelectionChange: (selected: number[]) => void;
    isMultiple: boolean;
    disabled?: boolean;
}

export default function HotspotViewer({
    imageUrl,
    imageWidth,
    imageHeight,
    hotspots,
    selectedHotspots,
    onSelectionChange,
    isMultiple,
    disabled = false,
}: HotspotViewerProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [image, setImage] = useState<HTMLImageElement | null>(null);
    const [hoveredHotspot, setHoveredHotspot] = useState<number | null>(null);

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
            const isSelected = selectedHotspots.includes(index);
            const isHovered = index === hoveredHotspot;

            // Draw circle
            ctx.beginPath();
            ctx.arc(hotspot.x, hotspot.y, hotspot.radius, 0, 2 * Math.PI);

            if (isSelected) {
                ctx.strokeStyle = '#3b82f6';
                ctx.lineWidth = 3;
                ctx.fillStyle = 'rgba(59, 130, 246, 0.3)';
            } else if (isHovered) {
                ctx.strokeStyle = '#60a5fa';
                ctx.lineWidth = 2;
                ctx.fillStyle = 'rgba(96, 165, 250, 0.2)';
            } else {
                // Default: Always visible but subtle
                ctx.strokeStyle = '#eab308'; // Yellow-500
                ctx.lineWidth = 2;
                ctx.setLineDash([5, 5]); // Dashed line
                ctx.fillStyle = 'rgba(234, 179, 8, 0.2)'; // Yellowish fill
            }

            ctx.fill();
            ctx.stroke();
            ctx.setLineDash([]); // Reset dash for next items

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
            ctx.fillStyle = isSelected ? '#3b82f6' : '#6b7280';
            ctx.font = 'bold 12px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`#${index + 1}`, hotspot.x, hotspot.y - hotspot.radius - 10);
        });
    }, [image, hotspots, selectedHotspots, hoveredHotspot, imageWidth, imageHeight]);

    const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
        if (disabled || !canvasRef.current) return;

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
            if (isMultiple) {
                // Multiple selection: toggle
                if (selectedHotspots.includes(clickedIndex)) {
                    onSelectionChange(selectedHotspots.filter(i => i !== clickedIndex));
                } else {
                    onSelectionChange([...selectedHotspots, clickedIndex]);
                }
            } else {
                // Single selection
                onSelectionChange([clickedIndex]);
            }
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
        canvas.style.cursor = hoveredIndex !== -1 && !disabled ? 'pointer' : 'default';
    };

    return (
        <div className="space-y-3">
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

                {!disabled && (
                    <div className="absolute top-2 left-2 bg-blue-500 text-white px-3 py-1 rounded text-sm">
                        {isMultiple ? '🖱️ Click to select multiple' : '🖱️ Click to select one'}
                    </div>
                )}
            </div>

            {/* Selected Info */}
            {selectedHotspots.length > 0 && (
                <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded text-sm">
                    <strong>Selected:</strong> {selectedHotspots.map(i => hotspots[i]?.label || `#${i + 1}`).join(', ')}
                </div>
            )}
        </div>
    );
}
