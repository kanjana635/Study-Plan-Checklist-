# Project Blueprint — Course Completion Checker

**Version:** 1.0 (Discovery-approved scope; selected implementation details remain pending)  
**Project:** Course Completion Checker  
**Primary language:** Thai  
**Development environment:** Google AI Studio — Build Mode  
**Document status:** Working Blueprint. Do not treat unresolved items as approved policy.

---

## 1. Project Overview

Course Completion Checker is a web application for checking a student's completed courses against the requirements of the selected curriculum. It identifies:

1. Required courses that have not yet been passed.
2. The semester assigned to each remaining course in the applicable Degree Plan.
3. Courses passed by the student that do not appear in the selected curriculum.
4. Progress toward credit-based elective requirements.

The application is an academic checking aid. It must clearly distinguish a curriculum/degree-plan result from an official graduation audit or actual course-offering confirmation.

## 2. Version 1 Scope — Confirmed

Version 1 is intentionally limited to one curriculum and one study-plan group.

| Item | Version 1 decision |
|---|---|
| Curriculum | Academic year 2566 |
| Student cohort | 1/2 only |
| Study plan | Regular plan only |
| Cohorts/plans excluded | 1/1, cohort 2, and cooperative education |
| Curriculum source | Pages 5–10 of the supplied PDF |
| Degree Plan source | Pages 11–17 of the supplied PDF, using only cohort 1/2 / regular-plan entries |
| Future curricula | Design the data model so additional curriculum editions can be added later, but do not build multi-curriculum administration in V1 |

Do not mix excluded cohort or cooperative-plan rows into V1 data.

## 3. Source Document and Academic Structure

The supplied document is **รายวิชาตามข้อกำหนดของหลักสูตร.pdf**, curriculum year 2566, for the B.B.A. in Entrepreneurship.

The document states a total requirement of at least 132 credits:

| Curriculum category | Required credits |
|---|---:|
| General Education | 30 |
| Core Courses | 54 |
| Major Requirements | 30 |
| Major Electives | 12 |
| Free Electives | 6 |
| **Total** | **132** |

The curriculum course lists are on printed pages 5–10:
- General Education: English group and Integrated Professional Skills group.
- Core Courses: accounting, economics, law, quantitative methods, business administration, and language.
- Major Requirements: required major courses, including zero-credit Business Workshop and Consulting courses.
- Major Electives: choose courses totalling at least 12 passed credits from the listed elective set.
- Free Electives: choose courses totalling at least 6 passed credits. The document states that free electives may be selected from university courses offered or the listed free-elective set.

The Degree Plan is on printed pages 11–17. It contains semester placement by year. For V1, use only the column for cohort 1/2 and the regular plan. The Degree Plan is a planned semester reference; it is not proof that a course is actually offered in a particular future academic term.

**Important implementation rule:** Do not infer or manually fabricate course rows from visual alignment. During the curriculum-import module, parse the source and show a reviewable preview so an administrator can verify course code, title, credits, category, and semester mapping before saving.

## 4. User Roles and Main Workflow

### Intended roles
- **Administrator:** prepares and maintains the V1 curriculum and Degree Plan data.
- **Student:** uploads their academic results and reviews their completion status.

Role-based access and the exact sign-in model are pending the security-level decision in Section 13. Do not implement public access to real student grades before this is decided.

### Intended workflow
1. Administrator imports the curriculum data and Degree Plan data for curriculum 2566 / cohort 1/2 / regular plan.
2. The system validates the imported records and presents a preview with errors and warnings.
3. Administrator confirms and publishes the dataset.
4. Student provides their completed-course record.
5. The system validates the student file and extracts course attempts.
6. The checking engine applies the approved pass rules and elective-credit rules.
7. The result screen displays passed requirements, remaining requirements, Degree Plan semester mapping, elective-credit totals, and courses outside the selected curriculum.

## 5. Core Functional Requirements

### MUST HAVE — V1

**FR-01: Curriculum scope**
- Use only curriculum year 2566, cohort 1/2, regular study plan.
- Keep curriculum data separate from student result data.
- Store a curriculum identifier/version even though only one curriculum is active in V1.

