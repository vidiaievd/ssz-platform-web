import 'server-only';

import type { NextResponse } from 'next/server';

import { bffError } from '@/lib/api/bff-error';

import type { CurrentUser } from '../types/current-user';
import { getCurrentUser } from './get-current-user';

/**
 * `getCurrentUser` for a route handler: when the auth service does not answer, the response to send
 * (502) instead of an exception — neither "unauthorized" nor an empty list.
 */
export async function viewerOrOutage(): Promise<CurrentUser | null | NextResponse> {
  try {
    return await getCurrentUser();
  } catch (e) {
    return bffError(e, 'Failed to read the current user');
  }
}
