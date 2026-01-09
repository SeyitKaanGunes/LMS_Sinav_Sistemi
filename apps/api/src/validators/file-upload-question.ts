/**
 * File Upload Question Validator and Handler
 * Students upload files for manual instructor grading
 */

interface FileUploadQuestionData {
    instructions: string;           // Instructions for students
    allowedFileTypes: string[];     // e.g., ['pdf', 'jpg', 'png', 'docx']
    maxFileSizeMB: number;         // Max file size in MB
    maxFiles: number;              // Max number of files allowed
    requiresManualGrading: boolean; // Always true for file uploads
}

interface FileUploadAnswer {
    files: {
        filename: string;
        originalName: string;
        mimeType: string;
        sizeBytes: number;
        uploadedAt: Date;
    }[];
}

/**
 * Validate file upload question data
 */
export function validateFileUploadQuestion(data: any): {
    valid: boolean;
    error?: string;
    data?: FileUploadQuestionData;
} {
    if (!data.instructions || typeof data.instructions !== 'string' || !data.instructions.trim()) {
        return { valid: false, error: 'Instructions are required' };
    }

    const allowedFileTypes = data.allowedFileTypes || ['pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx'];

    if (!Array.isArray(allowedFileTypes) || allowedFileTypes.length === 0) {
        return { valid: false, error: 'At least one allowed file type is required' };
    }

    const maxFileSizeMB = data.maxFileSizeMB || 10;

    if (typeof maxFileSizeMB !== 'number' || maxFileSizeMB <= 0 || maxFileSizeMB > 50) {
        return { valid: false, error: 'Max file size must be between 0 and 50 MB' };
    }

    const maxFiles = data.maxFiles || 1;

    if (typeof maxFiles !== 'number' || maxFiles <= 0 || maxFiles > 10) {
        return { valid: false, error: 'Max files must be between 1 and 10' };
    }

    return {
        valid: true,
        data: {
            instructions: data.instructions.trim(),
            allowedFileTypes,
            maxFileSizeMB,
            maxFiles,
            requiresManualGrading: true,
        },
    };
}

/**
 * Validate uploaded file
 */
export function validateUploadedFile(
    file: Express.Multer.File,
    questionData: FileUploadQuestionData
): {
    valid: boolean;
    error?: string;
} {
    // Check file size
    const fileSizeBytes = file.size;
    const maxSizeBytes = questionData.maxFileSizeMB * 1024 * 1024;

    if (fileSizeBytes > maxSizeBytes) {
        return {
            valid: false,
            error: `File size exceeds ${questionData.maxFileSizeMB} MB limit`,
        };
    }

    // Check file type
    const fileExtension = file.originalname.split('.').pop()?.toLowerCase();

    if (!fileExtension || !questionData.allowedFileTypes.includes(fileExtension)) {
        return {
            valid: false,
            error: `File type .${fileExtension} is not allowed. Allowed types: ${questionData.allowedFileTypes.join(', ')}`,
        };
    }

    return { valid: true };
}

/**
 * File upload questions require manual grading
 * Return pending status
 */
export function gradeFileUploadQuestion(
    questionData: FileUploadQuestionData,
    studentAnswer: FileUploadAnswer,
    maxPoints: number
): {
    score: number | null;
    feedback: string;
    requiresManualGrading: boolean;
    status: 'pending' | 'graded';
} {
    // Check if files were uploaded
    if (!studentAnswer.files || studentAnswer.files.length === 0) {
        return {
            score: 0,
            feedback: 'No files uploaded',
            requiresManualGrading: true,
            status: 'pending',
        };
    }

    // Files uploaded, awaiting manual grading
    return {
        score: null,
        feedback: `${studentAnswer.files.length} file(s) uploaded. Awaiting instructor review.`,
        requiresManualGrading: true,
        status: 'pending',
    };
}

/**
 * Instructor manual grading
 */
export function applyManualGrade(
    score: number,
    maxPoints: number,
    feedback: string
): {
    score: number;
    feedback: string;
    status: 'graded';
} {
    // Validate score
    const clampedScore = Math.max(0, Math.min(score, maxPoints));

    return {
        score: clampedScore,
        feedback: feedback || 'Graded by instructor',
        status: 'graded',
    };
}
