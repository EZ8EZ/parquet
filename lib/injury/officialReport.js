/**
 * Official NBA injury report (the league's PDF, run through `pdftotext -layout`) -> rows.
 * Pure, no I/O.
 *
 * Layout facts this relies on (checked against 2022-23 through 2026-27 reports):
 *  - Columns: Game Date, Game Time, Matchup, Team, Player Name, Current Status, Reason.
 *    Column x-offsets drift from page to page, so cells are found by content, not offset.
 *  - Date, time, matchup and team are printed only on the first row they apply to; later
 *    rows (including rows at the top of the next page) inherit them.
 *  - Rows are separated by blank lines. A reason too long for its cell wraps onto lines
 *    above and below the player's line (the row is vertically centred), all in one block.
 *  - Each page repeats the "Injury Report: MM/DD/YY HH:MM PM" title, the column header and
 *    ends with "Page N of M"; those are dropped.
 *  - A team that has not filed yet is a line "<Team> ... NOT YET SUBMITTED".
 *  - One report can carry several game dates (late reports list the next day's games too).
 */

export const STATUSES = ["Out", "Doubtful", "Questionable", "Probable", "Available"];
const STATUS_SET = new Set(STATUSES);

/** Official full team names -> Sleeper team abbreviations. */
export const TEAM_ABBR = Object.freeze({
  "Atlanta Hawks": "ATL",
  "Boston Celtics": "BOS",
  "Brooklyn Nets": "BKN",
  "Charlotte Hornets": "CHA",
  "Chicago Bulls": "CHI",
  "Cleveland Cavaliers": "CLE",
  "Dallas Mavericks": "DAL",
  "Denver Nuggets": "DEN",
  "Detroit Pistons": "DET",
  "Golden State Warriors": "GSW",
  "Houston Rockets": "HOU",
  "Indiana Pacers": "IND",
  "LA Clippers": "LAC",
  "Los Angeles Clippers": "LAC",
  "Los Angeles Lakers": "LAL",
  "Memphis Grizzlies": "MEM",
  "Miami Heat": "MIA",
  "Milwaukee Bucks": "MIL",
  "Minnesota Timberwolves": "MIN",
  "New Orleans Pelicans": "NOP",
  "New York Knicks": "NYK",
  "Oklahoma City Thunder": "OKC",
  "Orlando Magic": "ORL",
  "Philadelphia 76ers": "PHI",
  "Phoenix Suns": "PHX",
  "Portland Trail Blazers": "POR",
  "Sacramento Kings": "SAC",
  "San Antonio Spurs": "SAS",
  "Toronto Raptors": "TOR",
  "Utah Jazz": "UTA",
  "Washington Wizards": "WAS",
});
const TEAM_NAMES = Object.keys(TEAM_ABBR);

const RE_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const RE_TIME = /^\d{1,2}:\d{2} \(ET\)$/;
const RE_MATCHUP = /^[A-Z]{2,3}@[A-Z]{2,3}$/;
const RE_TITLE = /Injury Report:\s*(\d{2})\/(\d{2})\/(\d{2})\s+(\d{1,2}:\d{2})\s*([AP]M)/;
const RE_PAGE = /^\s*Page \d+ of \d+\s*$/;
const RE_HEADER = /Game Date\s+Game Time\s+Matchup/;
const NYS = "NOT YET SUBMITTED";
const PAGE_TOP = "\u0000page";

/** Cells of a layout line: runs of text separated by 2+ spaces, with their start column. */
function cellsOf(line) {
  const out = [];
  for (const m of line.matchAll(/\S+(?: \S+)*/g)) out.push({ x: m.index, text: m[0] });
  return splitMerged(out);
}

// pdftotext occasionally closes a column gap to a single space; peel known leading tokens
// (date, time, matchup) and a trailing status word back into their own cells.
function splitMerged(cells) {
  const out = [];
  for (const c of cells) {
    let { x, text } = c;
    for (;;) {
      const m = text.match(/^(\d{2}\/\d{2}\/\d{4}|\d{1,2}:\d{2} \(ET\)|[A-Z]{2,3}@[A-Z]{2,3}) (.+)$/);
      if (!m) break;
      out.push({ x, text: m[1] });
      x += m[1].length + 1;
      text = m[2];
    }
    out.push({ x, text });
  }
  if (out.some((c) => STATUS_SET.has(c.text))) return out;
  for (let i = 0; i < out.length; i++) {
    const m = out[i].text.match(/^(.*,.*) (Out|Doubtful|Questionable|Probable|Available)(?: (.+))?$/);
    if (!m) continue;
    const parts = [{ x: out[i].x, text: m[1] }, { x: out[i].x + m[1].length + 1, text: m[2] }];
    if (m[3]) parts.push({ x: out[i].x + m[1].length + m[2].length + 2, text: m[3] });
    out.splice(i, 1, ...parts);
    break;
  }
  return out;
}

