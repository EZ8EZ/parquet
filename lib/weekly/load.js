/**
 * The weekly watchdog's last report (D239): weekly/status.json on the data branch, written hourly
 * Monday to Wednesday by .github/workflows/weekly-watchdog.yml. Null when it has never run or the
 * read fails. Never throws.
 */
const URL_ = process.env.PARQUET_WEEKLY_STATUS_URL || "https://raw.githubusercontent.com/EZ8EZ/parquet/data/weekly/status.json";

/** One row's state for the page: current, waiting (inside its grace window), held (an input is behind), behind. Pure. */
export function rowState(r) {
  if (r.fresh) return "current";
  if (!r.due) return "waiting";
  if (r.blocked?.length) return "held";
  return "behind";
}

export async function loadWeeklyStatus() {
  try {
    const res = await fetch(URL_, { signal: AbortSignal.timeout(5_000), next: { revalidate: 300 } });
    if (!res.ok) return null;
    const d = await res.json();
    return d && Array.isArray(d.rows) ? d : null;
  } catch {
    return null;
  }
}
