/**
 * H5P Content Routes
 */

import { Router } from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fs from 'fs/promises';
import { authenticate } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { parseH5PFile, extractH5PFile, validateH5PFile } from '../lib/h5p-parser';
import { AppError } from '../middleware/errorHandler';

const router = Router();

function toPublicH5pUrl(storagePath: string): string {
    const h5pRoot = path.join('storage', 'h5p');
    const relative = path.relative(h5pRoot, storagePath);
    const normalized = relative.replace(/\\/g, '/');

    if (!normalized || normalized.startsWith('..')) {
        throw new AppError(500, 'Invalid H5P storage path');
    }

    return `/h5p/${normalized}`;
}

async function assertH5pAccess(h5pContentId: string, user: { userId: string; role: string }) {
    const content = await prisma.h5PContent.findUnique({
        where: { id: h5pContentId },
        include: {
            course: { select: { id: true, ownerId: true, enrollments: { select: { userId: true } } } },
            module: { select: { id: true, title: true } },
        },
    });

    if (!content) {
        throw new AppError(404, 'H5P content not found');
    }

    const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(user.role);
    if (isAdmin) return content;

    if (user.role === 'INSTRUCTOR') {
        if (content.course.ownerId !== user.userId) {
            throw new AppError(403, 'Access denied');
        }
        return content;
    }

    const isEnrolled = content.course.enrollments.some((e) => e.userId === user.userId);
    if (!isEnrolled) {
        throw new AppError(403, 'Access denied');
    }

    return content;
}

// Configure multer for H5P file uploads
const storage = multer.diskStorage({
    destination: async (req, file, cb) => {
        const uploadDir = 'storage/h5p/uploads';
        await fs.mkdir(uploadDir, { recursive: true });
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
        cb(null, uniqueName);
    },
});

const upload = multer({
    storage,
    fileFilter: (req, file, cb) => {
        if (path.extname(file.originalname).toLowerCase() !== '.h5p') {
            cb(new Error('Only .h5p files are allowed'));
            return;
        }
        cb(null, true);
    },
    limits: { fileSize: 100 * 1024 * 1024 }, // 100MB max
});

/**
 * POST /api/h5p/upload
 * Upload H5P content file
 */
router.post('/upload', authenticate, upload.single('h5pFile'), async (req, res) => {
    const { courseId, moduleId, title, description } = req.body;
    const file = req.file;
    const { userId, role } = req.user!;

    if (!file) {
        throw new AppError(400, 'No file uploaded');
    }

    if (!courseId) {
        throw new AppError(400, 'courseId is required');
    }

    const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
    if (!isAdmin && role !== 'INSTRUCTOR') {
        throw new AppError(403, 'Only instructors or admins can upload H5P content');
    }

    const course = await prisma.course.findUnique({ where: { id: String(courseId) } });
    if (!course) {
        throw new AppError(404, 'Course not found');
    }
    if (!isAdmin && course.ownerId !== userId) {
        throw new AppError(403, 'Not your course');
    }

    if (moduleId) {
        const courseModule = await prisma.module.findFirst({
            where: { id: String(moduleId), courseId: String(courseId) },
            select: { id: true },
        });
        if (!courseModule) {
            throw new AppError(400, 'Invalid moduleId for this course');
        }
    }

    // Validate file
    const isValid = await validateH5PFile(file.path);
    if (!isValid) {
        await fs.unlink(file.path).catch(() => { });
        throw new AppError(400, 'Invalid H5P file');
    }

    // Parse H5P file
    const metadata = await parseH5PFile(file.path);

    // Extract to storage
    const id = uuidv4();
    const extractPath = path.join('storage/h5p', id);
    await extractH5PFile(file.path, extractPath);

    // Save to database
    const h5pContent = await prisma.h5PContent.create({
        data: {
            id,
            courseId,
            moduleId: moduleId || null,
            title: title || metadata.title,
            description: description || null,
            libraryName: metadata.libraryName,
            majorVersion: metadata.majorVersion,
            minorVersion: metadata.minorVersion,
            h5pFilePath: file.path,
            extractedPath: extractPath,
            parameters: metadata.parameters,
            metadata: metadata.metadata,
        },
    });

    res.json({
        ...h5pContent,
        h5pFileUrl: toPublicH5pUrl(h5pContent.h5pFilePath),
        extractedUrl: toPublicH5pUrl(h5pContent.extractedPath),
    });
});

