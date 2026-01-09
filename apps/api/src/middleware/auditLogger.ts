import { Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';

/**
 * Audit logging middleware
 * Logs critical actions for security and compliance
 */
export const auditLogger = (action: string, resource: string) => {
    return async (req: Request, res: Response, next: NextFunction) => {
        // Store original end function
        const originalEnd = res.end;

        // Override end function to capture response
        res.end = function (chunk?: any, encoding?: any, callback?: any): any {
            // Restore original end
            res.end = originalEnd;

            // Log after response is sent (async, non-blocking)
            setImmediate(async () => {
                try {
                    const success = res.statusCode >= 200 && res.statusCode < 400;

                    await prisma.auditLog.create({
                        data: {
                            userId: (req as any).user?.id || null,
                            action,
                            resource,
                            resourceId: req.params.id || null,
                            ipAddress: req.ip || req.socket.remoteAddress || null,
                            userAgent: req.headers['user-agent'] || null,
                            details: {
                                method: req.method,
                                path: req.path,
                                query: req.query,
                                statusCode: res.statusCode,
                            },
                            success,
                        },
                    });
                } catch (error) {
                    console.error('Audit log error:', error);
                    // Don't throw - logging failure shouldn't break the request
                }
            });

            // Call original end
            return originalEnd.call(this, chunk, encoding, callback);
        };

        next();
    };
};

/**
 * Quick audit log helper
 */
export const logAudit = async (data: {
    userId?: string;
    action: string;
    resource: string;
    resourceId?: string;
    details?: any;
    req?: Request;
}) => {
    try {
        await prisma.auditLog.create({
            data: {
                userId: data.userId || null,
                action: data.action,
                resource: data.resource,
                resourceId: data.resourceId || null,
                ipAddress: data.req?.ip || null,
                userAgent: data.req?.headers['user-agent'] || null,
                details: data.details || {},
                success: true,
            },
        });
    } catch (error) {
        console.error('Audit log error:', error);
    }
};