const isoDate = (m) => `${m[3]}-${m[1]}-${m[2]}`;

function teamOf(text) {
  const t = text.replace(/\s+/g, " ").trim();
  if (TEAM_ABBR[t]) return t;
  return TEAM_NAMES.find((n) => n.startsWith(t) && t.length >= 6) || null;
}

/**
 * Coarse injury class from an official Reason string. Order matters: the most severe /
 * most specific class that appears wins ("Left Knee; ACL Tear Surgery" -> surgery).
 */
export function categorize(reason) {
  const r = String(reason || "").toLowerCase().replace(/^injury\/illness\s*-\s*/, "");
  if (!r || r === "-") return "none";
  if (/g league|two-way/.test(r)) return "g-league";
  if (/suspension|ineligible/.test(r)) return "suspension";
  if (/not with team|personal|bereavement|family|birth of|paternity|trade pending/.test(r)) return "personal";
  if (/coach'?s decision/.test(r)) return "coach";
  if (/concussion/.test(r)) return "concussion";
  if (/surgery|surgical|procedure|repair|post-op|arthroscop|reconstruct|meniscectomy|debridement/.test(r)) return "surgery";
  if (/fracture|broken|stress reaction|stress injury|stress response|bone stress|bone edema/.test(r)) return "fracture";
  if (/tear\b|torn|rupture/.test(r)) return "tear";
  if (/sprain/.test(r)) return "sprain";
  if (/strain/.test(r)) return "strain";
  if (/illness|covid|health and safety|flu\b|virus|viral|gastro|sick|infection|respiratory|migraine|dental|tooth/.test(r)) return "illness";
  if (/recondition|recovery|rehab/.test(r)) return "reconditioning";
  if (/sore|contusion|bruise|tight|spasm|inflam|tendin|tendonitis|bursitis|impingement|irritation|pain|cramp|fasciitis|hyperextension|effusion|laceration|dislocat|subluxation|stiff|swelling|discomfort|pointer|sesamoiditis|chondromalacia|synovitis|turf toe|capsulitis|syndrome|herniat|disc\b|bulge|protrusion|fissure|sciatica|radiculopathy|neuroma|stinger|abrasion|mallet|flexor|dysfunction|hernia/.test(r)) return "soreness";
  // "Injury Management" with no named injury is load management; a named injury wins above
  if (/rest\b|load management|injury management|management|maintenance|schedule/.test(r)) return "rest";
  return "other";
}

/** Non-injury rows the outcome study leaves out (players not with the NBA team for a reason
 *  unrelated to health or availability management). */
export const EXCLUDED_CATEGORIES = new Set(["g-league", "suspension", "coach", "none"]);

/**
 * Full parse. Returns
 *   { reportedAt: "YYYY-MM-DD HH:MM AM|PM" | null,
 *     rows: [{ gameDate, gameTime, matchup, team, teamAbbr, player, status, reason, category }],
 *     notSubmitted: [{ gameDate, matchup, team, teamAbbr }],
 *     unparsed: [string] }  // non-empty lines that matched nothing (for auditing)
 */
export function parseReportText(text) {
  const lines = String(text || "").replace(/\r/g, "").split("\n");
  let reportedAt = null;
  // 1) drop page furniture; page breaks become blank lines so they end a block
  const body = [];
  for (const raw of lines) {
    const line = raw.replace(/\f/g, "");
    if (raw.includes("\f")) body.push("");
    const t = line.match(RE_TITLE);
    if (t) {
      if (!reportedAt) reportedAt = `20${t[3]}-${t[1]}-${t[2]} ${t[4].padStart(5, "0")} ${t[5]}`;
      body.push(PAGE_TOP);
      continue;
    }
    if (RE_PAGE.test(line) || RE_HEADER.test(line)) { body.push(""); continue; }
    body.push(line);
  }
  // 2) blocks of consecutive non-blank lines
  const blocks = [];
  let cur = [];
  let pageTop = false;
  const flush = () => { if (cur.length) { cur.pageTop = pageTop; blocks.push(cur); pageTop = false; } cur = []; };
  for (const line of body) {
    if (line === PAGE_TOP) { flush(); pageTop = true; } else if (line.trim() === "") flush();
    else cur.push(line);
  }
  flush();

  const ctx = { gameDate: null, gameTime: null, matchup: null, team: null };
  const rows = [];
  const notSubmitted = [];
  const unparsed = [];
  let orphan = []; // reason fragments of a row whose player line fell on the next page

  for (const block of blocks) {
    const parsed = block.map(cellsOf);
    // status lines anchor rows
    const anchors = [];
    parsed.forEach((cells, li) => {
      const si = cells.findIndex((c, i) => i > 0 && STATUS_SET.has(c.text));
      if (si > 0) anchors.push({ li, si, statusX: cells[si].x, playerX: cells[si - 1].x });
    });
    const statusX = anchors.length ? anchors[0].statusX : null;
    const playerX = anchors.length ? anchors[0].playerX : null;

    // context cells (date/time/matchup/team) on any line of the block apply from this block on
    const teamParts = [];
    const fragments = []; // { li, text }
    for (let li = 0; li < parsed.length; li++) {
      const cells = parsed[li];
      const anchor = anchors.find((a) => a.li === li);
      const nys = cells.findIndex((c) => c.text === NYS);
      cells.forEach((c, ci) => {
        let m;
        if ((m = c.text.match(RE_DATE))) { if (ctx.gameDate !== isoDate(m)) { ctx.gameDate = isoDate(m); ctx.gameTime = null; ctx.matchup = null; } return; }
        if (RE_TIME.test(c.text)) { ctx.gameTime = c.text.replace(" (ET)", ""); return; }
        if (RE_MATCHUP.test(c.text)) { ctx.matchup = c.text; return; }
        if (ci === nys) return;
        if (anchor && ci >= anchor.si - 1) return; // player, status, reason: handled below
        if (nys >= 0 && ci < nys) { teamParts.push(c.text); return; }
        if (statusX != null && c.x >= statusX) { fragments.push({ li, text: c.text }); return; }
        if (playerX != null && c.x >= playerX - 1) { fragments.push({ li, text: c.text, name: true }); return; }
        if (anchors.length || teamOf(c.text)) { teamParts.push(c.text); return; }
        // a block with no status line: a reason fragment split from its row by a page break
        if (statusX == null) { fragments.push({ li, text: c.text }); return; }
        unparsed.push(block[li].trim());
      });
      if (nys >= 0) {
        const team = teamOf(teamParts.join(" ")) || (teamParts.length ? null : ctx.team);
        if (team) ctx.team = team;
        notSubmitted.push({ gameDate: ctx.gameDate, matchup: ctx.matchup, team: ctx.team, teamAbbr: TEAM_ABBR[ctx.team] || null });
        teamParts.length = 0;
      }
    }
    if (teamParts.length) {
      const team = teamOf(teamParts.join(" "));
      if (team) ctx.team = team;
      else unparsed.push(`team? ${teamParts.join(" ")}`);
    }

    if (!anchors.length) {
      const fr = fragments.filter((f) => !f.name).map((f) => f.text);
      // first block on a page: the tail of the previous page's last row; otherwise the head
      // of a row whose player line is on the next page
      if (fr.length && block.pageTop && rows.length) {
        const p = rows[rows.length - 1];
        p.reason = `${p.reason} ${fr.join(" ")}`.trim();
        p.category = categorize(p.reason);
      } else if (fr.length) orphan.push(...fr);
      continue;
    }

    // build rows; assign wrapped fragments to the nearest anchor that lacks an inline part
    const made = anchors.map((a) => {
      const cells = parsed[a.li];
      return { a, player: cells[a.si - 1].text, status: cells[a.si].text, inline: cells.slice(a.si + 1).map((c) => c.text).join(" "), above: [], below: [] };
    });
    for (const f of fragments) {
      let k = made.findIndex((r) => r.a.li > f.li);
      let target;
      if (k === 0) target = { r: made[0], where: "above" };
      else if (k === -1) target = { r: made[made.length - 1], where: "below" };
      else {
        const prev = made[k - 1], next = made[k];
        target = !next.inline && prev.inline ? { r: next, where: "above" } : { r: prev, where: "below" };
      }
      if (f.name) target.r.player = target.where === "above" ? `${f.text} ${target.r.player}` : `${target.r.player} ${f.text}`;
      else target.r[target.where].push(f.text);
    }
    if (orphan.length) { made[0].above.unshift(...orphan); orphan = []; }
    for (const r of made) {
      const reason = [...r.above, r.inline, ...r.below].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
      rows.push({
        gameDate: ctx.gameDate,
        gameTime: ctx.gameTime,
        matchup: ctx.matchup,
        team: ctx.team,
        teamAbbr: TEAM_ABBR[ctx.team] || null,
        player: r.player.replace(/\s+/g, " ").trim(),
        status: r.status,
        reason,
        category: categorize(reason),
      });
    }
  }
  return { reportedAt, rows, notSubmitted, unparsed };
}

/** Rows only: [{ gameDate, team, player: "Last, First", status, reason, category, ... }]. */
export function parseReport(text) {
  return parseReportText(text).rows;
}
