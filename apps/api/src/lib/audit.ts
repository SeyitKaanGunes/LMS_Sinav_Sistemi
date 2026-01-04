import { prisma } from './prisma';

export async function logAudit(
  action: string,
  userId?: string | null,
  meta?: Record<string, unknown>
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        action,
        userId: userId || null,
        metaJson: meta ? JSON.stringify(meta) : null,
      },
    });
  } catch (error) {
    console.error('[Audit] Failed to log:', error);
  }
}
