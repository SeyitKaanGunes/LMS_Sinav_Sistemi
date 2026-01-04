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

    if (!file) {
        throw new AppError(400, 'No file uploaded');
    }

    if (!courseId) {
        throw new AppError(400, 'courseId is required');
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
    const contentId = uuidv4();
    const extractPath = path.join('storage/h5p', contentId);
    await extractH5PFile(file.path, extractPath);

    // Save to database
    const h5pContent = await prisma.h5PContent.create({
        data: {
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

    res.json(h5pContent);
});

/**
 * GET /api/h5p
 * List all H5P content
 */
router.get('/', authenticate, async (req, res) => {
    const { courseId } = req.query;

    const contents = await prisma.h5PContent.findMany({
        where: courseId ? { courseId: String(courseId) } : undefined,
        include: {
            course: { select: { id: true, title: true } },
            module: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: 'desc' },
    });

    res.json(contents);
});

/**
 * GET /api/h5p/:id
 * Get H5P content details
 */
router.get('/:id', authenticate, async (req, res) => {
    const content = await prisma.h5PContent.findUnique({
        where: { id: req.params.id },
        include: {
            course: true,
            module: true,
        },
    });

    if (!content) {
        throw new AppError(404, 'H5P content not found');
    }

    res.json(content);
});

/**
 * POST /api/h5p/:id/start
 * Start H5P attempt
 */
router.post('/:id/start', authenticate, async (req, res) => {
    const h5pContentId = req.params.id;
    const userId = req.user!.userId;

    // Check if content exists
    const content = await prisma.h5PContent.findUnique({
        where: { id: h5pContentId },
    });

    if (!content) {
        throw new AppError(404, 'H5P content not found');
    }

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
    const content = await prisma.h5PContent.findUnique({
        where: { id: req.params.id },
    });

    if (!content) {
        throw new AppError(404, 'H5P content not found');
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