**FR-02: Curriculum and Degree Plan data**
- Support administrator import of the curriculum and Degree Plan.
- Curriculum and Degree Plan may originate from the same PDF but must be stored as logically separate datasets.
- Validate required fields and duplicate course codes.
- Show a preview before an administrator confirms import.
- Preserve source category and course credits.
- Do not silently overwrite a previously confirmed dataset.

**FR-03: Student result input**
- Allow a student to provide a file containing course codes and grades/results.
- The exact accepted student-file format and column mapping are not yet confirmed.
- Do not assume a student file contains only passed courses; it may contain multiple attempts.
- For the first implementation, keep raw student files in browser memory only and do not upload/store the original file unless a later approved design requires it.

**FR-04: Course matching**
- Use normalized course code as the primary matching key.
- Normalize harmless formatting differences such as extra spaces and letter case.
- Do not match by course title alone.
- If a course code is missing, malformed, duplicated, or ambiguous, show a validation issue instead of guessing.

**FR-05: Pass criteria**
- Courses with credits greater than zero: grade D or higher is passed.
- Zero-credit courses: grade S is passed.
- Zero-credit grade U is not passed.
- Grade F is not passed for credit-bearing courses.
- Unknown, blank, or unsupported grades must be flagged for review and must not be silently treated as passed.

**FR-06: Required-course checking**
- Each required course in General Education, Core Courses, and Major Requirements must be passed.
- Zero-credit required courses must still be checked, even though they add zero credits.
- Show remaining required courses individually.

**FR-07: Elective-credit checking**
- Major Electives: count passed eligible major-elective credits and require at least 12 credits.
- Free Electives: count passed eligible free-elective credits and require at least 6 credits.
- Display required, earned, and remaining credits for each elective category.
- Do not require every elective listed in the curriculum to be completed.
- Prevent the same passed course from being counted more than once within the same elective requirement.
- Eligibility and possible double-counting across categories must follow the curriculum's rules; do not allow one course to satisfy both elective categories unless the administrator-approved curriculum configuration explicitly permits it.

**FR-08: Degree Plan semester mapping**
- For each remaining required course, show its planned semester from the V1 Degree Plan.
- Use clear labels such as Year 2 — Semester 1 or Year 3 — Semester 2.
- If a course is not mapped, display “ไม่พบข้อมูลภาคการศึกษาใน Degree Plan” rather than guessing.
- Do not label the Degree Plan mapping as a confirmed current course offering.
- Elective placeholders such as “Major Elective 1” and “Free Elective 1” are planning slots, not course codes. Do not invent a specific elective course from a placeholder.

**FR-09: Courses outside the selected curriculum**
- Show courses the student passed that do not match a course code in the selected curriculum dataset.
- Label them as “รายวิชาที่สอบผ่าน แต่ไม่พบในหลักสูตรที่เลือก”.
- Do not claim these courses are ineligible for graduation credit. They may be electives or have other academic treatment that requires institutional review.

**FR-10: Result summary**
- Show passed required courses, remaining required courses, major-elective credits, free-elective credits, and outside-curriculum passed courses.
- If every applicable requirement is satisfied, show “เรียนครบตามข้อกำหนดของหลักสูตร” with a note that the result is an automated check based on the imported data and stated rules.
- Progress percentage, if shown, must be clearly defined. Do not use a simple course-count percentage as a substitute for the 132-credit audit.

### SHOULD HAVE — after core V1 works
- Downloadable result report (Excel or PDF).
- Better error report for import validation.
- Administrator correction interface for imported rows.
- Clear audit trail for curriculum dataset publication.

### COULD HAVE
- Dashboard visualizations.
- Comparison between multiple curriculum editions.
- Additional study-plan cohorts.

### LATER — explicitly out of V1
- Live connection to the university registrar/student information system.
- Actual future-term course offering and seat availability.
- Cooperative education plan and other cohorts.
- Automatic official graduation certification.

## 6. Academic Rules and Edge Cases

### 6.1 Repeated course attempts — pending decision
The policy for repeated attempts has not yet been confirmed. The system must not silently choose “latest attempt”, “best grade”, or “any passed attempt” as institutional policy.

Until confirmed:
- Preserve individual attempts as separate records.
- Keep the completion-checking function isolated so the rule can be changed in one place.
- Mark repeated-course cases for review or use a clearly identified provisional rule only in test data.
- Do not present a final real-student completion result when repeated attempts materially affect the result and the rule is unresolved.

