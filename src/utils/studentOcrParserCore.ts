import type { CurriculumCourse } from '../types/curriculum';
import type { StudentCourseRecord } from '../types/student';
import {
  courseCodeComparisonKey,
  normalizeCourseCode,
} from './curriculumValidation';
import {
  isKnownStudentGrade,
  matchStudentRecordToCurriculum,
  normalizeStudentGrade,
} from './studentValidation';

export interface OcrLineInput {
  text: string;
  confidence?: number;
  previewUrl?: string;
  pageNumber?: number;
}

export interface OcrParseResult {
  records: StudentCourseRecord[];
  needsReviewCount: number;
  autoMatchedCount: number;
}

const SKIP_LINE_PATTERNS = [
  /academic\s+year/i,
  /\bsemester\b/i,
  /\bcourse\b.*\bcredits\b/i,
  /\bcredits\b\s+\d+/i,
  /\bgpa\b/i,
  /total\s+cr/i,
  /cum\.\s*gpa/i,
];

const OCR_PREFIX_ALIASES: Record<string, string> = {
  EFT: 'EPT',
  ERT: 'EPT',
  EEPT: 'EPT',
  EEP: 'EPT',
  EPI: 'EPT',
  EBT: 'EPT',
  EET: 'EPT',
  EM: 'EN',
  EH: 'EN',
  ENT: 'EN',
  CE: 'GE',
  '6E': 'GE',
};

function repairDigitsPart(rawDigits: string): string {
  return rawDigits
    .toUpperCase()
    .replace(/[ODQ]/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/Z/g, '2')
    .replace(/S/g, '5')
    .replace(/G/g, '6')
    .replace(/\?/g, '7')
    .replace(/B/g, '8');
}

function resolveOcrCourseCode(
  rawPrefix: string,
  rawNum: string,
  curriculumByKey: Map<string, CurriculumCourse>,
): { code: string; wasRepaired: boolean } {
  const cleanPrefix = rawPrefix.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cleanNum = repairDigitsPart(rawNum);
  const direct = normalizeCourseCode(`${cleanPrefix} ${cleanNum}`);

  if (curriculumByKey.has(courseCodeComparisonKey(direct))) {
    return {
      code: curriculumByKey.get(courseCodeComparisonKey(direct))!.courseCode,
      wasRepaired: rawNum !== cleanNum,
    };
  }

  const mappedPrefix = OCR_PREFIX_ALIASES[cleanPrefix];
  if (mappedPrefix) {
    const candidate = normalizeCourseCode(`${mappedPrefix} ${cleanNum}`);
    const matched = curriculumByKey.get(courseCodeComparisonKey(candidate));
    return {
      code: matched ? matched.courseCode : candidate,
      wasRepaired: true,
    };
  }

  // Try single-letter prefix substitutions (F->P, R->P, M->N) ONLY if result exists in curriculum
  const prefixVariants = [
    cleanPrefix.replace(/F/g, 'P'),
    cleanPrefix.replace(/R/g, 'P'),
    cleanPrefix.replace(/M/g, 'N'),
    cleanPrefix.replace(/^E{2,}/, 'E'),
  ];
  for (const pv of prefixVariants) {
    if (!pv || pv === cleanPrefix) continue;
    const candidate = normalizeCourseCode(`${pv} ${cleanNum}`);
    const matched = curriculumByKey.get(courseCodeComparisonKey(candidate));
    if (matched) {
      return { code: matched.courseCode, wasRepaired: true };
    }
  }

  return {
    code: direct,
    wasRepaired: rawNum !== cleanNum,
  };
}

function interpretOcrGradeToken(
  rawGradeText: string,
  credits: number,
): { grade: string; needsReview: boolean } {
  const trimmed = rawGradeText.trim();
  if (!trimmed) {
    return { grade: '', needsReview: true };
  }

  // Strip trailing dots/commas/brackets
  const cleaned = trimmed.replace(/^[.,:;|]+|[.,:;|]+$/g, '').trim();
  const normalizedDirect = normalizeStudentGrade(cleaned);
  if (isKnownStudentGrade(normalizedDirect)) {
    return { grade: normalizedDirect, needsReview: false };
  }

  const compact = cleaned.replace(/\s+/g, '');
  const upper = compact.toUpperCase();

  // Clear case/double-letter OCR variants
  if (compact === 'Cc' || compact === 'c') return { grade: 'C', needsReview: false };
  if (compact === 'c+' || compact === 'C＋') return { grade: 'C+', needsReview: false };
  if (compact === 'b+' || compact === 'B＋') return { grade: 'B+', needsReview: false };
  if (compact === 'd+' || compact === 'D＋') return { grade: 'D+', needsReview: false };
  if (compact === 'Aa' || compact === 'a') return { grade: 'A', needsReview: false };
  if (compact === 'Dd' || compact === 'd') return { grade: 'D', needsReview: false };
  if (upper === 'BE' || upper === 'BEE' || upper === 'BB') {
    return { grade: 'B', needsReview: true };
  }

  // 0-credit courses: S often reads as 5, Ss, 5s, $
  if (credits === 0) {
    if (upper === '5' || upper === 'SS' || upper === '5S' || upper === '$') {
      return { grade: 'S', needsReview: true };
    }
    if (upper === 'U') {
      return { grade: 'U', needsReview: false };
    }
    return { grade: '', needsReview: true };
  }

  // Unknown/garbled token like [n], [2], iE, = -> force visual verification
  return { grade: '', needsReview: true };
}

