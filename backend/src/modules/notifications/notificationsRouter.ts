import { Router } from 'express';
import { authenticate, requireTenantContext } from '../../middleware/authenticate.js';
import { asyncHandler } from '../../middleware/errors.js';
import { ok } from '../../utils/response.js';
import type { TenantDatabase } from '../../db/drivers/types.js';

/** Inbox is always scoped to the authenticated user and society, never a client supplied id. */
export async function personalInbox(db: TenantDatabase, societyId: string, userId: string) {
  const filter = { societyId, userId, deletedAt: null };
  const [items, unread] = await Promise.all([
    db.collection('notifications').find(filter, { sort: { createdAt: -1 }, limit: 30 }),
    db.collection('notifications').countDocuments({ ...filter, readAt: null }),
  ]);
  return { items: items.map((n) => ({ id: n._id, title: n.title, message: n.message, createdAt: n.createdAt, readAt: n.readAt ?? null })), unread };
}
export async function markPersonalInboxRead(db: TenantDatabase, societyId: string, userId: string) {
  await db.collection('notifications').updateMany({ societyId, userId, deletedAt: null, readAt: null }, { $set: { readAt: new Date(), status: 'READ' } });
}
export const notificationsRouter = Router();
notificationsRouter.use(authenticate({ clientScopes: ['resident', 'security', 'console'] }));
notificationsRouter.get('/', asyncHandler(async (req, res) => {
  const ctx = requireTenantContext(req);
  return ok(res, await personalInbox(ctx.db, ctx.society.id, ctx.principal.userId));
}));
notificationsRouter.post('/read-all', asyncHandler(async (req, res) => {
  const ctx = requireTenantContext(req);
  await markPersonalInboxRead(ctx.db, ctx.society.id, ctx.principal.userId);
  return ok(res, { read: true });
}));
