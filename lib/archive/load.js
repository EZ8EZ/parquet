/**
 * The league archive the weekly job keeps on the data branch (D228, .github/workflows/history.yml):
 * per season, the official regular-season results and the winners bracket. Only seasons whose league
 * id matches the chain the page is reading are used, so another league's archive (the fixture league,
 * a fork) never names the wrong teams. Never throws; null when nothing usable is kept.
 */
const BASE = process.env.PARQUET_ARCHIVE_BASE || "https://raw.githubusercontent.com/EZ8EZ/parquet/data/history";

async function getJson(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5_000), next: { revalidate: 3600 } });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/**
 * @param {{ season: string, leagueId: string }[]} chain
 * @returns {Promise<{ season: string, games: object[], winners: object[] }[]|null>}
 */
export async function loadArchiveResults(chain) {
  try {
    const index = await getJson(`${BASE}/index.json`);
    if (!Array.isArray(index?.seasons)) return null;
    const want = new Map(chain.map((l) => [String(l.season), String(l.leagueId)]));
    const kept = index.seasons.filter((s) => want.get(String(s.season)) === String(s.leagueId));
    const out = await Promise.all(
      kept.map(async (s) => {
        const [results, brackets] = await Promise.all([getJson(`${BASE}/${s.season}/results.json`), getJson(`${BASE}/${s.season}/brackets.json`)]);
        if (!Array.isArray(results?.games)) return null;
        return { season: String(s.season), games: results.games, winners: Array.isArray(brackets?.winners) ? brackets.winners : [] };
      }),
    );
    const seasons = out.filter(Boolean);
    return seasons.length ? seasons : null;
  } catch {
    return null;
  }
}
