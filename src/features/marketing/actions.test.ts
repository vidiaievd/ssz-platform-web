import { describe, expect, it } from 'vitest';

import { actionsForViewer, type MarketingAction } from './actions';
import { planPrice, PLANS } from './pricing';

const START: MarketingAction = { label: 'Start free', href: '/register/student', signUp: true };
const TUTOR: MarketingAction = { label: 'Start as a tutor', href: '/register/tutor', signUp: true };
const COURSES: MarketingAction = { label: 'See the courses', href: '/catalogue' };

describe('actionsForViewer', () => {
  it('keeps every action for a visitor who is not signed in', () => {
    expect(actionsForViewer([START, COURSES], null, 'To my dashboard')).toEqual([START, COURSES]);
  });

  it('puts «To my dashboard» where the sign-up was and keeps the rest', () => {
    expect(actionsForViewer([START, COURSES], { roles: ['student'] }, 'To my dashboard')).toEqual([
      { label: 'To my dashboard', href: '/student/dashboard' },
      COURSES,
    ]);
  });

  it('shows one dashboard button for two sign-ups, to the teacher side for a tutor', () => {
    expect(actionsForViewer([START, TUTOR], { roles: ['tutor'] }, 'To my dashboard')).toEqual([
      { label: 'To my dashboard', href: '/school' },
    ]);
  });
});

describe('planPrice', () => {
  it('tells free, paid and by-agreement plans apart', () => {
    expect(planPrice(PLANS.free)).toEqual({ kind: 'free' });
    expect(planPrice(PLANS.start)).toEqual({ kind: 'free' });
    expect(planPrice(PLANS.plus)).toEqual({ kind: 'paid', month: 149, year: 1490 });
    expect(planPrice(PLANS.largeSchool)).toEqual({ kind: 'agreement' });
  });
});
