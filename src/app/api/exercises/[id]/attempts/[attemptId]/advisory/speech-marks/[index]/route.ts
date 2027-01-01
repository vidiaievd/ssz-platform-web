import type { NextRequest } from 'next/server';

import { putDispute } from '@/features/student/self-review/server/dispute-route';

export function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; attemptId: string; index: string }> },
) {
  return putDispute(request, params, 'speech-marks');
}
