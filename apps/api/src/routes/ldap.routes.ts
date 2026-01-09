import { Router, Request, Response, NextFunction } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import { LdapService } from '../services/ldap.service';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';

const router = Router();
const ldapService = new LdapService();

// GET /api/ldap/configs - List all LDAP configs
router.get(
    '/configs',
    authenticate,
    authorize('SUPER_ADMIN', 'ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const configs = await prisma.ldapConfig.findMany({
                select: {
                    id: true,
                    name: true,
                    enabled: true,
                    url: true,
                    baseDn: true,
                    autoCreateUsers: true,
                    defaultRole: true,
                    syncEnabled: true,
                    lastSyncAt: true,
                    createdAt: true,
                    updatedAt: true,
                    // Exclude sensitive fields (bindPassword, bindDn)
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

// GET /api/ldap/configs/:id - Get single config (with sensitive data for editing)
router.get(
    '/configs/:id',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const config = await prisma.ldapConfig.findUnique({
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

// POST /api/ldap/configs - Create new LDAP config
router.post(
    '/configs',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const config = await prisma.ldapConfig.create({
                data: {
                    name: req.body.name,
                    enabled: req.body.enabled ?? true,
                    url: req.body.url,
                    bindDn: req.body.bindDn,
                    bindPassword: req.body.bindPassword, // TODO: Encrypt in production
                    baseDn: req.body.baseDn,
                    searchFilter: req.body.searchFilter || '(uid={{username}})',
                    usernameAttr: req.body.usernameAttr || 'uid',
                    emailAttr: req.body.emailAttr || 'mail',
                    firstNameAttr: req.body.firstNameAttr || 'givenName',
                    lastNameAttr: req.body.lastNameAttr || 'sn',
                    tlsEnabled: req.body.tlsEnabled ?? false,
                    autoCreateUsers: req.body.autoCreateUsers ?? true,
                    defaultRole: req.body.defaultRole || 'STUDENT',
                    syncEnabled: req.body.syncEnabled ?? false,
                },
            });

            res.json({ config });
        } catch (error) {
            next(error);
        }
    }
);

// PATCH /api/ldap/configs/:id - Update LDAP config
router.patch(
    '/configs/:id',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const config = await prisma.ldapConfig.update({
                where: { id: req.params.id },
                data: {
                    ...req.body,
                },
            });

            res.json({ config });
        } catch (error) {
            next(error);
        }
    }
);

// DELETE /api/ldap/configs/:id - Delete LDAP config
router.delete(
    '/configs/:id',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            await prisma.ldapConfig.delete({
                where: { id: req.params.id },
            });

            res.json({ message: 'Config deleted successfully' });
        } catch (error) {
            next(error);
        }
    }
);

// POST /api/ldap/configs/:id/test - Test LDAP connection
router.post(
    '/configs/:id/test',
    authenticate,
    authorize('SUPER_ADMIN', 'ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const result = await ldapService.testConnection(req.params.id);
            res.json(result);
        } catch (error) {
            next(error);
        }
    }
);

// POST /api/ldap/configs/:id/sync - Manual user sync from LDAP
router.post(
    '/configs/:id/sync',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const result = await ldapService.syncAllUsers(req.params.id);

            res.json({
                message: `Sync completed: ${result.synced} users synced, ${result.errors} errors`,
                ...result,
            });
        } catch (error) {
            next(error);
        }
    }
);

export default router;
