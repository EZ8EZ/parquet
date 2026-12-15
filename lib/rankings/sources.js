/**
 * PUBLIC DYNASTY RANKINGS, PARSED (D241). One pure parser per source: page text in,
 * `{ rows, asOf }` out, where a row is what the source printed (rank, name, team, and
 * birth date when it has one). No network and no Next imports here; the fetching, the
 * timeouts and the cache live in ./consensus.js. Nothing parsed is ever committed to
 * the repo: the rankings are other people's work and are read at request time.
 *
 * Every parser returns an empty `rows` rather than throwing on a page it does not
 * recognise, so a redesign upstream shows up as "0 rows" on the board's source list,
 * not as a crash.
 */

/** Where each source lives. */
export const SOURCE_URLS = {
  hashtag: "https://hashtagbasketball.com/fantasy-basketball-dynasty-rankings",
  dizzleArchive: "https://dizzledynasty.substack.com/api/v1/archive?sort=new",
  dizzlePost: (slug) =>
    `https://dizzledynasty.substack.com/api/v1/posts/${encodeURIComponent(slug)}`,
  dizzleSheetCsv: (id) =>
    `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/export?format=csv`,
  fantasypros: "https://www.fantasypros.com/nba/rankings/dynasty-overall.php",
};

/**
 * The Dizzle Dynasty sheet the November 2026 update linked. Used only when the Substack
 * lookup for the newest rankings post fails; a newer post's sheet always wins.
 */
export const DIZZLE_FALLBACK_SHEET = "1EmReTa5KUcFFMCy8Fq-NpQG3WU0pMY7XNW54G3EPbEM";

const POSITIONS = new Set(["PG", "SG", "SF", "PF", "C", "G", "F"]);

