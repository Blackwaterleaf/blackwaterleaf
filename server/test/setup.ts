// Loaded only by Vitest, before application modules read their environment.
// Never provide a fallback key in production runtime code.
process.env.JWT_SECRET ||=
  "ci-only-blackwaterleaf-test-key-2026-not-production";
process.env.VITE_APP_ID ||= "bwl-test";
