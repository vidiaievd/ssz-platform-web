import { serverFetch } from '@/lib/api/server-fetcher';
import type { Container } from '@/features/content/types';

/**
 * The language a container is explained in (plan 100). Exercises and modules created
 * from a container take it, so what the author writes there is labelled with the
 * language it is actually written in. `undefined` for a container the service has no
 * language for; the server then applies its own default.
 */
export async function baseLanguageOf(containerId: string): Promise<string | undefined> {
  const container = await serverFetch<Container>({
    service: 'content',
    path: `/containers/${containerId}`,
    method: 'GET',
  });
  return container.baseLanguage || undefined;
}
