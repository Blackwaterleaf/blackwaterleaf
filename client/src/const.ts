export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

/**
 * Opens the BlackWaterLeaf sign-in page (/login). The login runs with Google
 * directly or with e-mail and password; the former Manus sign-in is gone.
 * Never call this during render.
 */
export const startLogin = () => {
  if (window.location.pathname !== "/login") window.location.assign("/login");
};
