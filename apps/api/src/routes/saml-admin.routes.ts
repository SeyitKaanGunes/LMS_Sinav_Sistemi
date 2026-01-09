import { Router, Request, Response, NextFunction } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import { samlService } from '../services/saml.service';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';

const router = Router();

// GET /api/saml/configs - List all SAML configs
router.get(
    '/configs',
    authenticate,
    authorize('SUPER_ADMIN', 'ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const configs = await prisma.samlConfig.findMany({
                select: {
                    id: true,
                    name: true,
                    enabled: true,
                    spEntityId: true,
                    spCallbackUrl: true,
                    idpEntityId: true,
                    idpSsoUrl: true,
                    autoCreateUsers: true,
                    defaultRole: true,
                    createdAt: true,
                    updatedAt: true,
                    // Exclude sensitive fields (idpCertificate)
                },
                orderBy: {
                    createdAt: 'desc',
                },
            });

            res.json({ configs });
        } catch (error) {
            next(error);
        }
    }
);

// GET /api/saml/configs/:id - Get single config (with sensitive data)
router.get(
    '/configs/:id',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const config = await prisma.samlConfig.findUnique({
                where: { id: req.params.id },
            });

            if (!config) {
                throw new AppError(404, 'Config not found');
            }

            res.json({ config });
        } catch (error) {
            next(error);
        }
    }
);

// POST /api/saml/configs - Create new SAML config
router.post(
    '/configs',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const config = await prisma.samlConfig.create({
                data: {
                    name: req.body.name,
                    enabled: req.body.enabled ?? true,
                    spEntityId: req.body.spEntityId,
                    spCallbackUrl: req.body.spCallbackUrl,
                    idpEntityId: req.body.idpEntityId,
                    idpSsoUrl: req.body.idpSsoUrl,
                    idpCertificate: req.body.idpCertificate,
                    idpLogoutUrl: req.body.idpLogoutUrl,
                    idpMetadataUrl: req.body.idpMetadataUrl,
                    idpMetadataXml: req.body.idpMetadataXml,
                    nameIdFormat: req.body.nameIdFormat || 'urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress',
                    emailAttr: req.body.emailAttr || 'email',
                    firstNameAttr: req.body.firstNameAttr || 'firstName',
                    lastNameAttr: req.body.lastNameAttr || 'lastName',
                    autoCreateUsers: req.body.autoCreateUsers ?? true,
                    defaultRole: req.body.defaultRole || 'STUDENT',
                    signRequest: req.body.signRequest ?? false,
                },
            });

            res.json({ config });
        } catch (error) {
            next(error);
        }
    }
);

// PATCH /api/saml/configs/:id - Update SAML config
router.patch(
    '/configs/:id',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const config = await prisma.samlConfig.update({
                where: { id: req.params.id },
                data: {
                    ...req.body,
                },
            });

            // Clear cached strategy
            samlService.clearStrategyCache(req.params.id);

            res.json({ config });
        } catch (error) {
            next(error);
        }
    }
);

// DELETE /api/saml/configs/:id - Delete SAML config
router.delete(
    '/configs/:id',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            await prisma.samlConfig.delete({
                where: { id: req.params.id },
            });

            // Clear cached strategy
            samlService.clearStrategyCache(req.params.id);

            res.json({ message: 'Config deleted successfully' });
        } catch (error) {
            next(error);
        }
    }
);

// POST /api/saml/configs/import-metadata - Import IdP metadata XML
router.post(
    '/configs/import-metadata',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { metadataXml } = req.body;

            if (!metadataXml) {
                throw new AppError(400, 'Metadata XML is required');
            }

            const parsed = await samlService.parseIdpMetadata(metadataXml);

            res.json({
                message: 'Metadata parsed successfully',
                data: parsed,
            });
        } catch (error) {
            next(error);
        }
    }
);

export default router;
