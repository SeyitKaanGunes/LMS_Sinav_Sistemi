import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { QuestionType } from '@prisma/client';
import { AppError } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';
import { studentUpload } from '../middleware/upload';
import path from 'path';

const router = Router();

// POST /api/uploads/temp - Temporary upload for mobile/web
router.post(
    '/temp',
    authenticate,
    studentUpload.single('file'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const file = req.file;
            if (!file) throw new AppError(400, 'No file uploaded');

            const url = `/uploads/${file.filename}`;
            res.json({
                url,
                filename: file.filename,
                originalName: file.originalname,
                mimeType: file.mimetype,
                sizeBytes: file.size
            });
        } catch (error) { next(error); }
    }
);

// POST /api/attempts/:attemptId/answers/:answerId/upload - Upload file for FILE_UPLOAD question
router.post(
    '/:attemptId/answers/:answerId/upload',
    authenticate,
    studentUpload.array('files', 5), // Max 5 files
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { attemptId, answerId } = req.params;
            const userId = req.user!.userId;
            const files = req.files as Express.Multer.File[];

            if (!files || files.length === 0) {
                throw new AppError(400, 'No files uploaded');
            }

            // Get attempt and answer
            const answer = await prisma.attemptAnswer.findUnique({
                where: { id: answerId },
                include: {
                    attempt: {
                        include: {
                            quiz: {
                                include: {
                                    questions: true,
                                },
                            },
                        },
                    },
                    question: true,
                },
            });

            if (!answer || answer.attemptId !== attemptId) {
                throw new AppError(404, 'Answer not found');
            }

            // Check ownership
            if (answer.attempt.userId !== userId) {
                throw new AppError(403, 'Not your attempt');
            }

            // Check if attempt is still open
            if (answer.attempt.submittedAt) {
                throw new AppError(400, 'Attempt already submitted');
            }

            // Check if question is FILE_UPLOAD type
            if (answer.question.type !== QuestionType.FILE_UPLOAD) {
                throw new AppError(400, 'This question does not accept file uploads');
            }

            // Parse question data to get upload constraints
            const questionAnswer = JSON.parse(answer.question.answerJson);
            const maxFiles = questionAnswer.maxFiles || 5;
            const maxFileSizeMB = questionAnswer.maxFileSizeMB || 10;
            const allowedFileTypes = questionAnswer.allowedFileTypes || ['pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx', 'txt'];

            // Validate file count
            if (files.length > maxFiles) {
                throw new AppError(400, `Maximum ${maxFiles} files allowed`);
            }

            // Validate files
            const uploadedFiles = files.map(file => {
                const ext = path.extname(file.originalname).toLowerCase().substring(1);

                // Check file type
                if (!allowedFileTypes.includes(ext)) {
                    throw new AppError(400, `File type .${ext} not allowed. Allowed: ${allowedFileTypes.join(', ')}`);
                }

                // Check file size
                const fileSizeMB = file.size / (1024 * 1024);
                if (fileSizeMB > maxFileSizeMB) {
                    throw new AppError(400, `File ${file.originalname} exceeds ${maxFileSizeMB}MB limit`);
                }

                return {
                    filename: file.filename,
                    originalName: file.originalname,
                    mimeType: file.mimetype,
                    sizeBytes: file.size,
                    path: `/uploads/${file.filename}`,
                    uploadedAt: new Date(),
                };
            });

            // Update answer with file metadata
            const updatedAnswer = await prisma.attemptAnswer.update({
                where: { id: answerId },
                data: {
                    answerJson: JSON.stringify({
                        files: uploadedFiles,
                    }),
                },
            });

            res.json({
                message: 'Files uploaded successfully',
                files: uploadedFiles,
                answer: updatedAnswer,
            });
        } catch (error) {
            next(error);
        }
    }
);

// GET /api/attempts/:attemptId/answers/:answerId/files - Get uploaded files metadata
router.get(
    '/:attemptId/answers/:answerId/files',
    authenticate,
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { attemptId, answerId } = req.params;
            const { userId, role } = req.user!;

            const answer = await prisma.attemptAnswer.findUnique({
                where: { id: answerId },
                include: {
                    attempt: {
                        include: {
                            user: true,
                            quiz: {
                                include: {
                                    module: {
                                        include: {
                                            course: true,
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            });

            if (!answer || answer.attemptId !== attemptId) {
                throw new AppError(404, 'Answer not found');
            }

            // Check access
            const isOwner = answer.attempt.userId === userId;
            const isInstructor = role === 'INSTRUCTOR' && answer.attempt.quiz.module.course.ownerId === userId;
            const isAdmin = ['SUPER_ADMIN', 'ADMIN', 'ASSISTANT'].includes(role);

            if (!isOwner && !isInstructor && !isAdmin) {
                throw new AppError(403, 'Access denied');
            }

            // Parse files from answerJson
            const files = answer.answerJson ? JSON.parse(answer.answerJson).files : [];

            res.json({ files });
        } catch (error) {
            next(error);
        }
    }
);

export default router;
