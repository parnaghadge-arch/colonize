import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { databases } from '../../src/db/manager.js';
import { newId } from '../../src/db/ids.js';
import { createOwnerTenant, ownerCanManageTenants, type ResidentsContext } from '../../src/modules/residents/residentsService.js';
import { ownerTenantSchema } from '../../src/modules/residents/residentsRouter.js';

const society = { id: newId('societies'), slug: 'owner-tenant-test', databaseName: 'clnz_owner_tenant_test' };
let ctx: ResidentsContext;
let unitId: string;
beforeEach(async () => {
  await databases.resetEmbedded();
  const db = (await databases.provision(society)).db;
  const platform = await databases.platform();
  await platform.collection('societies').create({ _id: society.id, name: 'Test Society', slug: society.slug, databaseName: society.databaseName, status: 'ACTIVE' });
  unitId = newId('units');
  ctx = { db, societyId: society.id, actorId: newId('users'), actorName: 'Owner' };
  await db.collection('units').create({ _id: unitId, societyId: society.id, unitNumber: '101', buildingId: newId('buildings') });
  await db.collection('unit_members').create({ _id: newId('unit_members'), societyId: society.id, unitId, residentId: newId('residents'), userId: ctx.actorId, kind: 'OWNER', isActive: true });
});
afterAll(async () => { await databases.closeAll(); });

describe('owner tenant registration', () => {
  it('creates a tenant and linked resident login for the owner’s unit', async () => {
    const input = ownerTenantSchema.parse({ fullName: 'Tenant Example', phone: '9876543210', leaseStartDate: '2026-01-01', leaseEndDate: '2026-12-31', emergencyContactName: 'Relative', rentAmount: 12000 });
    const resident = await createOwnerTenant(ctx, unitId, input);
    expect(resident).toMatchObject({ kind: 'TENANT', unitId, emergencyContactName: 'Relative', rentAmount: 12000 });
    const link = await ctx.db.collection('unit_members').findOne({ societyId: society.id, unitId, residentId: resident._id });
    expect(link).toMatchObject({ kind: 'TENANT', isActive: true });
    const user = await ctx.db.collection('users').findById(String(resident.userId));
    expect(user?.roles).toContain('TENANT');
    expect(user?.mustChangePassword).toBe(true);
  });
  it('rejects non-owners, inactive owners and different units', async () => {
    expect(await ownerCanManageTenants(ctx, unitId)).toBe(true);
    await expect(createOwnerTenant({ ...ctx, actorId: 'another-user' }, unitId, { fullName: 'Tenant Example', phone: '9876543210' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(createOwnerTenant(ctx, 'another-unit', { fullName: 'Tenant Example', phone: '9876543210' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await ctx.db.collection('unit_members').updateMany({ userId: ctx.actorId }, { $set: { isActive: false } });
    expect(await ownerCanManageTenants(ctx, unitId)).toBe(false);
  });
  it('rejects duplicates rather than overwriting an existing resident', async () => {
    await ctx.db.collection('residents').create({ _id: newId('residents'), societyId: society.id, unitId, fullName: 'Owner', kind: 'OWNER', phone: '+919876543210' });
    await expect(createOwnerTenant(ctx, unitId, { fullName: 'Tenant Example', phone: '9876543210' })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await ctx.db.collection('residents').countDocuments({ societyId: society.id, unitId })).toBe(1);
  });
  it('rejects client-controlled unit and role and reversed lease dates', () => {
    expect(ownerTenantSchema.safeParse({ fullName: 'Tenant Example', phone: '9876543210', unitId: 'other', kind: 'OWNER' }).success).toBe(false);
    expect(ownerTenantSchema.safeParse({ fullName: 'Tenant Example', phone: '9876543210', leaseStartDate: '2026-12-31', leaseEndDate: '2026-01-01' }).success).toBe(false);
    expect(ownerTenantSchema.safeParse({ fullName: 'Tenant Example', phone: '9876543210', moveInDate: '2026-02-30' }).success).toBe(false);
  });
});
