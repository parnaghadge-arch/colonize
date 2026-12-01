import React, { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Alert, Button, Card, ChoiceRow, Field, Screen, ScreenTitle, colors } from '../components/ui.tsx';
import { api, ApiError } from '../lib/api.ts';

type Household = {
  unit: { label?: string; unitNumber?: string; building?: { name: string } | null };
  canManageTenants: boolean;
  residents: Array<{ id: string; fullName: string; phone: string | null; kind: string; moveInDate: string | null }>;
};

type Fields = { fullName: string; phone: string; email: string; occupation: string; moveInDate: string; leaseStartDate: string; leaseEndDate: string; rentAmount: string; emergencyContactName: string; emergencyContactPhone: string; emergencyContactRelation: string };
const empty: Fields = { fullName: '', phone: '', email: '', occupation: '', moveInDate: '', leaseStartDate: '', leaseEndDate: '', rentAmount: '', emergencyContactName: '', emergencyContactPhone: '', emergencyContactRelation: '' };

export function TenantsScreen() {
  const [household, setHousehold] = useState<Household | null>(null);
  const [form, setForm] = useState<Fields>(empty);
  const [gender, setGender] = useState<'MALE' | 'FEMALE' | 'OTHER' | null>(null);
  const [bloodGroup, setBloodGroup] = useState<'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | null>(null);
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    try { setHousehold(await api.get<Household>('/residents/my-unit')); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load your unit.'); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const update = (key: keyof Fields) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const submit = async () => {
    setError(null); setSuccess(null); setFieldErrors({});
    if (!form.fullName.trim() || !form.phone.trim()) { setError('Enter the tenant’s full name and mobile number.'); return; }
    if (form.rentAmount && (!/^\d+(\.\d{1,2})?$/.test(form.rentAmount) || Number(form.rentAmount) > 10000000)) { setError('Enter a valid monthly rent.'); return; }
    setBusy(true);
    try {
      const payload = Object.fromEntries(Object.entries(form).filter(([, value]) => value.trim()).map(([key, value]) => [key, key === 'rentAmount' ? Number(value) : value.trim()]));
      await api.post('/residents/my-unit/tenants', { ...payload, ...(gender ? { gender } : {}), ...(bloodGroup ? { bloodGroup } : {}), ...(dateOfBirth.trim() ? { dateOfBirth: dateOfBirth.trim() } : {}) });
      setForm(empty); setGender(null); setBloodGroup(null); setDateOfBirth(''); setOpen(false); setSuccess('Tenant added to your unit. Their resident login is ready; ask your society administrator for first-login instructions.');
      await load();
    } catch (err) {
      if (err instanceof ApiError) setFieldErrors(Object.fromEntries(err.fieldErrors.filter((e) => e.field).map((e) => [e.field!, e.message])));
      setError(err instanceof Error ? err.message : 'Could not add the tenant.');
    } finally { setBusy(false); }
  };
  const tenants = household?.residents.filter((r) => r.kind === 'TENANT') ?? [];
  return <Screen>
    <ScreenTitle title="Tenants" subtitle={household ? [household.unit.building?.name, household.unit.label ?? household.unit.unitNumber].filter(Boolean).join(' · ') : 'Your unit'} />
    {error ? <Alert tone="error">{error}</Alert> : null}
    {success ? <Alert tone="success">{success}</Alert> : null}
    <Card>
      <Text style={{ fontWeight: '700', color: colors.text, fontSize: 16, marginBottom: 8 }}>Current tenants</Text>
      {!household ? <Text style={{ color: colors.textMuted }}>Loading your unit…</Text> : tenants.length ? tenants.map((t) => <Text key={t.id} style={{ color: colors.textMuted, marginVertical: 5 }}>{t.fullName}{t.phone ? ` · ${t.phone}` : ''}</Text>) : <Text style={{ color: colors.textMuted }}>No active tenants listed for this unit.</Text>}
    </Card>
    {household && !household.canManageTenants ? <Alert tone="info">Only an owner of this unit can add a tenant. Contact your society administrator for changes.</Alert> : null}
    {household?.canManageTenants && !open ? <Button label="+ Add tenant" onPress={() => { setOpen(true); setSuccess(null); }} /> : null}
    {household?.canManageTenants && open ? <>
      <ScreenTitle title="Add tenant" subtitle="Name and mobile number are required. Add the other details if available." />
      <Card>
        <Field label="Full name *" value={form.fullName} onChangeText={update('fullName')} autoCapitalize="words" error={fieldErrors.fullName} />
        <Field label="Mobile number *" value={form.phone} onChangeText={update('phone')} keyboardType="phone-pad" placeholder="9876543210" error={fieldErrors.phone} />
        <Field label="Email" value={form.email} onChangeText={update('email')} keyboardType="email-address" error={fieldErrors.email} />
        <Field label="Date of birth (optional)" value={dateOfBirth} onChangeText={setDateOfBirth} placeholder="YYYY-MM-DD" error={fieldErrors.dateOfBirth} />
        <Text style={{ color: colors.textMuted, marginBottom: 8 }}>Gender (optional)</Text>
        <ChoiceRow options={['MALE', 'FEMALE', 'OTHER'] as const} value={gender} onSelect={setGender} />
        <Text style={{ color: colors.textMuted, marginBottom: 8 }}>Blood group (optional)</Text>
        <ChoiceRow options={['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const} value={bloodGroup} onSelect={setBloodGroup} columns={4} />
        <Field label="Occupation" value={form.occupation} onChangeText={update('occupation')} autoCapitalize="words" error={fieldErrors.occupation} />
      </Card>
      <Card>
        <Text style={{ fontWeight: '700', color: colors.text, fontSize: 16, marginBottom: 12 }}>Tenancy details</Text>
        <Field label="Move-in date" value={form.moveInDate} onChangeText={update('moveInDate')} placeholder="YYYY-MM-DD" error={fieldErrors.moveInDate} />
        <Field label="Lease start date" value={form.leaseStartDate} onChangeText={update('leaseStartDate')} placeholder="YYYY-MM-DD" error={fieldErrors.leaseStartDate} />
        <Field label="Lease end date" value={form.leaseEndDate} onChangeText={update('leaseEndDate')} placeholder="YYYY-MM-DD" error={fieldErrors.leaseEndDate} />
        <Field label="Monthly rent (₹)" value={form.rentAmount} onChangeText={update('rentAmount')} keyboardType="decimal-pad" error={fieldErrors.rentAmount} />
      </Card>
      <Card>
        <Text style={{ fontWeight: '700', color: colors.text, fontSize: 16, marginBottom: 12 }}>Emergency contact</Text>
        <Field label="Contact name" value={form.emergencyContactName} onChangeText={update('emergencyContactName')} autoCapitalize="words" error={fieldErrors.emergencyContactName} />
        <Field label="Contact phone" value={form.emergencyContactPhone} onChangeText={update('emergencyContactPhone')} keyboardType="phone-pad" error={fieldErrors.emergencyContactPhone} />
        <Field label="Relationship" value={form.emergencyContactRelation} onChangeText={update('emergencyContactRelation')} error={fieldErrors.emergencyContactRelation} />
      </Card>
      <Alert tone="info">Adding a tenant creates a resident login and gives them access to this unit. Make sure their contact details are correct and you have their consent to share these details with the society.</Alert>
      <Button label="Save tenant" onPress={() => void submit()} loading={busy} disabled={busy} />
      <Button label="Cancel" variant="ghost" onPress={() => setOpen(false)} disabled={busy} />
    </> : null}
  </Screen>;
}
