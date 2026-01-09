'use client';

import { useState } from 'react';

interface Variable {
    name: string;
    min: number;
    max: number;
    step?: number;
    decimals?: number;
    exclude?: number[];
    unit?: string;
}

interface VariableManagerProps {
    variables: Record<string, Omit<Variable, 'name'>>;
    onChange: (variables: Record<string, Omit<Variable, 'name'>>) => void;
}

export default function VariableManager({ variables, onChange }: VariableManagerProps) {
    const [newVarName, setNewVarName] = useState('');
    const [editingVar, setEditingVar] = useState<string | null>(null);

    const addVariable = () => {
        if (!newVarName || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(newVarName)) {
            alert('Invalid variable name. Use letters, numbers, and underscore only.');
            return;
        }

        if (variables[newVarName]) {
            alert('Variable already exists');
            return;
        }

        onChange({
            ...variables,
            [newVarName]: {
                min: 1,
                max: 10,
                decimals: 0,
            },
        });

        setNewVarName('');
        setEditingVar(newVarName);
    };

    const updateVariable = (varName: string, updates: Partial<Omit<Variable, 'name'>>) => {
        onChange({
            ...variables,
            [varName]: {
                ...variables[varName],
                ...updates,
            },
        });
    };

    const deleteVariable = (varName: string) => {
        const newVars = { ...variables };
        delete newVars[varName];
        onChange(newVars);
        if (editingVar === varName) {
            setEditingVar(null);
        }
    };

    const variableList = Object.keys(variables);

    return (
        <div className="space-y-4">
            {/* Add New Variable */}
            <div className="flex gap-2">
                <input
                    type="text"
                    value={newVarName}
                    onChange={(e) => setNewVarName(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && addVariable()}
                    className="input flex-1"
                    placeholder="Variable name (e.g., x, angle, mass)"
                />
                <button onClick={addVariable} className="btn btn-primary">
                    + Add Variable
                </button>
            </div>

            {/* Variable List */}
            {variableList.length === 0 ? (
                <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded text-center text-gray-500">
                    No variables yet. Add one to get started.
                </div>
            ) : (
                <div className="space-y-2">
                    {variableList.map((varName) => {
                        const varData = variables[varName];
                        const isEditing = editingVar === varName;

                        return (
                            <div
                                key={varName}
                                className={`border rounded-lg p-3 ${isEditing
                                        ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/10'
                                        : 'border-gray-300 dark:border-gray-600'
                                    }`}
                            >
                                {/* Variable Header */}
                                <div className="flex items-center justify-between mb-2">
                                    <button
                                        onClick={() => setEditingVar(isEditing ? null : varName)}
                                        className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                                    >
                                        {varName}
                                        {varData.unit && <span className="text-gray-500 ml-1">({varData.unit})</span>}
                                    </button>

                                    <div className="flex items-center gap-2">
                                        <span className="text-sm text-gray-600 dark:text-gray-400">
                                            [{varData.min}, {varData.max}]
                                        </span>
                                        <button
                                            onClick={() => deleteVariable(varName)}
                                            className="text-red-600 dark:text-red-400 hover:text-red-700 text-sm"
                                        >
                                            Delete
                                        </button>
                                    </div>
                                </div>

                                {/* Editing Panel */}
                                {isEditing && (
                                    <div className="space-y-3 mt-3 p-3 bg-white dark:bg-gray-800 rounded">
                                        {/* Min/Max */}
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="label text-xs">Minimum *</label>
                                                <input
                                                    type="number"
                                                    value={varData.min}
                                                    onChange={(e) => updateVariable(varName, { min: parseFloat(e.target.value) || 0 })}
                                                    className="input input-sm"
                                                    step="any"
                                                />
                                            </div>
                                            <div>
                                                <label className="label text-xs">Maximum *</label>
                                                <input
                                                    type="number"
                                                    value={varData.max}
                                                    onChange={(e) => updateVariable(varName, { max: parseFloat(e.target.value) || 10 })}
                                                    className="input input-sm"
                                                    step="any"
                                                />
                                            </div>
                                        </div>

                                        {/* Step & Decimals */}
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="label text-xs">Step (optional)</label>
                                                <input
                                                    type="number"
                                                    value={varData.step ?? ''}
                                                    onChange={(e) =>
                                                        updateVariable(varName, {
                                                            step: e.target.value ? parseFloat(e.target.value) : undefined,
                                                        })
                                                    }
                                                    className="input input-sm"
                                                    placeholder="Any value"
                                                    step="any"
                                                />
                                            </div>
                                            <div>
                                                <label className="label text-xs">Decimal Places</label>
                                                <input
                                                    type="number"
                                                    value={varData.decimals ?? 0}
                                                    onChange={(e) =>
                                                        updateVariable(varName, { decimals: parseInt(e.target.value) || 0 })
                                                    }
                                                    className="input input-sm"
                                                    min={0}
                                                    max={10}
                                                />
                                            </div>
                                        </div>

                                        {/* Unit */}
                                        <div>
                                            <label className="label text-xs">Unit (optional)</label>
                                            <input
                                                type="text"
                                                value={varData.unit ?? ''}
                                                onChange={(e) => updateVariable(varName, { unit: e.target.value || undefined })}
                                                className="input input-sm"
                                                placeholder="e.g., m, kg, degrees"
                                            />
                                        </div>

                                        {/* Exclude Values */}
                                        <div>
                                            <label className="label text-xs">Exclude Values (comma-separated)</label>
                                            <input
                                                type="text"
                                                value={varData.exclude?.join(', ') ?? ''}
                                                onChange={(e) => {
                                                    const values = e.target.value
                                                        .split(',')
                                                        .map((v) => parseFloat(v.trim()))
                                                        .filter((v) => !isNaN(v));
                                                    updateVariable(varName, { exclude: values.length > 0 ? values : undefined });
                                                }}
                                                className="input input-sm"
                                                placeholder="e.g., 0, 5, 10"
                                            />
                                        </div>

                                        {/* Info */}
                                        <div className="text-xs text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-900 p-2 rounded">
                                            <strong>Preview:</strong> Random value between {varData.min} and {varData.max}
                                            {varData.step && `, step ${varData.step}`}
                                            {varData.decimals !== undefined && `, ${varData.decimals} decimals`}
                                            {varData.exclude && `, excluding: ${varData.exclude.join(', ')}`}
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
