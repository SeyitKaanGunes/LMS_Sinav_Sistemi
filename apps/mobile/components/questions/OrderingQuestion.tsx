import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import DraggableFlatList, {
    ScaleDecorator,
    RenderItemParams,
} from 'react-native-draggable-flatlist';

interface OrderingQuestionProps {
    questionData: {
        items: string[];
        correctOrder: number[];
    };
    onAnswer: (answer: { order: number[] }) => void;
    initialAnswer?: { order: number[] };
    disabled?: boolean;
}

interface OrderItem {
    id: number;
    text: string;
}

export default function OrderingQuestion({
    questionData,
    onAnswer,
    initialAnswer,
    disabled = false,
}: OrderingQuestionProps) {
    // Initialize items based on initial answer or default order
    const initialItems = (initialAnswer?.order || questionData.items.map((_, i) => i)).map(
        (index) => ({
            id: index,
            text: questionData.items[index],
        })
    );

    const [items, setItems] = useState<OrderItem[]>(initialItems);

    const handleReorder = (data: OrderItem[]) => {
        setItems(data);
        const order = data.map((item) => item.id);
        onAnswer({ order });
    };

    const renderItem = ({ item, drag, isActive }: RenderItemParams<OrderItem>) => {
        return (
            <ScaleDecorator>
                <TouchableOpacity
                    onLongPress={disabled ? undefined : drag}
                    disabled={disabled || isActive}
                    style={[
                        styles.itemContainer,
                        isActive && styles.itemActive,
                        disabled && styles.itemDisabled,
                    ]}
                    activeOpacity={0.8}
                >
                    <View style={styles.dragHandle}>
                        <Text style={styles.dragIcon}>☰</Text>
                    </View>
                    <View style={styles.itemContent}>
                        <Text style={[styles.itemText, disabled && styles.textDisabled]}>
                            {item.text}
                        </Text>
                    </View>
                </TouchableOpacity>
            </ScaleDecorator>
        );
    };

    return (
        <View style={styles.container}>
            <Text style={styles.instruction}>
                Long press and drag to arrange items in the correct order:
            </Text>

            <DraggableFlatList
                data={items}
                onDragEnd={({ data }) => handleReorder(data)}
                keyExtractor={(item) => String(item.id)}
                renderItem={renderItem}
                containerStyle={styles.listContainer}
                activationDistance={10}
            />

            {disabled && (
                <Text style={styles.disabledNotice}>Answer submitted. Reordering disabled.</Text>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginVertical: 8,
    },
    instruction: {
        fontSize: 14,
        color: '#6B7280',
        marginBottom: 12,
    },
    listContainer: {
        flex: 0,
    },
    itemContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 8,
        padding: 16,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: '#E5E7EB',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
    },
    itemActive: {
        backgroundColor: '#EFF6FF',
        borderColor: '#3B82F6',
        shadowOpacity: 0.15,
        shadowRadius: 8,
        elevation: 4,
    },
    itemDisabled: {
        backgroundColor: '#F9FAFB',
        opacity: 0.7,
    },
    dragHandle: {
        width: 32,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    dragIcon: {
        fontSize: 18,
        color: '#9CA3AF',
    },
    itemContent: {
        flex: 1,
    },
    itemText: {
        fontSize: 16,
        color: '#111827',
        lineHeight: 22,
    },
    textDisabled: {
        color: '#6B7280',
    },
    disabledNotice: {
        fontSize: 12,
        color: '#9CA3AF',
        fontStyle: 'italic',
        marginTop: 8,
    },
});
