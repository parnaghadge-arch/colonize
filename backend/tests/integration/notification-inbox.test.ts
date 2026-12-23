import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { databases } from '../../src/db/manager.js';
import { newId } from '../../src/db/ids.js';
import { markPersonalInboxRead, personalInbox } from '../../src/modules/notifications/notificationsRouter.js';
import type { TenantDatabase } from '../../src/db/drivers/types.js';

const society = { id: newId('societies'), slug: 'notifications-test', databaseName: 'clnz_notifications_test' };
let db: TenantDatabase;
beforeEach(async () => {
  await databases.resetEmbedded();
  db = (await databases.provision(society)).db;
  for (const [userId, title] of [['user-a', 'A'], ['user-a', 'B'], ['user-b', 'Private']]) {
    await db.collection('notifications').create({ _id: newId('notifications'), societyId: society.id, userId, type: 'TEST', title, message: 'Test', readAt: null, deletedAt: null });
  }
});
afterAll(async () => { await databases.closeAll(); });
describe('personal notification inbox', () => {
  it('only returns and marks read notifications for the authenticated society and user', async () => {
    const inbox = await personalInbox(db, society.id, 'user-a');
    expect(inbox.unread).toBe(2);
    expect(inbox.items.map((item) => item.title).sort()).toEqual(['A', 'B']);
    expect((await personalInbox(db, 'other-society', 'user-a')).items).toHaveLength(0);
    await markPersonalInboxRead(db, society.id, 'user-a');
    expect((await personalInbox(db, society.id, 'user-a')).unread).toBe(0);
    expect((await personalInbox(db, society.id, 'user-b')).unread).toBe(1);
  });
});