export function parseOcrLinesToStudentRecords(
  lines: OcrLineInput[],
  publishedCourses: CurriculumCourse[],
): OcrParseResult {
  const curriculumByKey = new Map<string, CurriculumCourse>();
  for (const c of publishedCourses) {
    if (c.active === false) continue;
    curriculumByKey.set(courseCodeComparisonKey(c.courseCode), c);
  }

  const records: StudentCourseRecord[] = [];
  let needsReviewCount = 0;
  let autoMatchedCount = 0;

  for (const line of lines) {
    const rawText = line.text.replace(/\s+/g, ' ').trim();
    if (!rawText) continue;
    if (SKIP_LINE_PATTERNS.some((re) => re.test(rawText))) continue;

    // Look for course code near the start of the line (tolerating stray leading pipe/symbol)
    const stripped = rawText.replace(/^[^A-Za-z0-9]+/, '').trim();
    const codeMatch = stripped.match(
      /^([A-Za-z0-9]{2,5})\s*([0-9ODQILZSG?B]{3,4})(?:\s+(.*))?$/i,
    );
    if (!codeMatch) continue;

    const rawPrefix = codeMatch[1];
    const rawNum = codeMatch[2];
    const remainder = (codeMatch[3] ?? '').trim();

    // Must contain at least 2 letters in prefix
    if ((rawPrefix.match(/[A-Za-z]/g) ?? []).length < 2) continue;

    const { code, wasRepaired } = resolveOcrCourseCode(
      rawPrefix,
      rawNum,
      curriculumByKey,
    );
    if (!/^[A-Z]{2,5}\s\d{3,4}$/.test(code)) continue;

    const curriculumMatch = curriculumByKey.get(courseCodeComparisonKey(code));

    // Extract credits and grade from remainder
    const tokens = remainder ? remainder.split(/\s+/) : [];
    let credits = curriculumMatch?.credits ?? 3;
    let gradeTokens = tokens;

    if (tokens.length > 0) {
      const firstTok = tokens[0];
      const upperFirst = firstTok.toUpperCase();
      if (/^\d{1,2}$/.test(firstTok)) {
        const val = Number(firstTok);
        if (val >= 0 && val <= 12) {
          credits = curriculumMatch ? curriculumMatch.credits : val;
          gradeTokens = tokens.slice(1);
        }
      } else if (upperFirst === 'O' && curriculumMatch?.credits === 0) {
        credits = 0;
        gradeTokens = tokens.slice(1);
      } else if (
        (upperFirst === 'EL' || upperFirst === 'EI' || upperFirst === 'LD') &&
        tokens.length >= 2
      ) {
        // Common OCR glitch for "3" or "0" before grade
        gradeTokens = tokens.slice(1);
      }
    }

    const gradeCandidate = gradeTokens.join(' ').trim();
    const { grade, needsReview: gradeNeedsReview } = interpretOcrGradeToken(
      gradeCandidate,
      credits,
    );

    const lowConfidence =
      typeof line.confidence === 'number' && line.confidence < 65;
    const needsReview =
      !grade || gradeNeedsReview || wasRepaired || lowConfidence;

    if (needsReview) needsReviewCount += 1;
    else autoMatchedCount += 1;

    const rec = matchStudentRecordToCurriculum(
      {
        id: crypto.randomUUID(),
        courseCode: code,
        courseTitle: curriculumMatch?.courseTitle ?? `${code} (สกัดจากภาพ/PDF)`,
        credits,
        uploadedCredits: credits,
        rawGrade: gradeCandidate || grade,
        grade,
        matchStatus: 'outside_curriculum',
        sourceType: 'pdf',
        needsHandwrittenInput: needsReview,
        handwrittenPreviewUrl: line.previewUrl,
        pdfPageNumber: line.pageNumber,
      },
      publishedCourses,
    );

    records.push(rec);
  }

  return {
    records,
    needsReviewCount,
    autoMatchedCount,
  };
}
