# Security Specification — Course Completion Checker (Module 6)

## 1. Data Invariants
1. **Default Deny:** Any Firestore path outside explicitly declared collections (`/admins`, `/curricula`, `/users`) MUST be denied by the catch-all rule.
2. **Email Verification Required:** All authenticated reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Admin RBAC Separation:** Only the bootstrapped admin (`kanjana.pa@bu.ac.th`, verified email) or UIDs explicitly listed in `/admins/{uid}` may write/update/delete `/admins`, `/curricula`, `/curricula/{curriculumId}/courses`, or `/curricula/{curriculumId}/degreePlan`. Client profile documents NEVER grant admin privileges.
4. **Master Gate Relational Sync:** Subcollections (`/curricula/{curriculumId}/courses/{courseId}`, `/curricula/{curriculumId}/degreePlan/{mappingId}`, `/users/{userId}/private/{docId}`, `/users/{userId}/courseAttempts/{attemptId}`) MUST check parent document existence (`exists()`/`get()`) and matching parent IDs.
5. **PII Isolation & Per-User Ownership:** User email/displayName resides solely in `/users/{userId}/private/profile`, readable only by `isOwner(userId)` or `isAdmin()`. Student course attempts (`/users/{userId}/courseAttempts/{attemptId}`) are strictly private to `isOwner(userId)` (or read-only for `isAdmin()` if inspecting? Even tighter: strictly `isOwner(userId)` only — students' grades remain completely private to the owning student!).
6. **Temporal Integrity & Immutability:** `createdAt` and `updatedAt` MUST equal `request.time`. `createdAt`, `uid`, `userId`, and `curriculumId` are immutable after creation.
7. **Strict Key & Type/Length Validation:** Every create uses `data.keys().hasAll([...]) && data.keys().hasOnly([...])`; every update uses `isValid[Entity](incoming())` AND `incoming().diff(existing()).affectedKeys().hasOnly([...])`. Every string enforces `.size()` bounds; IDs match `^[a-zA-Z0-9_\-]+$`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write to Published Curriculum (`curricula/v1_2566_1_2_regular`)**: Anonymous/unauthenticated user attempts `set` -> Expected: `PERMISSION_DENIED`.
2. **Unverified Email Spoof Admin**: Authenticated user with `email: 'kanjana.pa@bu.ac.th'` and `email_verified: false` attempts to publish a course -> Expected: `PERMISSION_DENIED`.
3. **Non-Admin Student Writes to Curriculum**: Verified student (`student@example.com`) attempts to create/update `/curricula/v1_2566_1_2_regular/courses/EPT_101` -> Expected: `PERMISSION_DENIED`.
4. **Privilege Self-Escalation via User Profile (`users/{uid}`)**: Verified student attempts to inject `"role": "admin"` or `"isAdmin": true` ("ghost field") into `/users/{uid}` -> Expected: `PERMISSION_DENIED`.
5. **Self-Insertion into `/admins/{uid}`**: Verified student attempts to create `/admins/{studentUid}` -> Expected: `PERMISSION_DENIED`.
6. **Cross-Tenant PII Read (`/users/{otherUid}/private/profile`)**: Student A attempts `get` on Student B's private profile -> Expected: `PERMISSION_DENIED`.
7. **Cross-Tenant Grade Read/Write (`/users/{otherUid}/courseAttempts/{id}`)**: Student A attempts `list` or `create` on Student B's course attempts -> Expected: `PERMISSION_DENIED`.
8. **Identity Spoofing in Course Attempt**: Student A attempts to create `/users/{studentAUid}/courseAttempts/EPT_101` with `userId: studentBUid` -> Expected: `PERMISSION_DENIED`.
9. **Path Variable ID Poisoning**: Attacker attempts to create `/users/{uid}/courseAttempts/bad$id..with..chars` or >128 char ID -> Expected: `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: Student attempts to create `/users/{uid}/courseAttempts/EPT_101` with client `Date` instead of `request.time` (`serverTimestamp()`) -> Expected: `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: Student updates `grade` to a 500-char string or unsupported value `"Z+"` on `/users/{uid}/courseAttempts/EPT_101` -> Expected: `PERMISSION_DENIED`.
12. **Immutable Field Tampering**: Student updates `createdAt` or `curriculumId` on an existing `/users/{uid}/courseAttempts/EPT_101` document -> Expected: `PERMISSION_DENIED`.
