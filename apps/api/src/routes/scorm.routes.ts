import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { logAudit } from '../lib/audit';
import { AppError } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { createReadStream } from 'fs';
import { Extract } from 'unzipper';
import { parseStringPromise } from 'xml2js';

const router = Router();

// Configure multer for SCORM uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../storage/scorm-temp');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + '.zip');
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/zip' || file.originalname.endsWith('.zip')) {
      cb(null, true);
    } else {
      cb(new Error('Only ZIP files are allowed'));
    }
  },
});

// Helper: Parse imsmanifest.xml
async function parseManifest(manifestPath: string): Promise<{ title: string; launchPath: string } | null> {
  try {
    const content = fs.readFileSync(manifestPath, 'utf-8');
    const result = await parseStringPromise(content);

    // Try to extract title
    let title = 'SCORM Package';
    if (result.manifest?.organizations?.[0]?.organization?.[0]?.title?.[0]) {
      title = result.manifest.organizations[0].organization[0].title[0];
    }

    // Try to find launch resource
    let launchPath = 'index.html';
    const resources = result.manifest?.resources?.[0]?.resource;
    if (resources && resources.length > 0) {
      // Find SCO resource
      const scoResource = resources.find((r: any) =>
        r.$?.['adlcp:scormtype']?.toLowerCase() === 'sco' ||
        r.$?.['adlcp:scormType']?.toLowerCase() === 'sco' ||
        r.$?.type?.includes('sco')
      ) || resources[0];

      if (scoResource?.$?.href) {
        launchPath = scoResource.$.href;
      }
    }

    return { title, launchPath };
  } catch (error) {
    console.error('[SCORM] Manifest parse error:', error);
    return null;
  }
}

// POST /api/scorm/upload - Upload SCORM package
router.post(
  '/upload',
  authenticate,
  upload.single('file'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, role } = req.user!;
      const { courseId, title: customTitle } = req.body;

      if (!['SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'].includes(role)) {
        throw new AppError(403, 'Access denied');
      }

      if (!req.file) {
        throw new AppError(400, 'No file uploaded');
      }

      if (!courseId) {
        throw new AppError(400, 'courseId is required');
      }

      // Verify course access
      const course = await prisma.course.findUnique({
        where: { id: courseId },
        select: { ownerId: true },
      });

      if (!course) {
        fs.unlinkSync(req.file.path);
        throw new AppError(404, 'Course not found');
      }

      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      if (!isAdmin && course.ownerId !== userId) {
        fs.unlinkSync(req.file.path);
        throw new AppError(403, 'Access denied');
      }

      // Create package directory
      const packageId = Date.now().toString(36) + Math.random().toString(36).substr(2);
      const packageDir = path.join(__dirname, '../../storage/scorm', packageId);

      // Extract ZIP
      await new Promise<void>((resolve, reject) => {
        createReadStream(req.file!.path)
          .pipe(Extract({ path: packageDir }))
          .on('close', resolve)
          .on('error', reject);
      });

      // Clean up temp file
      fs.unlinkSync(req.file.path);

      // Parse manifest
      const manifestPath = path.join(packageDir, 'imsmanifest.xml');
      let title = customTitle || 'SCORM Package';
      let launchPath = 'index.html';
      let version: string | null = null;

      if (fs.existsSync(manifestPath)) {
        const parsed = await parseManifest(manifestPath);
        if (parsed) {
          title = customTitle || parsed.title;
          launchPath = parsed.launchPath;
        }

        // Detect version
        const content = fs.readFileSync(manifestPath, 'utf-8');
        if (content.includes('adlcp:scormType') || content.includes('2004')) {
          version = 'SCORM 2004';
        } else {
          version = 'SCORM 1.2';
        }
      }

      // Save to database
      const scormPackage = await prisma.sCORMPackage.create({
        data: {
          courseId,
          title,
          basePath: `/scorm/${packageId}`,
          launchPath,
          version,
        },
      });

      await logAudit('SCORM_UPLOADED', userId, {
        packageId: scormPackage.id,
        courseId,
        title,
      });

      res.status(201).json({
        package: scormPackage,
        launchUrl: `/scorm/${packageId}/${launchPath}`,
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/scorm/:id/launch - Get launch URL
router.get(
  '/:id/launch',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const scormPackage = await prisma.sCORMPackage.findUnique({
        where: { id },
      });

      if (!scormPackage) {
        throw new AppError(404, 'SCORM package not found');
      }

      res.json({
        launchUrl: `${scormPackage.basePath}/${scormPackage.launchPath}`,
        title: scormPackage.title,
        version: scormPackage.version,
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/scorm - List SCORM packages for a course
router.get(
  '/',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { courseId } = req.query;

      const where: any = {};
      if (courseId) where.courseId = courseId;

      const packages = await prisma.sCORMPackage.findMany({
        where,
        orderBy: { createdAt: 'desc' },
      });

      res.json({ packages });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/scorm/:id - Delete SCORM package
router.delete(
  '/:id',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { userId, role } = req.user!;

      const scormPackage = await prisma.sCORMPackage.findUnique({
        where: { id },
        include: { course: { select: { ownerId: true } } },
      });

      if (!scormPackage) {
        throw new AppError(404, 'SCORM package not found');
      }

      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      if (!isAdmin && scormPackage.course.ownerId !== userId) {
        throw new AppError(403, 'Access denied');
      }

      // Delete files
      const packageDir = path.join(__dirname, '../../storage', scormPackage.basePath);
      if (fs.existsSync(packageDir)) {
        fs.rmSync(packageDir, { recursive: true, force: true });
      }

      await prisma.sCORMPackage.delete({ where: { id } });

      await logAudit('SCORM_DELETED', userId, { packageId: id });

      res.json({ message: 'SCORM package deleted' });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