/** @typedef {{ rank: number, name: string, team: string|null, dob?: string|null }} SourceRow */

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
/** @param {string} s */
export function decodeEntities(s) {
  return String(s ?? "").replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
/** "01 December 2026" -> "2026-12-01", else null. */
export function parseDayMonthYear(s) {
  const m = String(s ?? "").match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (!m) return null;
  const mi = MONTHS.indexOf(m[2].toLowerCase());
  if (mi < 0) return null;
  return `${m[3]}-${String(mi + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

/**
 * HASHTAG BASKETBALL. Each player is a `div.dyn-card` holding `.dyn-rank` (the printed
 * rank), `.dyn-name` and badges (position or positions, team, age). Future draft picks are
 * ranked in the same list ("2027 Draft (Pick 1)", team badge "DRA"); they are dropped
 * here and counted, and the printed rank of every player is kept as printed.
 * @param {string} html
 * @returns {{ rows: SourceRow[], asOf: string|null, skipped: number }}
 */
export function parseHashtag(html) {
  const text = String(html ?? "");
  const updated = text.match(/<strong>\s*Updated:\s*<\/strong>\s*([^<]+)/i);
  const asOf = updated ? parseDayMonthYear(updated[1]) : null;
  const rows = [];
  let skipped = 0;
  const chunks = text.split(/class="card dyn-card"/).slice(1);
  for (const chunk of chunks) {
    const rank = chunk.match(/class="dyn-rank">\s*(\d+)/);
    const name = chunk.match(/class="dyn-name">\s*([^<]+)/);
    if (!rank || !name) continue;
    const badges = [...chunk.matchAll(/class="badge badge-light-secondary">\s*([^<]*?)\s*</g)].map((m) => m[1]);
    const n = decodeEntities(name[1]).replace(/\s+/g, " ").trim();
    // Badges run position(s), team, age ("PF", "C", "OKC", "24.5yo"): a two-position
    // player has two position badges, so the team is the last code that is not one.
    const team = badges.filter((b) => /^[A-Z]{2,4}$/.test(b) && !POSITIONS.has(b)).at(-1) ?? null;
    if (/^\d{4}\s+draft\b/i.test(n) || team === "DRA") {
      skipped++;
      continue;
    }
    rows.push({ rank: Number(rank[1]), name: n, team });
  }
  return { rows, asOf, skipped };
}

/**
 * A small RFC 4180 reader: quoted fields, doubled quotes, CRLF. Enough for a Google
 * Sheets CSV export.
 * @param {string} text
 * @returns {string[][]}
 */
export function parseCsv(text) {
  const out = [];
  let row = [];
  let field = "";
  let quoted = false;
  const s = String(text ?? "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      out.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    out.push(row);
  }
  return out;
}

/**
 * DIZZLE DYNASTY's sheet: a header row ("#, Player, Position, Team, DOB, ..."), then one
 * row per player, with "TIER BREAK" rows between tiers. Columns are found by header
 * name, so an added column does not shift anything.
 * @param {string} csv
 * @returns {{ rows: SourceRow[] }}
 */
export function parseDizzleCsv(csv) {
  const table = parseCsv(csv);
  const h = table.findIndex((r) => r.some((c) => c.trim() === "#") && r.some((c) => /^player$/i.test(c.trim())));
  if (h < 0) return { rows: [] };
  const col = (re) => table[h].findIndex((c) => re.test(c.trim()));
  const ci = { rank: col(/^#$/), name: col(/^player$/i), team: col(/^team$/i), dob: col(/^dob$/i) };
  const rows = [];
  for (const r of table.slice(h + 1)) {
    const rank = Number((r[ci.rank] ?? "").trim());
    const name = (r[ci.name] ?? "").trim();
    if (!Number.isInteger(rank) || rank < 1 || !name || /tier break/i.test(name)) continue;
    rows.push({
      rank,
      name,
      team: ci.team >= 0 ? (r[ci.team] ?? "").trim() || null : null,
      dob: ci.dob >= 0 ? (r[ci.dob] ?? "").trim() || null : null,
    });
  }
  return { rows };
}

/**
 * The newest free Dizzle Dynasty post whose title says it is a dynasty RANKINGS update
 * (not a rookie board or a mock draft), from Substack's public archive JSON.
 * @param {any} json
 * @returns {{ slug: string, date: string|null, title: string } | null}
 */
export function latestDizzleRankingsPost(json) {
  const posts = Array.isArray(json) ? json : Array.isArray(json?.posts) ? json.posts : [];
  const hits = posts
    .filter((p) => p && typeof p.slug === "string" && typeof p.title === "string")
    .filter((p) => /dynasty/i.test(p.title) && /rankings/i.test(p.title) && !/rookie|big board|mock/i.test(p.title))
    .filter((p) => (p.audience ?? "everyone") === "everyone")
    .sort((a, b) => String(b.post_date ?? "").localeCompare(String(a.post_date ?? "")));
  const p = hits[0];
  return p ? { slug: p.slug, date: p.post_date ? String(p.post_date).slice(0, 10) : null, title: p.title } : null;
}

/** The first Google Sheets id linked from a post body. */
export function sheetIdFromPost(json) {
  const body = String(json?.body_html ?? json ?? "");
  const m = body.match(/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/);
  return m ? m[1] : null;
}

/**
 * FANTASYPROS dynasty ECR: the page embeds its whole board as `var ecrData = {...};`.
 * `rank_ecr` is FantasyPros' own consensus of its experts; it enters here as one source.
 * @param {string} html
 * @returns {{ rows: SourceRow[], asOf: string|null, experts: number|null }}
 */
export function parseFantasyPros(html) {
  const m = String(html ?? "").match(/var ecrData = (\{[\s\S]*?\});\s*\n/);
  if (!m) return { rows: [], asOf: null, experts: null };
  let d;
  try {
    d = JSON.parse(m[1]);
  } catch {
    return { rows: [], asOf: null, experts: null };
  }
  const rows = (Array.isArray(d.players) ? d.players : [])
    .map((p) => ({ rank: Number(p.rank_ecr), name: String(p.player_name ?? "").trim(), team: p.player_team_id ?? null }))
    .filter((r) => Number.isInteger(r.rank) && r.rank > 0 && r.name);
  const ts = Number(d.last_updated_ts);
  const asOf = Number.isFinite(ts) && ts > 0 ? new Date(ts * 1000).toISOString().slice(0, 10) : null;
  return { rows, asOf, experts: Number.isFinite(Number(d.total_experts)) ? Number(d.total_experts) : null };
}
