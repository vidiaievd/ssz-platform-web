import { describe, expect, it } from 'vitest';

import { schoolLearnerOf } from './use-school-learner';

const COURSE = 'course-1';

describe('schoolLearnerOf (OPEN-QUESTIONS П-9)', () => {
  it('is false only for an active enrolment in the course without a school', () => {
    expect(
      schoolLearnerOf([{ containerId: COURSE, schoolId: null, status: 'active' }], COURSE),
    ).toBe(false);
    expect(schoolLearnerOf([{ containerId: COURSE, schoolId: '', status: 'ACTIVE' }], COURSE)).toBe(
      false,
    );
  });

  it('is true for a school’s enrolment', () => {
    expect(
      schoolLearnerOf([{ containerId: COURSE, schoolId: 'school-1', status: 'ACTIVE' }], COURSE),
    ).toBe(true);
  });

  it('keeps the school’s words whenever it does not know', () => {
    expect(schoolLearnerOf(null, COURSE)).toBe(true);
    expect(schoolLearnerOf(null, null)).toBe(true);
    expect(
      schoolLearnerOf([{ containerId: 'other', schoolId: null, status: 'ACTIVE' }], COURSE),
    ).toBe(true);
    // An unenrolled row of the course is no evidence of the current one.
    expect(
      schoolLearnerOf([{ containerId: COURSE, schoolId: null, status: 'unenrolled' }], COURSE),
    ).toBe(true);
  });

  // Plan 91, finding 1.8-16: a redo from «My work» told a learner with no school that a teacher reads it.
  describe('outside a course', () => {
    it('is false for a learner whose every enrolment is their own', () => {
      expect(
        schoolLearnerOf([{ containerId: COURSE, schoolId: null, status: 'active' }], null),
      ).toBe(false);
    });

    it('is true as soon as one active enrolment is through a school', () => {
      expect(
        schoolLearnerOf(
          [
            { containerId: COURSE, schoolId: null, status: 'active' },
            { containerId: 'other', schoolId: 'school-1', status: 'ACTIVE' },
          ],
          null,
        ),
      ).toBe(true);
    });

    it('keeps the school’s words with no active enrolment to go by', () => {
      expect(schoolLearnerOf([], null)).toBe(true);
      expect(
        schoolLearnerOf([{ containerId: COURSE, schoolId: null, status: 'COMPLETED' }], null),
      ).toBe(true);
    });
  });
});