### 6.2 Course equivalency / substitutions
Course equivalency, transfer credit, exemptions, substitutions, and waived prerequisites are not confirmed for V1. Do not infer equivalency from similar titles. Flag unmatched or ambiguous cases for administrator review.

### 6.3 Prerequisites
The source curriculum includes prerequisite information. V1 completion checking is based on passed course requirements and Degree Plan mapping. Prerequisite enforcement is not included unless explicitly added later; do not claim that a student is eligible to register merely because a semester is displayed.

### 6.4 Credit totals
The source curriculum totals 132 credits. The system should show category totals and the two elective-credit thresholds. It must not claim official graduation eligibility if the source data or student record does not allow a complete audit of every rule.

## 7. Data Model — Initial Proposal

Use normalized structured records rather than storing whole PDFs or spreadsheets as Base64.

Suggested logical collections/entities:

### `curricula`
- `curriculumId`
- `academicYear` (2566)
- `programName`
- `cohort` (1/2)
- `studyPlan` (regular)
- `status` (draft / published)
- `sourceFileName`
- `createdAt`, `updatedAt`

### `curriculumCourses`
- `curriculumId`
- `courseCode`
- `courseTitle`
- `credits`
- `category` (general_education / core / major_required / major_elective / free_elective)
- `subcategory` (optional)
- `isZeroCreditRequirement`
- `prerequisiteText` (reference only in V1)
- `sourcePage`
- `active`

### `degreePlanMappings`
- `curriculumId`
- `courseCode` or planning-slot identifier
- `yearLevel`
- `semester` (1 / 2)
- `cohort` (1/2)
- `studyPlan` (regular)
- `sourcePage`
- `mappingStatus` (verified / needs_review)

### `studentProfiles` (only if required by the chosen security model)
- `uid`
- `displayName` (optional)
- `role`
- `createdAt`

### `studentCourseAttempts`
- `uid`
- `courseCode`
- `grade`
- `credits` (from trusted curriculum mapping where applicable; do not trust a student-uploaded credit value over the curriculum)
- `term` / `academicYear` (if supplied)
- `attemptIndex` or source row identifier
- `createdAt`

Avoid storing raw student transcript files in Firestore. Store only the minimum structured fields needed for the check, and only after the security and retention policy is approved.

## 8. Technical Architecture — Proposed, subject to security approval

- Frontend: React + TypeScript.
- Build workflow: Google AI Studio Build Mode.
- Hosting: Firebase Hosting.
- Database: Cloud Firestore for approved structured curriculum data and, if approved, minimal student result data.
- Authentication: Firebase Authentication only after security level and user-access model are confirmed.
- Spreadsheet parsing: a browser-side parser such as SheetJS (`xlsx`) if the student/admin file format is confirmed as Excel; CSV support may be added.
- PDF parsing: do not assume reliable extraction from a visually formatted PDF. Prefer a one-time reviewed conversion to structured data or a controlled import workflow with preview.
- V1 default cost target: Firebase Spark (free) plan.
- Do not introduce Cloud Functions, Cloud Run, Firebase Storage, paid services, or any other billable service without explicit approval.
- Never put Gemini API keys, service-account credentials, or other secrets in frontend code or Firestore.
- Do not use Base64 in Firestore as a general file-storage strategy.

### File handling constraint
Because Firebase Storage is not part of the approved default architecture, raw source files should be parsed locally in the browser where feasible. Save only validated structured records. If the chosen security or workflow requires persistent raw-file storage, pause and request approval for an alternative architecture and its possible costs.

## 9. UI / UX Principles

- Thai-first interface with a readable Thai font.
- Minimalist layout: few navigation items, plain labels, no unnecessary cards or nested panels.
- Responsive desktop and mobile layouts.
- Clear distinction between “ผ่านแล้ว”, “ยังไม่ผ่าน/ยังไม่พบผลผ่าน”, and “ไม่พบในหลักสูตร”.
- Always show validation errors in understandable Thai.
- Do not show a green “complete” status when unresolved data-quality errors could change the result.
- Dates, if shown, should use Buddhist Era unless the user later chooses otherwise.

## 10. Privacy, Security, and Data Protection

Student grades are personal educational data. The app must not be deployed for real student use until a security level is selected and tested.

