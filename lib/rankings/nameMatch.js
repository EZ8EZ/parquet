/**
 * NAMES TO SLEEPER IDS (D241). Public rankings publish names, not ids, and each site
 * spells them its own way: "Alperen Sengün" and "Alperen Sengun", "Jaren Jackson Jr."
 * and "Jaren Jackson", "Kel'el Ware" and "Kelel Ware", "SA" and "SAS". This module turns
 * a published name (plus whatever team and birth date the source prints) into one
 * Sleeper player id, or into nothing.
 *
 * Nothing is guessed (D19): a name that fits two players and cannot be told apart by
 * birth date or team is left UNMATCHED and counted, never assigned to the likelier one.
 * Pure: no network, no Next imports.
 */

/** Generational suffixes, dropped anywhere after the first token. */
const SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv", "v"]);

/** Letters NFD does not decompose. */
const FOLD = { đ: "d", ð: "d", ø: "o", ł: "l", ß: "ss", æ: "ae", œ: "oe", ı: "i", þ: "th" };

/**
 * A published name as a comparison key: accents off, lower case, apostrophes and periods
 * dropped ("De'Aaron" -> "deaaron", "P.J." -> "pj"), hyphens to spaces, suffixes dropped.
 * @param {string|null|undefined} s
 * @returns {string}
 */
export function normalizeName(s) {
  const tokens = String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[đðøłßæœıþ]/g, (c) => FOLD[c] ?? c)
    .replace(/[.'’‘`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  return tokens.filter((t, i) => i === 0 || !SUFFIXES.has(t)).join(" ");
}

/** The key with spaces removed, so "Olivier Maxence" and "Oliviermaxence" meet. */
const compact = (key) => key.replace(/ /g, "");

/**
 * Sources print team codes their own way; Sleeper's are the target.
 * Only codes seen in a source and known to differ are listed.
 */
const TEAM_ALIASES = {
  SA: "SAS",
  GS: "GSW",
  NY: "NYK",
  NO: "NOP",
  NOR: "NOP",
  PHO: "PHX",
  BRK: "BKN",
  BRO: "BKN",
  CHO: "CHA",
  UTAH: "UTA",
  WSH: "WAS",
  OKL: "OKC",
};
/** @param {string|null|undefined} t */
export function normalizeTeamCode(t) {
  const s = t ? String(t).trim().toUpperCase() : "";
  return TEAM_ALIASES[s] ?? s;
}

/**
 * Known spellings that differ by more than accents and punctuation: a source's
 * normalized name -> Sleeper's normalized name. Each entry is a case met in a live
 * source, never a guess at one.
 */
export const NAME_ALIASES = {
  // Hashtag Basketball and Dizzle Dynasty, 2026-12 (Sleeper: "Bub Carrington")
  "carlton carrington": "bub carrington",
  // Dizzle Dynasty, 2026-12 (Sleeper: "Svi Mykhailiuk")
  "svi mykhailuk": "svi mykhailiuk",
};

/** "m/d/yyyy" or "yyyy-mm-dd" -> "yyyy-mm-dd", else null. */
export function isoDate(s) {
  if (!s) return null;
  const str = String(s).trim();
  let m = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  return null;
}

/**
 * @typedef {{ playerId: string, fullName: string, team?: string|null, birthDate?: string|null }} IndexPlayer
 * @typedef {{ byKey: Map<string, IndexPlayer[]>, byCompact: Map<string, IndexPlayer[]>, byLast: Map<string, IndexPlayer[]> }} NameIndex
 */

function push(map, k, v) {
  if (!k) return;
  const list = map.get(k);
  if (list) list.push(v);
  else map.set(k, [v]);
}

/**
 * @param {Iterable<IndexPlayer>|Map<string, IndexPlayer>} players
 * @returns {NameIndex}
 */
export function buildNameIndex(players) {
  const list = players instanceof Map ? [...players.values()] : [...players];
  const idx = { byKey: new Map(), byCompact: new Map(), byLast: new Map() };
  for (const p of list) {
    const key = normalizeName(p.fullName);
    if (!key) continue;
    push(idx.byKey, key, p);
    push(idx.byCompact, compact(key), p);
    const toks = key.split(" ");
    if (toks.length > 1) push(idx.byLast, toks.slice(1).join(" "), p);
  }
  return idx;
}

/**
 * Narrow several candidates by what the source printed: birth date first (exact and
 * rarely shared), then team. Returns the one survivor, or null.
 */
function narrow(cands, team, dob) {
  const uniq = [...new Map(cands.map((c) => [c.playerId, c])).values()];
  if (uniq.length === 1) return uniq[0];
  if (dob) {
    const byDob = uniq.filter((c) => isoDate(c.birthDate) === dob);
    if (byDob.length === 1) return byDob[0];
    if (byDob.length > 1) return narrowTeam(byDob, team);
  }
  return narrowTeam(uniq, team);
}
function narrowTeam(cands, team) {
  if (!team) return null;
  const t = normalizeTeamCode(team);
  const hit = cands.filter((c) => normalizeTeamCode(c.team) === t);
  return hit.length === 1 ? hit[0] : null;
}

/**
 * @param {NameIndex} idx
 * @param {{ name: string, team?: string|null, dob?: string|null }} row
 * @returns {{ playerId: string, how: "exact"|"alias"|"loose" } | { playerId: null, how: "ambiguous"|"none" }}
 */
export function matchName(idx, { name, team = null, dob = null }) {
  const key = normalizeName(name);
  const birth = isoDate(dob);
  if (!key) return { playerId: null, how: "none" };
  const tryKey = (k) => [
    ...(idx.byKey.get(k) ?? []),
    ...(idx.byCompact.get(compact(k)) ?? []),
  ];
  let ambiguous = false;
  for (const [k, how] of [
    [key, "exact"],
    [NAME_ALIASES[key], "alias"],
  ]) {
    if (!k) continue;
    const cands = tryKey(k);
    if (!cands.length) continue;
    const one = narrow(cands, team, birth);
    if (one) return { playerId: one.playerId, how };
    ambiguous = true;
  }
  if (ambiguous) return { playerId: null, how: "ambiguous" };
  // Loose: same surname, same team, same first initial, and exactly one such player.
  // Catches "Nick" vs "Nicolas" style first names without a table entry; refuses the
  // moment a second player fits.
  const toks = key.split(" ");
  if (toks.length > 1 && team) {
    const last = toks.slice(1).join(" ");
    const t = normalizeTeamCode(team);
    const fits = (idx.byLast.get(last) ?? []).filter(
      (c) =>
        normalizeTeamCode(c.team) === t &&
        normalizeName(c.fullName)[0] === key[0] &&
        (!birth || !c.birthDate || isoDate(c.birthDate) === birth),
    );
    if (fits.length === 1) return { playerId: fits[0].playerId, how: "loose" };
  }
  return { playerId: null, how: "none" };
}
