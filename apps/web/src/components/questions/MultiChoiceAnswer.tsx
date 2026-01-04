'use client';

import { useState } from 'react';

interface Option {
    id: string;
    text: string;
}

interface Props {
    value: string[];
    options: Option[];
    onChange: (selected: string[]) => void;
    disabled?: boolean;
}

export default function MultiChoiceAnswerComponent({
    value,
    options,
    onChange,
    disabled = false,
}: Props) {
    const toggleOption = (optionId: string) => {
        if (disabled) return;

        const newSelected = value.includes(optionId)
            ? value.filter((id) => id !== optionId)
            : [...value, optionId];

        onChange(newSelected);
    };

    return (
        <div className="space-y-3">
            <p className="text-sm text-gray-600 mb-3">
                ℹ️ Select all that apply
            </p>

            {options.map((option) => (
                <label
                    key={option.id}
                    className={`flex items-start gap-3 p-4 border rounded-lg cursor-pointer transition ${value.includes(option.id)
                            ? 'border-blue-500 bg-blue-50'
                            : 'border-gray-300 hover:border-gray-400 bg-white'
                        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                    <input
                        type="checkbox"
                        checked={value.includes(option.id)}
                        onChange={() => toggleOption(option.id)}
                        disabled={disabled}
                        className="mt-1 h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                    />
                    <span className="flex-1 text-gray-900">{option.text}</span>
                </label>
            ))}
        </div>
    );
}