Security level selection remains pending:
- Level 0: demo only, fake data only.
- Level 1: personal use with Google Sign-In and per-user ownership.
- Level 2: internal team use, known users/email allowlist, roles, and Firestore rules enforcing access and ownership.
- Level 3: public or higher-sensitivity deployment with stronger validation, abuse controls, audit fields, and privacy notice.

**Recommendation for consideration:** Level 2 is likely the most appropriate starting point if access is limited to known students and administrators. This is a recommendation, not an approved decision.

Do not build real-grade access rules until the user confirms the security level and who may register/sign in. Client-side hiding is not security; Firestore Security Rules must enforce access.

## 11. Open Decisions — Must Be Confirmed Before Relevant Modules

| Decision | Current status | Why it matters |
|---|---|---|
| Repeated course policy | Pending | Determines whether one passed attempt is sufficient or which attempt controls |
| Security level (0–3) | Pending; Level 2 recommended for internal use | Determines authentication, roles, access rules, and deployment readiness |
| Student result file format and columns | Pending sample file | Determines parser and validation |
| Whether student results include all attempts or passed courses only | Pending | Affects repeat-course handling |
| Exact admin/student account provisioning | Pending | Required for authentication and access control |
| Firestore location | Pending | Must be selected before database creation; changing later may require migration |
| Degree Plan extraction review | Pending implementation review | Prevents incorrect cohort/plan/semester mapping |

If a decision is not needed for a module, keep it explicitly pending and do not invent a policy.

## 12. Module Plan

### Module 1 — Project Foundation and UI Shell
- Create the React + TypeScript application foundation.
- Establish a clean, responsive Thai-first visual system.
- Create the app shell and navigation placeholders for Dashboard, Curriculum Data, and Student Check.
- Add a small set of clearly labelled mock/demo data only.
- Do not connect Firebase, create Firestore, implement authentication, upload real files, or store real student grades in this module.
- Add a clear demo-data label so mock information cannot be mistaken for real student data.

### Module 2 — Curriculum and Degree Plan Import
- Implement import workflow for the administrator.
- Support the confirmed source format(s).
- Parse curriculum pages 5–10 and the cohort 1/2 regular Degree Plan rows from pages 11–17.
- Show editable/reviewable preview, validation, and explicit publish confirmation.
- Save structured, verified curriculum and Degree Plan data only after architecture/security approval.

### Module 3 — Student Result Import and Validation
- Implement student-file upload and browser-side parsing.
- Validate required columns, course codes, grades, duplicates, and repeated attempts.
- Avoid persistent raw-file storage.

### Module 4 — Completion Checking Engine
- Implement pass criteria, required-course checks, elective-credit totals, and out-of-curriculum list.
- Implement repeated-course handling only after the user confirms the policy.
- Add test cases for zero-credit S/U courses and elective-credit thresholds.

### Module 5 — Degree Plan Mapping and Results UI
- Display remaining courses with planned year/semester.
- Display unmapped courses clearly.
- Present the summary and full result list.

### Module 6 — Authentication, Security Rules, and Deployment
- Implement only the confirmed security level.
- Test access isolation with at least two test accounts and role-based cases as applicable.
- Confirm Firestore location and Firebase plan before creating resources.
- Deploy only after user acceptance tests.

Modules may be reordered after the file schema and security decisions are confirmed. Do not combine multiple modules into one large implementation prompt.

## 13. Definition of Done for V1

V1 is ready for controlled user testing only when:
1. The approved 2566 / cohort 1/2 / regular-plan curriculum data has been reviewed.
2. Degree Plan mappings have been checked against the source document.
3. The student result parser handles the confirmed file format and reports invalid rows.
4. The pass criteria work for credit-bearing and zero-credit courses.
5. Major Elective and Free Elective credits are calculated correctly.
6. Repeated-course policy is confirmed and implemented.
7. Courses outside the curriculum are listed without claiming they cannot count toward graduation.
8. Unmapped courses are shown without guessed semesters.
9. Security level is confirmed and access rules are tested before real student data is used.
10. The user completes the acceptance tests and confirms the results.

---

## 14. Current Build Instruction

Proceed one module at a time. Start with Module 1 only.

Before every module:
- Ask the user to save a restore point/version of the current project.
- Give one focused English prompt.
- Include concise test steps.
- Do not claim success until the user reports the test result.
- Preserve existing working features; do not recreate the project during later modules.
