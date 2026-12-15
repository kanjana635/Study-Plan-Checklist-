import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  V1_CURRICULUM_ID,
  type CourseCategory,
  type CurriculumCourse,
  type DegreePlanMapping,
  type PublishedCurriculumBundle,
} from '../types/curriculum';
import { createEmptyBundle } from './curriculumStorage';
import {
  courseCodeComparisonKey,
  normalizeCourseCode,
} from './curriculumValidation';

export interface FirestoreAdminRecord {
  uid: string;
  email: string;
  displayName: string;
  role: 'admin';
  grantedByUid: string;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
const VALID_CODE_REGEX = /^[A-Za-z0-9 \-]+$/;

function sanitizeString(value: string | undefined, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

function sanitizeCodeForFirestore(rawCode: string, maxLen: number): string {
  const normalized = normalizeCourseCode(rawCode).replace(/[^A-Za-z0-9 \-]/g, ' ').replace(/\s+/g, ' ').trim();
  const safe = normalized.slice(0, maxLen).trim();
  if (safe.length >= 2 && VALID_CODE_REGEX.test(safe)) {
    return safe;
  }
  return 'COURSE 000';
}

function makeCourseDocId(courseCode: string, fallbackIndex: number): string {
  const key = courseCodeComparisonKey(courseCode).replace(/[^a-zA-Z0-9_\-]/g, '_');
  const candidate = key || `course_${fallbackIndex}`;
  return candidate.slice(0, 120);
}

function makeDegreePlanDocId(
  row: DegreePlanMapping,
  fallbackIndex: number,
): string {
  const key = courseCodeComparisonKey(row.courseCode).replace(/[^a-zA-Z0-9_\-]/g, '_');
  const candidate = `y${row.yearLevel}_s${row.semester}_${key || fallbackIndex}`;
  return candidate.slice(0, 120);
}

function clampInt(value: number | undefined, min: number, max: number): number {
  const num = Number.isFinite(value) ? Math.trunc(value as number) : min;
  return Math.max(min, Math.min(max, num));
}

export async function fetchPublishedCurriculumFromFirestore(): Promise<PublishedCurriculumBundle | null> {
  const metaPath = `curricula/${V1_CURRICULUM_ID}`;
  let metaData: DocumentData | undefined;
  try {
    const metaSnap = await getDoc(doc(db, 'curricula', V1_CURRICULUM_ID));
    if (!metaSnap.exists()) {
      return null;
    }
    metaData = metaSnap.data();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, metaPath);
  }

  const coursesPath = `curricula/${V1_CURRICULUM_ID}/courses`;
  const courses: CurriculumCourse[] = [];
  try {
    const coursesSnap = await getDocs(
      query(collection(db, 'curricula', V1_CURRICULUM_ID, 'courses'), limit(300)),
    );
    for (const d of coursesSnap.docs) {
      const data = d.data();
      courses.push({
        id: d.id,
        curriculumId: String(data.curriculumId ?? V1_CURRICULUM_ID),
        courseCode: String(data.courseCode ?? ''),
        courseTitle: String(data.courseTitle ?? ''),
        credits: Number(data.credits ?? 0),
        category: data.category as CourseCategory,
        subcategory: data.subcategory ? String(data.subcategory) : undefined,
        isZeroCreditRequirement: Boolean(data.isZeroCreditRequirement),
        prerequisiteText: data.prerequisiteText
          ? String(data.prerequisiteText)
          : undefined,
        sourcePage:
          typeof data.sourcePage === 'number' ? data.sourcePage : undefined,
        active: data.active !== false,
      });
    }
    courses.sort((a, b) => a.courseCode.localeCompare(b.courseCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, coursesPath);
  }

  const dpPath = `curricula/${V1_CURRICULUM_ID}/degreePlan`;
  const degreePlan: DegreePlanMapping[] = [];
  try {
    const dpSnap = await getDocs(
      query(collection(db, 'curricula', V1_CURRICULUM_ID, 'degreePlan'), limit(300)),
    );
    for (const d of dpSnap.docs) {
      const data = d.data();
      degreePlan.push({
        id: d.id,
        curriculumId: String(data.curriculumId ?? V1_CURRICULUM_ID),
        courseCode: String(data.courseCode ?? ''),
        courseTitle: data.courseTitle ? String(data.courseTitle) : undefined,
        yearLevel: Number(data.yearLevel ?? 1),
        semester: Number(data.semester) === 2 ? 2 : 1,
        cohort: '1/2',
        studyPlan: 'regular',
        sourcePage: Number(data.sourcePage ?? 11),
        mappingStatus:
          data.mappingStatus === 'needs_review' ? 'needs_review' : 'verified',
        isPlanningSlot: Boolean(data.isPlanningSlot),
      });
    }
    degreePlan.sort(
      (a, b) =>
        a.yearLevel - b.yearLevel ||
        a.semester - b.semester ||
        a.courseCode.localeCompare(b.courseCode),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, dpPath);
  }

  const empty = createEmptyBundle();
  return {
    ...empty,
    curriculumId: V1_CURRICULUM_ID,
    programName: String(metaData?.programName ?? empty.programName),
    courses,
    coursesVersion: Number(metaData?.coursesVersion ?? 0),
    coursesSourceFileName: metaData?.coursesSourceFileName
      ? String(metaData.coursesSourceFileName)
      : undefined,
    coursesPublishedAt: metaData?.coursesPublishedAt
      ? String(metaData.coursesPublishedAt)
      : undefined,
    degreePlan,
    degreePlanVersion: Number(metaData?.degreePlanVersion ?? 0),
    degreePlanSourceFileName: metaData?.degreePlanSourceFileName
      ? String(metaData.degreePlanSourceFileName)
      : undefined,
    degreePlanPublishedAt: metaData?.degreePlanPublishedAt
      ? String(metaData.degreePlanPublishedAt)
      : undefined,
  };
}

export async function publishCoursesToFirestore(
  courses: CurriculumCourse[],
  sourceFileName: string,
  adminUid: string,
): Promise<PublishedCurriculumBundle> {
  const metaRef = doc(db, 'curricula', V1_CURRICULUM_ID);
  const coursesCol = collection(db, 'curricula', V1_CURRICULUM_ID, 'courses');
  const nowIso = new Date().toISOString();

  let existingMeta: DocumentData | null = null;
  let existingCourseIds = new Set<string>();

  try {
    const metaSnap = await getDoc(metaRef);
    existingMeta = metaSnap.exists() ? metaSnap.data() : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `curricula/${V1_CURRICULUM_ID}`);
  }

  try {
    const existingSnap = await getDocs(query(coursesCol, limit(300)));
    existingCourseIds = new Set(existingSnap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.LIST,
      `curricula/${V1_CURRICULUM_ID}/courses`,
    );
  }

  const nextVersion = Number(existingMeta?.coursesVersion ?? 0) + 1;
  const safeSourceName = sanitizeString(sourceFileName, 200);
  const baseEmpty = createEmptyBundle();

  try {
    const batch = writeBatch(db);

    if (existingMeta) {
      batch.update(metaRef, {
        coursesCount: clampInt(courses.length, 0, 500),
        coursesVersion: clampInt(nextVersion, 0, 10000),
        coursesSourceFileName: safeSourceName,
        coursesPublishedAt: nowIso,
        updatedByUid: adminUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(metaRef, {
        curriculumId: V1_CURRICULUM_ID,
        academicYear: '2566',
        programName: sanitizeString(baseEmpty.programName, 200),
        cohort: '1/2',
        studyPlan: 'regular',
        status: 'published',
        coursesCount: clampInt(courses.length, 0, 500),
        coursesVersion: clampInt(nextVersion, 0, 10000),
        coursesSourceFileName: safeSourceName,
        coursesPublishedAt: nowIso,
        degreePlanCount: 0,
        degreePlanVersion: 0,
        degreePlanSourceFileName: '',
        degreePlanPublishedAt: '',
        updatedByUid: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const nextIds = new Set<string>();
    courses.forEach((course, idx) => {
      const docId = makeCourseDocId(course.courseCode, idx);
      nextIds.add(docId);
      const ref = doc(coursesCol, docId);
      const payloadBase = {
        curriculumId: V1_CURRICULUM_ID,
        courseCode: sanitizeCodeForFirestore(course.courseCode, 32),
        courseTitle: sanitizeString(course.courseTitle, 240) || 'ไม่ระบุชื่อรายวิชา',
        credits: clampInt(course.credits, 0, 30),
        category: course.category,
        subcategory: sanitizeString(course.subcategory, 120),
        isZeroCreditRequirement: Boolean(course.isZeroCreditRequirement),
        prerequisiteText: sanitizeString(course.prerequisiteText, 200),
        sourcePage: clampInt(course.sourcePage ?? 0, 0, 200),
        active: course.active !== false,
        updatedByUid: adminUid,
        updatedAt: serverTimestamp(),
      };

      if (existingCourseIds.has(docId)) {
        const { curriculumId: _cid, ...updatePayload } = payloadBase;
        batch.update(ref, updatePayload);
      } else {
        batch.set(ref, {
          ...payloadBase,
          createdAt: serverTimestamp(),
        });
      }
    });

    for (const oldId of existingCourseIds) {
      if (!nextIds.has(oldId)) {
        batch.delete(doc(coursesCol, oldId));
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `curricula/${V1_CURRICULUM_ID}/courses`,
    );
  }

  const refreshed = await fetchPublishedCurriculumFromFirestore();
  return refreshed ?? baseEmpty;
}

export async function publishDegreePlanToFirestore(
  rows: DegreePlanMapping[],
  sourceFileName: string,
  adminUid: string,
): Promise<PublishedCurriculumBundle> {
  const metaRef = doc(db, 'curricula', V1_CURRICULUM_ID);
  const dpCol = collection(db, 'curricula', V1_CURRICULUM_ID, 'degreePlan');
  const nowIso = new Date().toISOString();

  let existingMeta: DocumentData | null = null;
  let existingDpIds = new Set<string>();

  try {
    const metaSnap = await getDoc(metaRef);
    existingMeta = metaSnap.exists() ? metaSnap.data() : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `curricula/${V1_CURRICULUM_ID}`);
  }

  try {
    const existingSnap = await getDocs(query(dpCol, limit(300)));
    existingDpIds = new Set(existingSnap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.LIST,
      `curricula/${V1_CURRICULUM_ID}/degreePlan`,
    );
  }

  const nextVersion = Number(existingMeta?.degreePlanVersion ?? 0) + 1;
  const safeSourceName = sanitizeString(sourceFileName, 200);
  const baseEmpty = createEmptyBundle();

  try {
    const batch = writeBatch(db);

    if (existingMeta) {
      batch.update(metaRef, {
        degreePlanCount: clampInt(rows.length, 0, 500),
        degreePlanVersion: clampInt(nextVersion, 0, 10000),
        degreePlanSourceFileName: safeSourceName,
        degreePlanPublishedAt: nowIso,
        updatedByUid: adminUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(metaRef, {
        curriculumId: V1_CURRICULUM_ID,
        academicYear: '2566',
        programName: sanitizeString(baseEmpty.programName, 200),
        cohort: '1/2',
        studyPlan: 'regular',
        status: 'published',
        coursesCount: 0,
        coursesVersion: 0,
        coursesSourceFileName: '',
        coursesPublishedAt: '',
        degreePlanCount: clampInt(rows.length, 0, 500),
        degreePlanVersion: clampInt(nextVersion, 0, 10000),
        degreePlanSourceFileName: safeSourceName,
        degreePlanPublishedAt: nowIso,
        updatedByUid: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const nextIds = new Set<string>();
    rows.forEach((row, idx) => {
      const docId = makeDegreePlanDocId(row, idx);
      nextIds.add(docId);
      const ref = doc(dpCol, docId);
      const payloadBase = {
        curriculumId: V1_CURRICULUM_ID,
        courseCode: sanitizeCodeForFirestore(row.courseCode, 48),
        courseTitle: sanitizeString(row.courseTitle, 240),
        yearLevel: clampInt(row.yearLevel, 1, 4),
        semester: row.semester === 2 ? 2 : 1,
        cohort: '1/2' as const,
        studyPlan: 'regular' as const,
        sourcePage: clampInt(row.sourcePage, 0, 200),
        mappingStatus:
          row.mappingStatus === 'needs_review' ? 'needs_review' : 'verified',
        isPlanningSlot: Boolean(row.isPlanningSlot),
        updatedByUid: adminUid,
        updatedAt: serverTimestamp(),
      };

      if (existingDpIds.has(docId)) {
        const { curriculumId: _cid, ...updatePayload } = payloadBase;
        batch.update(ref, updatePayload);
      } else {
        batch.set(ref, {
          ...payloadBase,
          createdAt: serverTimestamp(),
        });
      }
    });

    for (const oldId of existingDpIds) {
      if (!nextIds.has(oldId)) {
        batch.delete(doc(dpCol, oldId));
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `curricula/${V1_CURRICULUM_ID}/degreePlan`,
    );
  }

  const refreshed = await fetchPublishedCurriculumFromFirestore();
  return refreshed ?? baseEmpty;
}

export async function clearCurriculumFromFirestore(): Promise<PublishedCurriculumBundle> {
  const metaRef = doc(db, 'curricula', V1_CURRICULUM_ID);
  const coursesCol = collection(db, 'curricula', V1_CURRICULUM_ID, 'courses');
  const dpCol = collection(db, 'curricula', V1_CURRICULUM_ID, 'degreePlan');

  try {
    const [coursesSnap, dpSnap] = await Promise.all([
      getDocs(query(coursesCol, limit(300))),
      getDocs(query(dpCol, limit(300))),
    ]);

    const batch = writeBatch(db);
    for (const d of coursesSnap.docs) {
      batch.delete(d.ref);
    }
    for (const d of dpSnap.docs) {
      batch.delete(d.ref);
    }
    batch.delete(metaRef);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `curricula/${V1_CURRICULUM_ID}`);
  }

  return createEmptyBundle();
}

export async function listAdminsFromFirestore(): Promise<FirestoreAdminRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid ?? d.id),
        email: String(data.email ?? ''),
        displayName: String(data.displayName ?? ''),
        role: 'admin',
        grantedByUid: String(data.grantedByUid ?? ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function grantAdminInFirestore(
  targetUid: string,
  email: string,
  displayName: string,
  granterUid: string,
): Promise<void> {
  const cleanUid = targetUid.trim();
  if (!VALID_ID_REGEX.test(cleanUid) || cleanUid.length > 128) {
    throw new Error('UID ไม่ถูกต้องตามรูปแบบ (ต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข _ หรือ - เท่านั้น)');
  }
  const cleanEmail = sanitizeString(email, 254);
  if (cleanEmail.length < 3 || !cleanEmail.includes('@')) {
    throw new Error('กรุณาระบุอีเมลที่ถูกต้อง');
  }

  const ref = doc(db, 'admins', cleanUid);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        email: cleanEmail,
        displayName: sanitizeString(displayName, 120),
        grantedByUid: granterUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: cleanUid,
        email: cleanEmail,
        displayName: sanitizeString(displayName, 120),
        role: 'admin',
        grantedByUid: granterUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${cleanUid}`);
  }
}

export async function revokeAdminInFirestore(targetUid: string): Promise<void> {
  const cleanUid = targetUid.trim();
  try {
    await deleteDoc(doc(db, 'admins', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${cleanUid}`);
  }
}