/**
 * GET /api/h5p
 * List all H5P content
 */
router.get('/', authenticate, async (req, res) => {
    const { courseId } = req.query;
    const { userId, role } = req.user!;

    const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
    const where: any = courseId ? { courseId: String(courseId) } : {};

    if (!isAdmin) {
        where.course = role === 'INSTRUCTOR'
            ? { ownerId: userId }
            : { enrollments: { some: { userId } } };
    }

    const contents = await prisma.h5PContent.findMany({
        where,
        include: {
            course: { select: { id: true, title: true } },
            module: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: 'desc' },
    });

    res.json(
        contents.map((content) => ({
            ...content,
            h5pFileUrl: toPublicH5pUrl(content.h5pFilePath),
            extractedUrl: toPublicH5pUrl(content.extractedPath),
        }))
    );
});

/**
 * GET /api/h5p/:id
 * Get H5P content details
 */
router.get('/:id', authenticate, async (req, res) => {
    const content = await assertH5pAccess(req.params.id, req.user!);

    res.json({
        ...content,
        h5pFileUrl: toPublicH5pUrl(content.h5pFilePath),
        extractedUrl: toPublicH5pUrl(content.extractedPath),
    });
});

/**
 * POST /api/h5p/:id/start
 * Start H5P attempt
 */
router.post('/:id/start', authenticate, async (req, res) => {
    const h5pContentId = req.params.id;
    const userId = req.user!.userId;

    // Check if content exists
    await assertH5pAccess(h5pContentId, req.user!);

    // Create attempt
    const attempt = await prisma.h5PAttempt.create({
        data: {
            h5pContentId,
            userId,
            data: {},
        },
    });

    res.json(attempt);
});

/**
 * POST /api/h5p/:id/xapi
 * Handle xAPI statements
 */
router.post('/:id/xapi', authenticate, async (req, res) => {
    const h5pContentId = req.params.id;
    const userId = req.user!.userId;
    const statement = req.body;

    await assertH5pAccess(h5pContentId, req.user!);

    // Log xAPI statement
    console.log('[H5P xAPI]', statement.verb.id, userId);

    // Handle completion
    if (statement.verb.id.includes('completed')) {
        await prisma.h5PAttempt.updateMany({
            where: {
                h5pContentId,
                userId,
                completedAt: null,
            },
            data: {
                completedAt: new Date(),
                score: statement.result?.score?.raw || null,
                maxScore: statement.result?.score?.max || null,
                success: statement.result?.success || null,
                duration: statement.result?.duration ? parseDuration(statement.result.duration) : null,
            },
        });
    }

    res.status(200).send();
});

/**
 * DELETE /api/h5p/:id
 * Delete H5P content
 */
router.delete('/:id', authenticate, async (req, res) => {
    const content = await assertH5pAccess(req.params.id, req.user!);
    const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user!.role);

    if (!isAdmin && req.user!.role !== 'INSTRUCTOR') {
        throw new AppError(403, 'Only instructors or admins can delete H5P content');
    }

    // Delete files
    await fs.rm(content.extractedPath, { recursive: true, force: true });
    await fs.unlink(content.h5pFilePath).catch(() => { });

    // Delete from database
    await prisma.h5PContent.delete({
        where: { id: req.params.id },
    });

    res.json({ message: 'H5P content deleted' });
});

// Helper: Parse ISO 8601 duration to seconds
function parseDuration(duration: string): number {
    const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?/);
    if (!match) return 0;

    const hours = parseInt(match[1] || '0');
    const minutes = parseInt(match[2] || '0');
    const seconds = parseFloat(match[3] || '0');

    return hours * 3600 + minutes * 60 + seconds;
}

export default router;
