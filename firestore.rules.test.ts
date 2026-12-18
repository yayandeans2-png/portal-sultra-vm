/**
 * Payload-First Security TDD Spec for SIPENDIK Sultra Firestore Rules.
 * Verifies all 12 "Dirty Dozen" adversarial scenarios must return PERMISSION_DENIED.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actor: { uid: string; email: string; email_verified: boolean };
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Assigned Admin Role',
    actor: { uid: 'op-1', email: 'op1@sekolah.sch.id', email_verified: true },
    operation: 'create',
    path: '/users/op-1',
    payload: { uid: 'op-1', displayName: 'Op 1', email: 'op1@sekolah.sch.id', role: 'admin', activeSchoolId: '' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on School',
    actor: { uid: 'op-1', email: 'op1@sekolah.sch.id', email_verified: true },
    operation: 'create',
    path: '/schools/sch-1',
    payload: { ownerId: 'op-1', npsn: '40401234', namaSekolah: 'SMAN 1 Kendari', shadowFlag: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity Spoofing on Create',
    actor: { uid: 'op-1', email: 'op1@sekolah.sch.id', email_verified: true },
    operation: 'create',
    path: '/schools/sch-2',
    payload: { ownerId: 'op-2', npsn: '40401234', namaSekolah: 'SMAN 2 Kendari' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified Email Admin Spoof',
    actor: { uid: 'attacker', email: 'yayandeans2@gmail.com', email_verified: false },
    operation: 'get',
    path: '/schools/sch-1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Document ID Poisoning',
    actor: { uid: 'op-1', email: 'op1@sekolah.sch.id', email_verified: true },
    operation: 'create',
    path: '/schools/invalid$id!poison',
    payload: { ownerId: 'op-1', npsn: '40401234' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Cross-Tenant PII Read',
    actor: { uid: 'op-2', email: 'op2@sekolah.sch.id', email_verified: true },
    operation: 'get',
    path: '/users/op-1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Unscoped School List Scraping',
    actor: { uid: 'op-2', email: 'op2@sekolah.sch.id', email_verified: true },
    operation: 'list',
    path: '/schools',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Orphaned Subcollection Write',
    actor: { uid: 'op-1', email: 'op1@sekolah.sch.id', email_verified: true },
    operation: 'create',
    path: '/schools/nonexistent-id/buildings/b-1',
    payload: { ownerId: 'op-1', schoolId: 'nonexistent-id', namaGedung: 'RKB 1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Terminal State Modification (Verified School)',
    actor: { uid: 'op-1', email: 'op1@sekolah.sch.id', email_verified: true },
    operation: 'update',
    path: '/schools/sch-verified',
    payload: { namaSekolah: 'Edited After Verification' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Proposal Self-Approval by Operator',
    actor: { uid: 'op-1', email: 'op1@sekolah.sch.id', email_verified: true },
    operation: 'update',
    path: '/schools/sch-1/proposals/prop-1',
    payload: { statusUsulan: 'Disetujui' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Client Timestamp Forgery',
    actor: { uid: 'op-1', email: 'op1@sekolah.sch.id', email_verified: true },
    operation: 'create',
    path: '/schools/sch-1/studentClasses/cls-1',
    payload: { ownerId: 'op-1', schoolId: 'sch-1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Invalid Enum & String Overflow Poisoning',
    actor: { uid: 'op-1', email: 'op1@sekolah.sch.id', email_verified: true },
    operation: 'update',
    path: '/schools/sch-1/buildings/b-1',
    payload: { kondisi: 'Hancur Total', namaGedung: 'X'.repeat(500) },
    expected: 'PERMISSION_DENIED',
  },
];
