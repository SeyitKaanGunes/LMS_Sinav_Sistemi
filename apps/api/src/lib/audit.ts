import { prisma } from './prisma';

export async function logAudit(
  action: string,
  userId?: string | null,
  meta?: Record<string, unknown>,
  resource?: string,
  resourceId?: string
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        action,
        userId: userId || null,
        resource: resource || 'System',
        resourceId: resourceId || undefined,
        details: meta || {},
      },
    });
  } catch (error) {
    console.error('[Audit] Failed to log:', error);
  }
}

