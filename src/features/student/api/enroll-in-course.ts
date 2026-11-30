export type EnrollOutcome = 'enrolled' | 'already' | 'failed';

/**
 * Enrols the signed-in learner in a public course (BFF `POST /api/enrollment`). A repeat is not an
 * error for the screen: 409 "Already enrolled" means the course is there to continue. An obsolete
 * course (409 `COURSE_OBSOLETE`) is a refusal.
 */
export async function enrollInCourse(containerId: string): Promise<EnrollOutcome> {
  try {
    const res = await fetch('/api/enrollment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ containerId }),
    });
    if (res.status === 201 || res.ok) return 'enrolled';
    if (res.status === 409) {
      const body = (await res.json().catch(() => null)) as { code?: string } | null;
      return body?.code === 'COURSE_OBSOLETE' ? 'failed' : 'already';
    }
    return 'failed';
  } catch {
    return 'failed';
  }
}
