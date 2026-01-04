import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

interface Option {
    id: string;
    text: string;
}

interface Props {
    prompt: string;
    options: Option[];
    value: string[];
    onChange: (selected: string[]) => void;
    disabled?: boolean;
}

export default function MultiChoiceQuestion({
    prompt,
    options,
    value,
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
        <View style={styles.container}>
            <Text style={styles.prompt}>{prompt}</Text>
            <Text style={styles.hint}>ℹ️ Select all that apply</Text>

            <View style={styles.optionsContainer}>
                {options.map((option) => {
                    const isSelected = value.includes(option.id);

                    return (
                        <TouchableOpacity
                            key={option.id}
                            style={[
                                styles.option,
                                isSelected && styles.optionSelected,
                                disabled && styles.optionDisabled,
                            ]}
                            onPress={() => toggleOption(option.id)}
                            disabled={disabled}
                        >
                            <View
                                style={[
                                    styles.checkbox,
                                    isSelected && styles.checkboxSelected,
                                ]}
                            >
                                {isSelected && <Text style={styles.checkmark}>✓</Text>}
                            </View>
                            <Text
                                style={[
                                    styles.optionText,
                                    isSelected && styles.optionTextSelected,
                                ]}
                            >
                                {option.text}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        paddingVertical: 16,
    },
    prompt: {
        fontSize: 16,
        fontWeight: '600',
        color: '#1f2937',
        marginBottom: 8,
    },
    hint: {
        fontSize: 12,
        color: '#6b7280',
        marginBottom: 16,
    },
    optionsContainer: {
        gap: 12,
    },
    option: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        borderWidth: 2,
        borderColor: '#e5e7eb',
        borderRadius: 12,
        backgroundColor: '#ffffff',
    },
    optionSelected: {
        borderColor: '#3b82f6',
        backgroundColor: '#eff6ff',
    },
    optionDisabled: {
        opacity: 0.5,
    },
    checkbox: {
        width: 24,
        height: 24,
        borderWidth: 2,
        borderColor: '#d1d5db',
        borderRadius: 6,
        marginRight: 12,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#ffffff',
    },
    checkboxSelected: {
        borderColor: '#3b82f6',
        backgroundColor: '#3b82f6',
    },
    checkmark: {
        color: '#ffffff',
        fontSize: 16,
        fontWeight: 'bold',
    },
    optionText: {
        flex: 1,
        fontSize: 15,
        color: '#374151',
    },
    optionTextSelected: {
        color: '#1f2937',
        fontWeight: '500',
    },
});
