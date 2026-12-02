import { redirectToSignedLink } from '../../signed-redirect';

type Params = { params: Promise<{ id: string }> };

/** The archive itself: a fresh one-hour storage link on every click (plan 96, step 19). */
export async function GET(request: Request, { params }: Params) {
  const { id } = await params;
  return redirectToSignedLink(request, `/me/data-export/${encodeURIComponent(id)}/download`);
}
