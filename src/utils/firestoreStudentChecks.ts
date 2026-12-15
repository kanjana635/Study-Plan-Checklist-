import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { V1_CURRICULUM_ID, type CourseCategory } from '../types/curriculum';
import type { StudentCourseRecord, StudentResultSession } from '../types/student';
import {
  courseCodeComparisonKey,
  normalizeCourseCode,
} from './curriculumValidation';
import { normalizeStudentGrade } from './studentValidation';

const ALLOWED_GRADES = new Set([
  'A',
  'B+',
  'B',
  'C+',
  'C',
  'D+',
  'D',
  'F',
  'S',
  'U',
  'W',
  'I',
  '/',
]);

const VALID_CODE_REGEX = /^[A-Za-z0-9 \-]+$/;

function sanitizeCode(raw: string): string {
  const norm = normalizeCourseCode(raw)
    .replace(/[^A-Za-z0-9 \-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32);
  if (norm.length >= 2 && VALID_CODE_REGEX.test(norm)) {
    return norm;
  }
  return 'EXT 000';
}

function makeAttemptDocId(courseCode: string, idx: number): string {
  const key = courseCodeComparisonKey(courseCode).replace(/[^a-zA-Z0-9_\-]/g, '_');
  return (key || `attempt_${idx}`).slice(0, 120);
}

export async function saveStudentAttemptsToFirestore(
  user: User,
  records: StudentCourseRecord[],
  sourceName: string,
): Promise<void> {
  const uid = user.uid;
  const userRootRef = doc(db, 'users', uid);
  const profileRef = doc(db, 'users', uid, 'private', 'profile');
  const attemptsCol = collection(db, 'users', uid, 'courseAttempts');

  let rootExists = false;
  let profileExists = false;
  let existingAttemptIds = new Set<string>();

  try {
    const [rootSnap, profileSnap, attemptsSnap] = await Promise.all([
      getDoc(userRootRef),
      getDoc(profileRef),
      getDocs(
        query(attemptsCol, where('userId', '==', uid), limit(250)),
      ),
    ]);
    rootExists = rootSnap.exists();
    profileExists = profileSnap.exists();
    existingAttemptIds = new Set(attemptsSnap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  try {
    const batch = writeBatch(db);

    if (rootExists) {
      batch.update(userRootRef, {
        curriculumId: V1_CURRICULUM_ID,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(userRootRef, {
        uid,
        curriculumId: V1_CURRICULUM_ID,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const safeEmail = (user.email ?? 'unknown@example.com').trim().slice(0, 254);
    const safeDisplayName = (user.displayName ?? '').trim().slice(0, 120);
    const safeSourceName = (sourceName || 'ผลการเรียนที่บันทึกไว้').trim().slice(0, 200);
    const safeCount = Math.max(0, Math.min(250, records.length));

    if (profileExists) {
      batch.update(profileRef, {
        email: safeEmail,
        displayName: safeDisplayName,
        lastSourceName: safeSourceName,
        lastRecordCount: safeCount,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(profileRef, {
        uid,
        email: safeEmail,
        displayName: safeDisplayName,
        lastSourceName: safeSourceName,
        lastRecordCount: safeCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const nextIds = new Set<string>();
    const boundedRecords = records.slice(0, 250);

    boundedRecords.forEach((rec, idx) => {
      const docId = makeAttemptDocId(rec.courseCode, idx);
      nextIds.add(docId);
      const ref = doc(attemptsCol, docId);
      const normalizedGrade = normalizeStudentGrade(rec.grade);
      const safeGrade = ALLOWED_GRADES.has(normalizedGrade)
        ? normalizedGrade
        : '/';
      const safeMatchedCategory =
        rec.matchStatus === 'in_curriculum' && rec.matchedCategory
          ? rec.matchedCategory
          : 'outside';

      const payloadBase = {
        userId: uid,
        curriculumId: V1_CURRICULUM_ID,
        courseCode: sanitizeCode(rec.courseCode),
        courseTitle:
          (rec.courseTitle ?? '').trim().slice(0, 240) || 'รายวิชาที่ลงเรียน',
        credits: Math.max(
          0,
          Math.min(30, Math.trunc(Number(rec.credits) || 0)),
        ),
        grade: safeGrade,
        matchStatus: rec.matchStatus,
        matchedCategory: safeMatchedCategory,
        isZeroCreditRequirement: Boolean(rec.isZeroCreditRequirement),
        sourceType: rec.sourceType,
        updatedAt: serverTimestamp(),
      };

      if (existingAttemptIds.has(docId)) {
        const {
          userId: _uid,
          curriculumId: _cid,
          ...updatePayload
        } = payloadBase;
        batch.update(ref, updatePayload);
      } else {
        batch.set(ref, {
          ...payloadBase,
          createdAt: serverTimestamp(),
        });
      }
    });

    for (const oldId of existingAttemptIds) {
      if (!nextIds.has(oldId)) {
        batch.delete(doc(attemptsCol, oldId));
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `users/${uid}/courseAttempts`,
    );
  }
}

export async function loadStudentAttemptsFromFirestore(
  uid: string,
): Promise<StudentResultSession | null> {
  const profileRef = doc(db, 'users', uid, 'private', 'profile');
  const attemptsCol = collection(db, 'users', uid, 'courseAttempts');

  try {
    const [profileSnap, attemptsSnap] = await Promise.all([
      getDoc(profileRef),
      getDocs(query(attemptsCol, where('userId', '==', uid), limit(250))),
    ]);

    if (attemptsSnap.empty) {
      return null;
    }

    const profileData = profileSnap.exists() ? profileSnap.data() : null;
    const records: StudentCourseRecord[] = attemptsSnap.docs.map((d) => {
      const data = d.data();
      const matchedCategory =
        data.matchedCategory && data.matchedCategory !== 'outside'
          ? (data.matchedCategory as CourseCategory)
          : undefined;
      return {
        id: d.id,
        courseCode: String(data.courseCode ?? ''),
        courseTitle: String(data.courseTitle ?? ''),
        credits: Number(data.credits ?? 0),
        rawGrade: String(data.grade ?? ''),
        grade: String(data.grade ?? ''),
        matchStatus:
          data.matchStatus === 'in_curriculum'
            ? 'in_curriculum'
            : 'outside_curriculum',
        matchedCategory,
        isZeroCreditRequirement: Boolean(data.isZeroCreditRequirement),
        sourceType:
          (data.sourceType as StudentCourseRecord['sourceType']) ??
          'interactive',
      };
    });

    records.sort((a, b) => a.courseCode.localeCompare(b.courseCode));

    const updatedAtTs = profileData?.updatedAt;
    const confirmedAt =
      updatedAtTs && typeof updatedAtTs.toDate === 'function'
        ? updatedAtTs.toDate().toISOString()
        : new Date().toISOString();

    return {
      sourceName:
        (profileData?.lastSourceName
          ? String(profileData.lastSourceName)
          : '') || 'ผลการเรียนที่บันทึกไว้ในบัญชี Cloud',
      confirmedAt,
      records,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.LIST,
      `users/${uid}/courseAttempts`,
    );
  }
}

export async function clearStudentAttemptsInFirestore(
  user: User,
): Promise<void> {
  const uid = user.uid;
  const profileRef = doc(db, 'users', uid, 'private', 'profile');
  const attemptsCol = collection(db, 'users', uid, 'courseAttempts');

  try {
    const [profileSnap, attemptsSnap] = await Promise.all([
      getDoc(profileRef),
      getDocs(query(attemptsCol, where('userId', '==', uid), limit(250))),
    ]);

    const batch = writeBatch(db);
    for (const d of attemptsSnap.docs) {
      batch.delete(d.ref);
    }
    if (profileSnap.exists()) {
      batch.update(profileRef, {
        lastSourceName: '',
        lastRecordCount: 0,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `users/${uid}/courseAttempts`,
    );
  }
}
