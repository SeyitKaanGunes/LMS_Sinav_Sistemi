'use client';

import { useState } from 'react';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';

interface OrderingAnswerProps {
    questionData: {
        items: string[];
        correctOrder: number[];
    };
    onAnswer: (answer: { order: number[] }) => void;
    initialAnswer?: { order: number[] };
    disabled?: boolean;
}

export default function OrderingAnswer({
    questionData,
    onAnswer,
    initialAnswer,
    disabled = false,
}: OrderingAnswerProps) {
    const [currentOrder, setCurrentOrder] = useState<number[]>(
        initialAnswer?.order || questionData.items.map((_, i) => i)
    );

    const handleDragEnd = (result: DropResult) => {
        if (!result.destination || disabled) return;

        const newOrder = Array.from(currentOrder);
        const [removed] = newOrder.splice(result.source.index, 1);
        newOrder.splice(result.destination.index, 0, removed);

        setCurrentOrder(newOrder);
        onAnswer({ order: newOrder });
    };

    return (
        <div className="space-y-4">
            <p className="text-sm text-gray-600">
                Drag items to arrange them in the correct order:
            </p>

            <DragDropContext onDragEnd={handleDragEnd}>
                <Droppable droppableId="student-answer">
                    {(provided, snapshot) => (
                        <div
                            {...provided.droppableProps}
                            ref={provided.innerRef}
                            className={`space-y-2 p-4 rounded-lg border-2 border-dashed ${snapshot.isDraggingOver
                                    ? 'border-blue-400 bg-blue-50'
                                    : 'border-gray-300'
                                }`}
                        >
                            {currentOrder.map((itemIndex, position) => (
                                <Draggable
                                    key={itemIndex}
                                    draggableId={String(itemIndex)}
                                    index={position}
                                    isDragDisabled={disabled}
                                >
                                    {(provided, snapshot) => (
                                        <div
                                            ref={provided.innerRef}
                                            {...provided.draggableProps}
                                            {...provided.dragHandleProps}
                                            className={`p-4 bg-white rounded-lg shadow-sm border flex items-center gap-3 transition-all ${snapshot.isDragging
                                                    ? 'shadow-lg border-blue-400 rotate-2'
                                                    : 'border-gray-200'
                                                } ${disabled ? 'cursor-default' : 'cursor-move'}`}
                                        >
                                            <div className={`text-lg font-bold ${disabled ? 'text-gray-400' : 'text-gray-500'}`}>
                                                {position + 1}
                                            </div>
                                            {!disabled && (
                                                <div className="text-gray-400">
                                                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                                                        <path d="M7 2a2 2 0 1 0 .001 4.001A2 2 0 0 0 7 2zm0 6a2 2 0 1 0 .001 4.001A2 2 0 0 0 7 8zm0 6a2 2 0 1 0 .001 4.001A2 2 0 0 0 7 14zm6-8a2 2 0 1 0-.001-4.001A2 2 0 0 0 13 6zm0 2a2 2 0 1 0 .001 4.001A2 2 0 0 0 13 8zm0 6a2 2 0 1 0 .001 4.001A2 2 0 0 0 13 14z" />
                                                    </svg>
                                                </div>
                                            )}
                                            <div className="flex-1 text-gray-900">
                                                {questionData.items[itemIndex]}
                                            </div>
                                        </div>
                                    )}
                                </Draggable>
                            ))}
                            {provided.placeholder}
                        </div>
                    )}
                </Droppable>
            </DragDropContext>

            {disabled && (
                <p className="text-sm text-gray-500 italic">
                    Answer submitted. Drag disabled.
                </p>
            )}
        </div>
    );
}
