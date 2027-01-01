import { StrictMode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import en from '../../../../messages/en/Enrollment.json';
import { resolveOnboardingSettings } from '@/lib/enrollment/settings-defaults';
import type { Membership, SchoolOnboardingSettings } from '@/features/enrollment/types';
import { OnboardingStepper } from './onboarding-stepper';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const membership: Membership = {
  id: 'm1',
  schoolId: 's1',
  schoolSlug: 'test-school',
  schoolName: 'Test School',
  status: 'onboarding',
  source: 'public-apply',
  language: 'nb',
  createdAt: '2026-01-01',
};

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue({ ok: true });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function show(settings: SchoolOnboardingSettings) {
  return render(
    <StrictMode>
      <NextIntlClientProvider locale="en" messages={{ Enrollment: en }}>
        <OnboardingStepper membership={membership} settings={settings} />
      </NextIntlClientProvider>
    </StrictMode>,
  );
}

describe('OnboardingStepper (plan 91, 1.8-212)', () => {
  it('starts with availability: there is no level test to take', () => {
    show(resolveOnboardingSettings());
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText(en.Availability.subtitle)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('completes once by itself when the test was the only step asked for', async () => {
    show(
      resolveOnboardingSettings({
        placement: { mode: 'platform', reusePlatformResult: true },
        interview: { required: false, autoPlaceByScore: true },
        availability: { collect: false },
      }),
    );
    expect(await screen.findByText(en.Onboarding.allDoneTitle)).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith('/api/enrollment/memberships/m1/transition', expect.anything());
  });
});
