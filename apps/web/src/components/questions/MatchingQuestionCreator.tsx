'use client';

import { useState } from 'react';

export interface MatchingPairs {
    items: Array<{ id: string; text: string }>;
    matches: Array<{ id: string; text: string }>;
    correctPairs: Array<{ itemId: string; matchId: string }>;
}

interface Props {
    value: MatchingPairs | null;
    onChange: (value: MatchingPairs) => void;
}

export default function MatchingQuestionCreator({ value, onChange }: Props) {
    const [items, setItems] = useState(value?.items || []);
    const [matches, setMatches] = useState(value?.matches || []);
    const [correctPairs, setCorrectPairs] = useState(value?.correctPairs || []);

    const updateValue = (newItems?: typeof items, newMatches?: typeof matches, newPairs?: typeof correctPairs) => {
        onChange({
            items: newItems || items,
            matches: newMatches || matches,
            correctPairs: newPairs || correctPairs,
        });
    };

    const addItem = () => {
        const newItems = [...items, { id: `item_${Date.now()}`, text: '' }];
        setItems(newItems);
        updateValue(newItems);
    };

    const updateItem = (idx: number, text: string) => {
        const newItems = [...items];
        newItems[idx].text = text;
        setItems(newItems);
        updateValue(newItems);
    };

    const removeItem = (idx: number) => {
        const itemId = items[idx].id;
        const newItems = items.filter((_, i) => i !== idx);
        const newPairs = correctPairs.filter(p => p.itemId !== itemId);
        setItems(newItems);
        setCorrectPairs(newPairs);
        updateValue(newItems, undefined, newPairs);
    };

    const addMatch = () => {
        const newMatches = [...matches, { id: `match_${Date.now()}`, text: '' }];
        setMatches(newMatches);
        updateValue(undefined, newMatches);
    };

    const updateMatch = (idx: number, text: string) => {
        const newMatches = [...matches];
        newMatches[idx].text = text;
        setMatches(newMatches);
        updateValue(undefined, newMatches);
    };

    const removeMatch = (idx: number) => {
        const matchId = matches[idx].id;
        const newMatches = matches.filter((_, i) => i !== idx);
        const newPairs = correctPairs.filter(p => p.matchId !== matchId);
        setMatches(newMatches);
        setCorrectPairs(newPairs);
        updateValue(undefined, newMatches, newPairs);
    };

    const setPair = (itemId: string, matchId: string) => {
        const newPairs = correctPairs.filter(p => p.itemId !== itemId);
        if (matchId) {
            newPairs.push({ itemId, matchId });
        }
        setCorrectPairs(newPairs);
        updateValue(undefined, undefined, newPairs);
    };

    return (
        <div className="space-y-6">
            {/* Items Column */}
            <div>
                <div className="flex justify-between items-center mb-3">
                    <h3 className="text-lg font-semibold">Items (Left Column)</h3>
                    <button
                        type="button"
                        onClick={addItem}
                        className="text-sm bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700"
                    >
                        + Add Item
                    </button>
                </div>
                <div className="space-y-2">
                    {items.map((item, idx) => (
                        <div key={item.id} className="flex gap-2">
                            <span className="w-8 text-center font-medium">
                                {String.fromCharCode(65 + idx)}.
                            </span>
                            <input
                                type="text"
                                value={item.text}
                                onChange={(e) => updateItem(idx, e.target.value)}
                                placeholder="Enter item text"
                                className="flex-1 px-3 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                            />
                            <button
                                type="button"
                                onClick={() => removeItem(idx)}
                                className="text-red-600 hover:text-red-700 px-2"
                            >
                                ✕
                            </button>
                        </div>
                    ))}
                </div>
            </div>

            {/* Matches Column */}
            <div>
                <div className="flex justify-between items-center mb-3">
                    <h3 className="text-lg font-semibold">Matches (Right Column)</h3>
                    <button
                        type="button"
                        onClick={addMatch}
                        className="text-sm bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700"
                    >
                        + Add Match
                    </button>
                </div>
                <div className="space-y-2">
                    {matches.map((match, idx) => (
                        <div key={match.id} className="flex gap-2">
                            <span className="w-8 text-center font-medium">{idx + 1}.</span>
                            <input
                                type="text"
                                value={match.text}
                                onChange={(e) => updateMatch(idx, e.target.value)}
                                placeholder="Enter match text"
                                className="flex-1 px-3 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                            />
                            <button
                                type="button"
                                onClick={() => removeMatch(idx)}
                                className="text-red-600 hover:text-red-700 px-2"
                            >
                                ✕
                            </button>
                        </div>
                    ))}
                </div>
            </div>

            {/* Correct Pairs */}
            {items.length > 0 && matches.length > 0 && (
                <div>
                    <h3 className="text-lg font-semibold mb-3">Correct Pairings</h3>
                    <div className="space-y-2">
                        {items.map((item, idx) => {
                            const pair = correctPairs.find(p => p.itemId === item.id);
                            return (
                                <div key={item.id} className="flex items-center gap-3">
                                    <span className="w-8 font-medium text-center">
                                        {String.fromCharCode(65 + idx)}.
                                    </span>
                                    <span className="flex-1">{item.text || '(empty)'}</span>
                                    <span className="text-gray-500">→</span>
                                    <select
                                        value={pair?.matchId || ''}
                                        onChange={(e) => setPair(item.id, e.target.value)}
                                        className="flex-1 px-3 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                                    >
                                        <option value="">Select match...</option>
                                        {matches.map((match, mIdx) => (
                                            <option key={match.id} value={match.id}>
                                                {mIdx + 1}. {match.text}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Preview */}
            {items.length > 0 && matches.length > 0 && (
                <div className="mt-6 p-4 bg-gray-50 rounded-lg">
                    <h4 className="font-semibold mb-2">Preview</h4>
                    <p className="text-sm text-gray-600">
                        Students will match {items.length} items with {matches.length} options.
                        {correctPairs.length < items.length && (
                            <span className="text-orange-600 ml-2">
                                ⚠️ {items.length - correctPairs.length} items need pairing
                            </span>
                        )}
                    </p>
                </div>
            )}
        </div>
    );
}
