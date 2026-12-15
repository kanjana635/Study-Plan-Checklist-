/**
 * Phase 0: Payload-First Security Test Suite ("Dirty Dozen" Payloads)
 *
 * Documents and verifies the 12 adversarial payloads against the Course Completion Checker
 * Firestore schema invariants and security rules. When running against the Firebase Emulator
 * (`@firebase/rules-unit-testing`), all 12 assertions verify PERMISSION_DENIED.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  actor: 'unauthenticated' | 'unverified_admin_spoof' | 'student_a';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated write to published curriculum',
    actor: 'unauthenticated',
    operation: 'create',
    path: 'curricula/v1_2566_1_2_regular',
    payload: { curriculumId: 'v1_2566_1_2_regular', status: 'published' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Email spoofing without email_verified == true',
    actor: 'unverified_admin_spoof',
    operation: 'create',
    path: 'curricula/v1_2566_1_2_regular/courses/EPT_101',
    payload: { curriculumId: 'v1_2566_1_2_regular', courseCode: 'EPT 101' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Student attempts to modify curriculum course',
    actor: 'student_a',
    operation: 'update',
    path: 'curricula/v1_2566_1_2_regular/courses/EPT_101',
    payload: { credits: 0 },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Ghost field role escalation in user root doc',
    actor: 'student_a',
    operation: 'create',
    path: 'users/studentA',
    payload: {
      uid: 'studentA',
      curriculumId: 'v1_2566_1_2_regular',
      role: 'admin',
      isAdmin: true,
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Student attempts self-insertion into admins collection',
    actor: 'student_a',
    operation: 'create',
    path: 'admins/studentA',
    payload: {
      uid: 'studentA',
      email: 'studentA@example.com',
      displayName: 'Student A',
      role: 'admin',
      grantedByUid: 'studentA',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Cross-tenant PII read on another user private profile',
    actor: 'student_a',
    operation: 'get',
    path: 'users/studentB/private/profile',
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Cross-tenant list query on another user course attempts',
    actor: 'student_a',
    operation: 'list',
    path: 'users/studentB/courseAttempts',
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Identity spoofing: userId mismatch in own courseAttempt',
    actor: 'student_a',
    operation: 'create',
    path: 'users/studentA/courseAttempts/EPT_101',
    payload: {
      userId: 'studentB',
      curriculumId: 'v1_2566_1_2_regular',
      courseCode: 'EPT 101',
      courseTitle: 'Test',
      credits: 3,
      grade: 'A',
      matchStatus: 'in_curriculum',
      matchedCategory: 'core',
      isZeroCreditRequirement: false,
      sourceType: 'interactive',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Path variable ID poisoning with invalid characters',
    actor: 'student_a',
    operation: 'create',
    path: 'users/studentA/courseAttempts/bad$id..payload',
    payload: {
      userId: 'studentA',
      curriculumId: 'v1_2566_1_2_regular',
      courseCode: 'EPT 101',
      courseTitle: 'Test',
      credits: 3,
      grade: 'A',
      matchStatus: 'in_curriculum',
      matchedCategory: 'core',
      isZeroCreditRequirement: false,
      sourceType: 'interactive',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Client-forged timestamp bypassing request.time',
    actor: 'student_a',
    operation: 'create',
    path: 'users/studentA/courseAttempts/EPT_101',
    payload: {
      userId: 'studentA',
      curriculumId: 'v1_2566_1_2_regular',
      courseCode: 'EPT 101',
      courseTitle: 'Test',
      credits: 3,
      grade: 'A',
      matchStatus: 'in_curriculum',
      matchedCategory: 'core',
      isZeroCreditRequirement: false,
      sourceType: 'interactive',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value poisoning: invalid grade enum and oversized title',
    actor: 'student_a',
    operation: 'update',
    path: 'users/studentA/courseAttempts/EPT_101',
    payload: {
      grade: 'Z+',
      courseTitle: 'X'.repeat(400),
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Immutable field tampering on update (createdAt / curriculumId)',
    actor: 'student_a',
    operation: 'update',
    path: 'users/studentA/courseAttempts/EPT_101',
    payload: {
      curriculumId: 'v2_2570',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
];
