/**
 * Official-report player names ("Last, First", "Porter Jr., Kevin", "Jokić, Nikola") and
 * ESPN names ("First Last") -> Sleeper player ids. Pure: the caller passes the Sleeper
 * /players/nba object (keyed by id; full_name, first_name, last_name, team).
 *
 * Matching, in order, stopping at the first step that yields exactly one player:
 *   1. ALIASES (known spelling differences between the league and Sleeper);
 *   2. exact normalized first+last (accents, punctuation, spacing and Jr./Sr./II-V dropped),
 *      then the same with first and last swapped (the league lists some players family name
 *      first: "Yongxi, Cui" is Sleeper's "Yongxi Cui");
 *   3. same last name and one first name a prefix of the other ("Nic"/"Nicolas");
 *   4. same last name and same first initial;
 *   5. same last name alone.
 * Whenever a step yields several players, the team decides: `teamAt(id)` if the caller has
 * the team the player was on at the time (from game logs), else Sleeper's current team.
 * Ambiguity that the team cannot settle is a non-match (null), never a guess.
 */

const SUFFIX = /\b(jr|sr|ii|iii|iv|v)\b/g;

/** "Porter Jr., Kevin" | "Kevin Porter Jr." -> "kevinporter" style key parts. */
export function normalizePart(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "") // combining accents left by NFD
    .toLowerCase()
    .replace(/\p{Pd}/gu, " ") // hyphens and dashes
    .replace(/[.'`\p{Pf}\p{Pi}]/gu, "") // periods, apostrophes, curly quotes
    // letters NFD does not decompose (Serbian/Croatian Đ is "Dj" in the league's spelling)
    .replace(/đ/g, "dj")
    .replace(/ð/g, "d")
    .replace(/ł/g, "l")
    .replace(/ø/g, "o")
    .replace(/æ/g, "ae")
    .replace(/ß/g, "ss")
    .replace(SUFFIX, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Split an official "Last, First" (or a plain "First Last") into { first, last }. */
export function splitName(name) {
  const s = String(name || "").trim();
  const i = s.indexOf(",");
  if (i >= 0) return { first: normalizePart(s.slice(i + 1)), last: normalizePart(s.slice(0, i)) };
  const parts = normalizePart(s).split(" ");
  // "first last" with possibly multi-word last names: treat the first token as first name
  return { first: parts[0] || "", last: parts.slice(1).join(" ") };
}

const squash = (s) => s.replace(/ /g, "");

/**
 * League spelling -> Sleeper spelling, as normalized "first last" keys (no suffixes). Only
 * entries seen to fail steps 2-5 on 2022-2026 reports belong here.
 */
export const ALIASES = Object.freeze({
  "kenyon martin": "kj martin",
  "jeenathan williams": "nate williams",
  "carlton carrington": "bub carrington",
});

/**
 * Build a matcher over the Sleeper players object.
 * Returns match(name, team, { teamAt }) -> { id, how } | null.
 */
export function buildNameIndex(players) {
  const byKey = new Map();
  const byLast = new Map();
  const info = new Map();
  for (const [id, p] of Object.entries(players || {})) {
    if (!p) continue;
    const first = normalizePart(p.first_name || (p.full_name || "").split(" ")[0]);
    const last = normalizePart(p.last_name || (p.full_name || "").split(" ").slice(1).join(" "));
    if (!first && !last) continue;
    info.set(id, { first, last, team: p.team || null, name: p.full_name || `${p.first_name} ${p.last_name}` });
    const k = squash(`${first} ${last}`);
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(id);
    const lk = squash(last);
    if (!byLast.has(lk)) byLast.set(lk, []);
    byLast.get(lk).push(id);
  }

  function pick(ids, team, teamAt) {
    if (!ids || !ids.length) return null;
    if (ids.length === 1) return ids[0];
    if (!team) return null;
    const onTeam = (id) => (teamAt ? teamAt(id) : null) ?? info.get(id)?.team;
    const hit = ids.filter((id) => onTeam(id) === team);
    if (hit.length === 1) return hit[0];
    // the game-log team can be missing (no log cached): fall back to Sleeper's current team
    if (teamAt && hit.length === 0) {
      const cur = ids.filter((id) => info.get(id)?.team === team);
      if (cur.length === 1) return cur[0];
    }
    return null;
  }

  function match(name, team = null, { teamAt } = {}) {
    const { first, last } = splitName(name);
    if (!first && !last) return null;
    const full = `${first} ${last}`;
    const alias = ALIASES[full];
    if (alias) {
      const id = pick(byKey.get(squash(alias)), team, teamAt);
      if (id) return { id, how: "alias" };
    }
    let id = pick(byKey.get(squash(full)), team, teamAt);
    if (id) return { id, how: "exact" };
    if ((id = pick(byKey.get(squash(`${last} ${first}`)), team, teamAt))) return { id, how: "swapped" };
    const sameLast = byLast.get(squash(last)) || [];
    const f0 = squash(first);
    const prefix = sameLast.filter((x) => { const g = squash(info.get(x).first); return g && f0 && (g.startsWith(f0) || f0.startsWith(g)); });
    if ((id = pick(prefix, team, teamAt))) return { id, how: "prefix" };
    const initial = sameLast.filter((x) => info.get(x).first[0] === first[0]);
    if ((id = pick(initial, team, teamAt))) return { id, how: "initial" };
    if (team && (id = pick(sameLast, team, teamAt))) {
      const onTeam = (teamAt ? teamAt(id) : null) ?? info.get(id)?.team;
      if (onTeam === team) return { id, how: "last+team" };
    }
    return null;
  }

  return { match, info };
}
