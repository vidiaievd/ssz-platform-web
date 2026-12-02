import { redirectToSignedLink } from '../../../signed-redirect';

type Params = { params: Promise<{ id: string; assetId: string }> };

/**
 * A recording or upload the archive lists — where the links in its `files.json` lead
 * (plan 96, step 15). Only while that archive lives, only for its owner.
 */
export async function GET(request: Request, { params }: Params) {
  const { id, assetId } = await params;
  return redirectToSignedLink(
    request,
    `/me/data-export/${encodeURIComponent(id)}/files/${encodeURIComponent(assetId)}`,
  );
}
