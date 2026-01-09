import { Router, Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logAudit } from '../lib/audit';
import { AppError } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';
import { extractSCORMPackage, parseSCORMPackage } from '../lib/scorm-parser';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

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

      // Parse manifest first (validates SCORM package structure).
      let manifest;
      try {
        manifest = await parseSCORMPackage(req.file.path);
      } catch (err) {
        fs.unlinkSync(req.file.path);
        const message = err instanceof Error ? err.message : 'Invalid SCORM package';
        throw new AppError(400, message);
      }

      // Extract to persistent storage directory.
      const storageKey = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      const packageDir = path.join(__dirname, '../../storage/scorm', storageKey);

      try {
        await extractSCORMPackage(req.file.path, packageDir);
      } catch (err) {
        fs.unlinkSync(req.file.path);
        throw new AppError(500, 'Failed to extract SCORM package');
      } finally {
        // Clean up temp file (best-effort).
        if (fs.existsSync(req.file.path)) {
          try {
            fs.unlinkSync(req.file.path);
          } catch {
            // ignore
          }
        }
      }

      // Save to database (keep list responses lightweight via selects elsewhere).
      try {
        const scormPackage = await prisma.sCORMPackage.create({
          data: {
            courseId,
            title: customTitle || manifest.title,
            description: manifest.description,
            version: manifest.version,
            identifier: manifest.identifier,
            packagePath: storageKey,
            manifestXml: manifest.manifestXml,
            launchUrl: manifest.launchUrl,
            metadata: manifest.metadata,
            uploadedById: userId,
          },
        });

        await logAudit('SCORM_UPLOADED', userId, {
          packageId: scormPackage.id,
          courseId,
          title: scormPackage.title,
        });

        res.status(201).json({
          package: scormPackage,
          launchUrl: `/scorm/${storageKey}/${manifest.launchUrl}`,
        });
      } catch (err: any) {
        // Clean up extracted package directory if DB write fails.
        if (fs.existsSync(packageDir)) {
          fs.rmSync(packageDir, { recursive: true, force: true });
        }

        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new AppError(409, 'SCORM package identifier already exists');
        }

        throw err;
      }
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/scorm/:id/launch - Get launch URL + create/get attempt
router.post(
  '/:id/launch',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { userId } = req.user!;

      const scormPackage = await prisma.sCORMPackage.findUnique({
        where: { id },
        select: {
          id: true,
          title: true,
          version: true,
          packagePath: true,
          launchUrl: true,
        },
      });

      if (!scormPackage) {
        throw new AppError(404, 'SCORM package not found');
      }

      const attempt = await prisma.sCORMAttempt.upsert({
        where: { packageId_userId: { packageId: id, userId } },
        create: { packageId: id, userId },
        update: { lastAccessedAt: new Date() },
        select: { id: true },
      });

      res.json({
        attemptId: attempt.id,
        launchUrl: `/scorm/${scormPackage.packagePath}/${scormPackage.launchUrl}`,
        title: scormPackage.title,
        version: scormPackage.version,
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/scorm/:id/launch - Get launch URL (no attempt creation)
router.get(
  '/:id/launch',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const scormPackage = await prisma.sCORMPackage.findUnique({
        where: { id },
        select: {
          title: true,
          version: true,
          packagePath: true,
          launchUrl: true,
        },
      });

      if (!scormPackage) {
        throw new AppError(404, 'SCORM package not found');
      }

      res.json({
        launchUrl: `/scorm/${scormPackage.packagePath}/${scormPackage.launchUrl}`,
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
        select: {
          id: true,
          title: true,
          description: true,
          version: true,
          packagePath: true,
          launchUrl: true,
          createdAt: true,
          course: {
            select: {
              id: true,
              title: true,
            },
          },
          uploadedBy: {
            select: {
              id: true,
              name: true,
            },
          },
          _count: {
            select: {
              attempts: true,
            },
          },
        },
      });

      res.json({
        packages: packages.map((pkg) => ({
          ...pkg,
          // Provide a ready-to-use launch URL for the web app iframe.
          launchUrl: `/scorm/${pkg.packagePath}/${pkg.launchUrl}`,
        })),
      });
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
      const isOwner = scormPackage.course?.ownerId && scormPackage.course.ownerId === userId;
      const isUploader = scormPackage.uploadedById === userId;
      if (!isAdmin && !isOwner && !isUploader) {
        throw new AppError(403, 'Access denied');
      }

      // Delete files
      const packageDir = path.join(__dirname, '../../storage/scorm', scormPackage.packagePath);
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
