# Security Specification — SIPENDIK Sultra

## 1. Data Invariants
1. **Master Source of Truth**: Every school record in `/schools/{schoolId}` is owned by `ownerId` (the authenticated verified operator UID). All 5 subcollections (`studentClasses`, `buildings`, `equipment`, `proposals`, `extracurriculars`) belong strictly to their parent `/schools/{schoolId}` document and verify parent ownership via the Master Gate (`get(/databases/$(database)/documents/schools/$(schoolId))`).
2. **PII Isolation**: `/users/{uid}` and `/schools/{schoolId}` (which stores headmaster & operator phone/email) are never readable by arbitrary signed-in users. Only the owner (`ownerId == request.auth.uid`) or verified Dinas Pendidikan Admin (`isAdmin()`) may read or list them.
3. **Role Integrity**: No operator can self-assign `role: "admin"` in `/users/{uid}` or write to `/admins/{uid}`. Admin privileges derive strictly from `/admins/{uid}` or the bootstrapped verified admin email.
4. **Terminal State Locking**: Once a school's `statusPendataan` is `"verified"` by Admin Dinas, non-admin operators are locked from modifying the school or any of its 5 subcollections until an Admin reopens it. Similarly, non-admin operators cannot self-approve their own `proposals` (`statusUsulan` must remain `"Diusulkan"` on create and cannot be altered by operators to `"Disetujui"`).
5. **Temporal & Structural Integrity**: Every `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on both create and update. All strings have explicit `.size()` caps matching `firebase-blueprint.json` verbatim.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Assigned Admin Role**: Operator attempts `setDoc(/users/{uid})` with `{ role: "admin", ... }`.
2. **Shadow Field Injection on School**: Operator creates `/schools/{id}` with extra field `isVerifiedBySystem: true`.
3. **Identity Spoofing on Create**: Operator A creates `/schools/{id}` with `ownerId: "operatorB"`.
4. **Unverified Email Bypass**: User with `email: "yayandeans2@gmail.com"` and `email_verified: false` attempts admin read.
5. **ID Poisoning**: Attacker creates `/schools/invalid!id$with*1500chars` failing `isValidId()`.
6. **Cross-Tenant PII Read**: Operator B tries `getDoc(/schools/{schoolOwnedByA})` or `getDoc(/users/{operatorA})`.
7. **Unscoped List Scraping**: Operator B executes `list` on `/schools` without matching `ownerId == request.auth.uid`.
8. **Orphaned Subcollection Write**: Operator writes `/schools/nonexistent-school/buildings/b1`.
9. **Terminal State Violation**: Operator updates `/schools/{verifiedSchoolId}` or adds a building under a `verified` school.
10. **Proposal Self-Approval**: Operator updates `/schools/{id}/proposals/{p1}` setting `statusUsulan: "Disetujui"`.
11. **Timestamp Forgery**: Operator creates a studentClass with `createdAt: Timestamp(2020-01-01)` instead of `request.time`.
12. **Value & Size Poisoning**: Operator updates `namaSekolah` with a 500-character string or sets `kondisi: "Hancur"` outside the 3 allowed enums (`Baik`, `Rusak Ringan`, `Rusak Berat`).

## 3. Portal Pendataan Pendidikan Cloud Collections Invariants
1. **Strict PII Split on `/portalSchools/{npsn}`**:
   - `/portalSchools/{npsn}` holds strictly non-PII public school recap data (`visibility: "public"`), bounded arrays (`gedung <= 120`, `peralatan <= 500`, `usulan <= 500`, `ekskul <= 200`), and aggregate student counts (`rekapSiswa`).
   - Operator PII (`namaOperator`, `waOperator`, `operatorPasswordHash`) is isolated under `/portalSchools/{npsn}/private/{docId}` and readable/writable only by the school `ownerId` or verified Admin (`isAdmin()`).
   - Individual student PII (`nisn`, `namaSiswa`, `tanggalLahir`) is isolated under `/portalSchools/{npsn}/studentChunks/{chunkId}` (bounded `items.size() <= 250`) and readable/writable only by the school `ownerId` or verified Admin (`isAdmin()`).
2. **Master Directory Protection**: `/portalMasterChunks/{chunkId}` (`visibility: "public"`, bounded `items.size() <= 350`) is publicly readable for NPSN lookup, but create/update/delete is strictly restricted to verified Admin (`isAdmin()`).
3. **Immutable Ownership & Timestamps**: `ownerId`, `npsn`, and `createdAt` are immutable on update; `createdAt == request.time` on create and `updatedAt == request.time` on both create and update.

## 4. Chat Admin Collection Invariants (`/portalChatThreads`)
1. **Strict Thread & Message Isolation**: Each verified operator owns a single deterministic thread at `/portalChatThreads/{request.auth.uid}`. Operators can only `get`, `list`, `create`, and `update` their own thread and read/append messages under their own thread; only verified Admin (`isAdmin()`) can list all threads, reply with `senderRole == 'admin'`, resolve threads, or delete threads/messages.
2. **Role Spoofing Prevention**: Non-admin operators can never write `lastSenderRole: 'admin'` or `senderRole: 'admin'`, nor forge another user's `senderUid` or `ownerId`.
3. **Message Immutability & Relational Integrity**: Messages under `/portalChatThreads/{threadId}/messages/{messageId}` require the parent thread to exist (`existsAfter`), enforce `createdAt == request.time`, cap `text` at 1,000 characters, and forbid all updates (`allow update: if false`).
4. **Forbidden Chat Payloads (Expected: PERMISSION_DENIED)**:
   - Operator A reads `/portalChatThreads/{operatorB}` or `/portalChatThreads/{operatorB}/messages/{msgId}`.
   - Operator sends message with `senderRole: 'admin'` or edits an already-sent message.
   - Unauthenticated or unverified user attempts to read or create any chat thread or message.
   - Operator writes extra shadow fields or >1,000-char text payload into a message.

## 5. Operator Login Credentials Invariants (`/portalOperatorAuth/{npsn}`)
1. **Hash-Only Storage & Anti-Enumeration**: `/portalOperatorAuth/{npsn}` stores only a salted hash (`passwordHash`), boolean flags (`isCustomPassword`, `resetByAdmin`), and ownership metadata — never plaintext passwords or PII. Single-document `get` by exact 8-digit NPSN enables Login Page verification, while `list` and `delete` are strictly restricted to verified Admin (`isAdmin()`).
2. **Owner & Admin Reset Integrity**: Creating or updating `/portalOperatorAuth/{npsn}` requires verified Firebase authentication (`isVerified()`). Operators can only update their own credential document (or claim one flagged `resetByAdmin == true` by Admin), while verified Admin can set temporary passwords or delete the document to restore default login (`password == NPSN`).
