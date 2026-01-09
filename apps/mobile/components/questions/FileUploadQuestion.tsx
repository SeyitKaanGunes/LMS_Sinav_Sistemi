import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';

interface FileUploadQuestionProps {
    questionData: {
        instructions: string;
        allowedFileTypes: string[];
        maxFileSizeMB: number;
        maxFiles: number;
    };
    onAnswer: (answer: { files: any[] }) => void;
    initialAnswer?: { files: any[] };
    disabled?: boolean;
}

export default function FileUploadQuestion({
    questionData,
    onAnswer,
    initialAnswer,
    disabled = false,
}: FileUploadQuestionProps) {
    const [selectedFiles, setSelectedFiles] = useState<any[]>(initialAnswer?.files || []);

    const handleFilePick = async () => {
        if (selectedFiles.length >= questionData.maxFiles) {
            Alert.alert(
                'Maximum Files Reached',
                `You can only upload ${questionData.maxFiles} file(s)`
            );
            return;
        }

        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: '*/*',
                copyToCacheDirectory: true,
                multiple: questionData.maxFiles > 1,
            });

            if (result.canceled) return;

            const files = result.assets || [result];
            const validFiles: any[] = [];
            const errors: string[] = [];

            for (const file of files) {
                // Check file size
                const fileSizeMB = (file.size || 0) / (1024 * 1024);
                if (fileSizeMB > questionData.maxFileSizeMB) {
                    errors.push(`${file.name}: exceeds ${questionData.maxFileSizeMB} MB`);
                    continue;
                }

                // Check file type
                const extension = file.name.split('.').pop()?.toLowerCase();
                if (!extension || !questionData.allowedFileTypes.includes(extension)) {
                    errors.push(
                        `${file.name}: type not allowed (allowed: ${questionData.allowedFileTypes.join(', ')})`
                    );
                    continue;
                }

                validFiles.push(file);
            }

            if (errors.length > 0) {
                Alert.alert('Some Files Rejected', errors.join('\n'));
            }

            if (validFiles.length > 0) {
                const newFiles = [...selectedFiles, ...validFiles].slice(
                    0,
                    questionData.maxFiles
                );
                setSelectedFiles(newFiles);
                onAnswer({ files: newFiles });
            }
        } catch (error) {
            console.error('File picker error:', error);
            Alert.alert('Error', 'Failed to pick files');
        }
    };

    const removeFile = (index: number) => {
        const newFiles = selectedFiles.filter((_, i) => i !== index);
        setSelectedFiles(newFiles);
        onAnswer({ files: newFiles });
    };

    const formatFileSize = (bytes: number) => {
        if (!bytes) return '0 B';
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    };

    return (
        <ScrollView style={styles.container} nestedScrollEnabled>
            {/* Instructions */}
            <View style={styles.instructionsBox}>
                <Text style={styles.instructionsText}>{questionData.instructions}</Text>
            </View>

            {/* Requirements */}
            <View style={styles.requirementsBox}>
                <Text style={styles.requirementText}>
                    <Text style={styles.bold}>Allowed types:</Text>{' '}
                    {questionData.allowedFileTypes.join(', ')}
                </Text>
                <Text style={styles.requirementText}>
                    <Text style={styles.bold}>Max size:</Text> {questionData.maxFileSizeMB} MB per file
                </Text>
                <Text style={styles.requirementText}>
                    <Text style={styles.bold}>Max files:</Text> {questionData.maxFiles}
                </Text>
            </View>

            {/* Selected Files */}
            {selectedFiles.length > 0 && (
                <View style={styles.filesContainer}>
                    {selectedFiles.map((file, idx) => (
                        <View key={idx} style={styles.fileItem}>
                            <View style={styles.fileInfo}>
                                <Text style={styles.fileName} numberOfLines={1}>
                                    {file.name}
                                </Text>
                                <Text style={styles.fileSize}>{formatFileSize(file.size)}</Text>
                            </View>
                            {!disabled && (
                                <TouchableOpacity
                                    onPress={() => removeFile(idx)}
                                    style={styles.removeButton}
                                >
                                    <Text style={styles.removeButtonText}>✕</Text>
                                </TouchableOpacity>
                            )}
                        </View>
                    ))}
                </View>
            )}

            {/* Upload Button */}
            {!disabled && selectedFiles.length < questionData.maxFiles && (
                <TouchableOpacity style={styles.uploadButton} onPress={handleFilePick}>
                    <Text style={styles.uploadIcon}>📁</Text>
                    <Text style={styles.uploadText}>
                        Tap to upload file{questionData.maxFiles > 1 ? 's' : ''}
                    </Text>
                    <Text style={styles.uploadSubtext}>
                        {selectedFiles.length} / {questionData.maxFiles} file(s) selected
                    </Text>
                </TouchableOpacity>
            )}

            {disabled && selectedFiles.length === 0 && (
                <Text style={styles.noFilesText}>No files uploaded</Text>
            )}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        marginVertical: 8,
    },
    instructionsBox: {
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        borderRadius: 8,
        padding: 12,
        marginBottom: 12,
    },
    instructionsText: {
        fontSize: 14,
        color: '#1E3A8A',
        lineHeight: 20,
    },
    requirementsBox: {
        marginBottom: 12,
    },
    requirementText: {
        fontSize: 13,
        color: '#6B7280',
        marginBottom: 4,
    },
    bold: {
        fontWeight: '600',
        color: '#374151',
    },
    filesContainer: {
        marginBottom: 12,
    },
    fileItem: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F9FAFB',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        borderRadius: 8,
        padding: 12,
        marginBottom: 8,
    },
    fileInfo: {
        flex: 1,
    },
    fileName: {
        fontSize: 14,
        fontWeight: '500',
        color: '#111827',
        marginBottom: 2,
    },
    fileSize: {
        fontSize: 12,
        color: '#6B7280',
    },
    removeButton: {
        padding: 8,
        marginLeft: 8,
    },
    removeButtonText: {
        fontSize: 18,
        color: '#EF4444',
    },
    uploadButton: {
        borderWidth: 2,
        borderStyle: 'dashed',
        borderColor: '#D1D5DB',
        borderRadius: 8,
        padding: 24,
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
    },
    uploadIcon: {
        fontSize: 32,
        marginBottom: 8,
    },
    uploadText: {
        fontSize: 14,
        fontWeight: '500',
        color: '#374151',
        marginBottom: 4,
    },
    uploadSubtext: {
        fontSize: 12,
        color: '#6B7280',
    },
    noFilesText: {
        fontSize: 14,
        color: '#9CA3AF',
        fontStyle: 'italic',
        textAlign: 'center',
        marginTop: 8,
    },
});
