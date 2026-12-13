import { dashboardPathFor } from './routes';

/**
 * One button of a site block (hero, call-to-action band). A block shows at most two: the first is
 * the main one, the second is quieter (brief «one main action per screen»).
 */
export type MarketingAction = {
  label: string;
  href: string;
  /**
   * The action starts a sign-up or a sign-in. A signed-in visitor does not need it: they get «To my
   * dashboard» in its place (spec 20 §6 «Состояния»).
   */
  signUp?: boolean;
};

/** Who is looking at the page: `null` — nobody signed in. */
export type MarketingViewer = { roles: readonly string[] } | null;

/**
 * The actions a block shows to this viewer. Signed in: the first sign-up action becomes «To my
 * dashboard» in its place, the other sign-up actions go (one dashboard button is enough), every
 * other action stays. Nobody signed in: the actions as given.
 */
export function actionsForViewer(
  actions: readonly MarketingAction[],
  viewer: MarketingViewer,
  dashboardLabel: string,
): MarketingAction[] {
  if (viewer === null) return [...actions];
  const result: MarketingAction[] = [];
  let dashboardShown = false;
  for (const action of actions) {
    if (!action.signUp) {
      result.push(action);
    } else if (!dashboardShown) {
      result.push({ label: dashboardLabel, href: dashboardPathFor(viewer.roles) });
      dashboardShown = true;
    }
  }
  return result;
}
