import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import { googleDriveService } from '../services/google-drive.service';
import { AppError } from '../middleware/errorHandler';
import multer from 'multer';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

/**
 * POST /api/drive/folders - Create course folder
 */
router.post('/folders', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { courseId, courseName } = req.body;

        if (!courseId || !courseName) {
            throw new AppError(400, 'Course ID and name are required');
        }

        const folder = await googleDriveService.createCourseFolder(courseId, courseName);

        res.json({ folder });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/drive/upload - Upload file to Drive
 */
router.post('/upload', authenticate, upload.single('file'), async (req: Request, res: Response, next: NextFunction) => {
    try {
        const file = req.file;
        const { folderId } = req.body;

        if (!file) {
            throw new AppError(400, 'File is required');
        }

        const uploadedFile = await googleDriveService.uploadFile({
            fileName: file.originalname,
            mimeType: file.mimetype,
            fileContent: file.buffer,
            folderId,
        });

        res.json({ file: uploadedFile });
    } catch (error) {
        next(error);
    }
});

/**
 * GET /api/drive/folders/:folderId/files - List files in folder
 */
router.get('/folders/:folderId/files', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { folderId } = req.params;

        const files = await googleDriveService.listFiles(folderId);

        res.json({ files });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/drive/files/:fileId/share - Share file with user
 */
router.post('/files/:fileId/share', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { fileId } = req.params;
        const { email, role } = req.body;

        if (!email) {
            throw new AppError(400, 'Email is required');
        }

        const permission = await googleDriveService.shareFile(fileId, email, role);

        res.json({ permission });
    } catch (error) {
        next(error);
    }
});

/**
 * DELETE /api/drive/files/:fileId - Delete file
 */
router.delete('/files/:fileId', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { fileId } = req.params;

        await googleDriveService.deleteFile(fileId);

        res.json({ message: 'File deleted successfully' });
    } catch (error) {
        next(error);
    }
});

export default router;
