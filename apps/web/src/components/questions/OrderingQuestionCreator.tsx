'use client';

import { useState } from 'react';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';

interface OrderingQuestionCreatorProps {
    onSave: (data: any) => void;
    initialData?: any;
}

export default function OrderingQuestionCreator({ onSave, initialData }: OrderingQuestionCreatorProps) {
    const [items, setItems] = useState<string[]>(initialData?.items || ['', '']);
    const [correctOrder, setCorrectOrder] = useState<number[]>(
        initialData?.correctOrder || [0, 1]
    );
    const [partialCredit, setPartialCredit] = useState(
        initialData?.partialCredit ?? true
    );

    const addItem = () => {
        setItems([...items, '']);
        setCorrectOrder([...correctOrder, items.length]);
    };

    const removeItem = (index: number) => {
        if (items.length <= 2) {
            alert('At least 2 items are required');
            return;
        }

        const newItems = items.filter((_, i) => i !== index);
        const newCorrectOrder = correctOrder
            .filter((pos) => pos !== index)
            .map((pos) => (pos > index ? pos - 1 : pos));

        setItems(newItems);
        setCorrectOrder(newCorrectOrder);
    };

    const updateItem = (index: number, value: string) => {
        const newItems = [...items];
        newItems[index] = value;
        setItems(newItems);
    };

    const handleDragEnd = (result: DropResult) => {
        if (!result.destination) return;

        const newOrder = Array.from(correctOrder);
        const [removed] = newOrder.splice(result.source.index, 1);
        newOrder.splice(result.destination.index, 0, removed);

        setCorrectOrder(newOrder);
    };

    const handleSave = () => {
        // Validate
        if (items.some((item) => !item.trim())) {
            alert('All items must have content');
            return;
        }

        onSave({
            items,
            correctOrder,
            partialCredit,
        });
    };

    return (
        <div className="space-y-6">
            <div>
                <h3 className="text-lg font-semibold mb-4">Ordering Question</h3>
                <p className="text-sm text-gray-600 mb-4">
                    Students will drag items into the correct order. Set the items and their correct order below.
                </p>
            </div>

            {/* Items Input */}
            <div>
                <label className="block text-sm font-medium mb-2">Items</label>
                <div className="space-y-2">
                    {items.map((item, index) => (
                        <div key={index} className="flex gap-2">
                            <div className="flex-1">
                                <input
                                    type="text"
                                    value={item}
                                    onChange={(e) => updateItem(index, e.target.value)}
                                    placeholder={`Item ${index + 1}`}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() => removeItem(index)}
                                disabled={items.length <= 2}
                                className="px-3 py-2 text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-50"
                            >
                                ✕
                            </button>
                        </div>
                    ))}
                </div>
                <button
                    type="button"
                    onClick={addItem}
                    className="mt-2 px-4 py-2 text-sm bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100"
                >
                    + Add Item
                </button>
            </div>

            {/* Correct Order */}
            <div>
                <label className="block text-sm font-medium mb-2">
                    Correct Order (Drag to arrange)
                </label>
                <div className="bg-gray-50 p-4 rounded-lg">
                    <DragDropContext onDragEnd={handleDragEnd}>
                        <Droppable droppableId="correct-order">
                            {(provided) => (
                                <div
                                    {...provided.droppableProps}
                                    ref={provided.innerRef}
                                    className="space-y-2"
                                >
                                    {correctOrder.map((itemIndex, position) => (
                                        <Draggable
                                            key={itemIndex}
                                            draggableId={String(itemIndex)}
                                            index={position}
                                        >
                                            {(provided, snapshot) => (
                                                <div
                                                    ref={provided.innerRef}
                                                    {...provided.draggableProps}
                                                    {...provided.dragHandleProps}
                                                    className={`p-3 bg-white border rounded-lg flex items-center gap-3 ${snapshot.isDragging ? 'shadow-lg' : ''
                                                        }`}
                                                >
                                                    <div className="text-gray-400">
                                                        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                                                            <path d="M7 2a2 2 0 1 0 .001 4.001A2 2 0 0 0 7 2zm0 6a2 2 0 1 0 .001 4.001A2 2 0 0 0 7 8zm0 6a2 2 0 1 0 .001 4.001A2 2 0 0 0 7 14zm6-8a2 2 0 1 0-.001-4.001A2 2 0 0 0 13 6zm0 2a2 2 0 1 0 .001 4.001A2 2 0 0 0 13 8zm0 6a2 2 0 1 0 .001 4.001A2 2 0 0 0 13 14z" />
                                                        </svg>
                                                    </div>
                                                    <div className="flex-1">
                                                        <span className="text-sm font-medium text-gray-700">
                                                            #{position + 1}:
                                                        </span>{' '}
                                                        <span className="text-gray-900">
                                                            {items[itemIndex] || `Item ${itemIndex + 1}`}
                                                        </span>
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
                </div>
            </div>

            {/* Grading Options */}
            <div>
                <label className="flex items-center gap-2">
                    <input
                        type="checkbox"
                        checked={partialCredit}
                        onChange={(e) => setPartialCredit(e.target.checked)}
                        className="w-4 h-4"
                    />
                    <span className="text-sm font-medium">Award partial credit</span>
                </label>
                <p className="text-xs text-gray-500 mt-1 ml-6">
                    {partialCredit
                        ? 'Students get points for each item in the correct position'
                        : 'Students must get all items in correct order (all-or-nothing)'}
                </p>
            </div>

            {/* Save Button */}
            <div className="flex justify-end">
                <button
                    type="button"
                    onClick={handleSave}
                    className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                    Save Question
                </button>
            </div>
        </div>
    );
}
