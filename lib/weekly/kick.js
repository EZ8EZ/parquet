/**
 * THE OUTSIDE NUDGE (D247). GitHub runs scheduled jobs hours late or skips them (21 Dec: one of the
 * hourly Monday watchdog runs fired), and the watchdog that re-runs late jobs is itself a GitHub
 * schedule. A Vercel schedule (vercel.json, app/api/weekly-kick/route.js) calls this to start the
 * watchdog through GitHub's API; the watchdog decides what, if anything, is behind.
 *
 * Needs GITHUB_DISPATCH_TOKEN in Vercel: a fine-grained token for EZ8EZ/parquet with Actions:
 * read and write, nothing else. Without it the run fails loudly in the schedule's history.
 */
export const WATCHDOG_WORKFLOW = "weekly-watchdog.yml";

export async function kickWatchdog({ token, repo = "EZ8EZ/parquet", ref = "main", fetchImpl = fetch } = {}) {
  if (!token) throw new Error("GITHUB_DISPATCH_TOKEN is not set: the watchdog was not started");
  const res = await fetchImpl(`https://api.github.com/repos/${repo}/actions/workflows/${WATCHDOG_WORKFLOW}/dispatches`, {
    method: "POST",
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "x-github-api-version": "2022-11-28",
      "content-type": "application/json",
    },
    body: JSON.stringify({ ref }),
    signal: AbortSignal.timeout(15_000),
  });
  // GitHub answers 204 for a dispatch; never echo the body, it can quote the request
  if (res.status !== 204) throw new Error(`watchdog dispatch failed: HTTP ${res.status}`);
  return { dispatched: WATCHDOG_WORKFLOW, repo, ref };
}
