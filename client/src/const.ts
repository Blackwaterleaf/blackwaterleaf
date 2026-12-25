import { safeReturnTo } from "@shared/returnTo";

export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

/**
 * Opens the BlackWaterLeaf sign-in page (/login). The login runs with Google
 * directly or with e-mail and password; the former Manus sign-in is gone.
 * An optional same-site return path (e.g. "/assistant") brings the user back
 * to where they started. Never call this during render.
 */
export const startLogin = (returnTo?: unknown) => {
  if (window.location.pathname === "/login") return;
  const target = safeReturnTo(returnTo);
  window.location.assign(target ? `/login?returnTo=${encodeURIComponent(target)}` : "/login");
};

export const googleStartUrl = (returnTo?: unknown) => {
  const target = safeReturnTo(returnTo);
  return target ? `/api/oauth/google/start?returnTo=${encodeURIComponent(target)}` : "/api/oauth/google/start";
};
