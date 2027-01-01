import { NextResponse } from 'next/server';

import { bffError } from '@/lib/api/bff-error';
import { getCurrentUser } from '@/features/auth/api/get-current-user';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return new NextResponse(null, { status: 204 });
    return NextResponse.json(user);
  } catch (e) {
    return bffError(e, 'Failed to read the current user');
  }
}
