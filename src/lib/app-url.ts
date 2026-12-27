type Env = Record<string, string | undefined>;

/**
 * Where reset links point. APP_URL wins; on Vercel the fallback is the branch's own address for a
 * preview and the production domain otherwise. Never taken from the request, so a forged Host
 * header can't redirect the link.
 */
export function appUrl(env: Env = process.env): string {
  if (env.APP_URL) return env.APP_URL.replace(/\/+$/, "");
  if (env.VERCEL_ENV === "preview" && env.VERCEL_BRANCH_URL) return `https://${env.VERCEL_BRANCH_URL}`;
  if (env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}
