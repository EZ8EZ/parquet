/**
 * THE SEASON STORY (D203). A short narrative of one season for someone who never watched
 * it: how it opened (the draft), who owned the regular season, the trade that defined it,
 * the best night, who won it all, and who finished last. Five to eight sentences.
 *
 * Every sentence comes from a fact the league recorded; nothing is graded or guessed. Two
 * halves: `seasonFacts` gathers the facts (impure inputs handed in), `tellSeason` turns
 * them into prose (pure, tested). `loadSeasonStories` wires both to the corpus.
 */
import { getPrincipals } from "./principals.js";
import { loadSeasonRosters } from "./metrics/skill.js";
import { rankSeasonRosters } from "./roster.js";
import { seasonResult } from "./playoffs.js";
import { buildDraftIndex, getDraftBoard } from "./lineage/index.js";
import { loadMaxPf } from "./maxpf/load.js";
import { ordinal } from "./derive/describe.js";
import { AUTHORED_PRELUDES, AUTHORED_STORIES } from "./seasonStory.authored.js";
import { AUTHORED_SCENES } from "./seasonScene.authored.js";
import { LOTTERY_ODDS } from "./draft/lotteryOdds.data.js";

/** "2024" -> "2024-25", the NBA season it names. */
export function seasonLabel(season) {
  const y = Number(season);
  return Number.isFinite(y) ? `${y}-${String((y + 1) % 100).padStart(2, "0")}` : String(season);
}

const one = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const rec = (r) => `${r.wins}-${r.losses}${r.ties ? `-${r.ties}` : ""}`;
const list = (xs) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const NUMBER_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const count = (n) => NUMBER_WORDS[n] ?? String(n);

/** The playoff round a final place means, in an eight-team bracket. */
function exitPhrase(place) {
  if (place == null) return null;
  if (place === 2) return "lost in the final";
  if (place <= 4) return "went out in the semifinals";
  return "went out in the first round";
}

/**
 * How much a trade moved, for picking the season's headline deal: a player counts 2, a
 * first 1.5, any other pick 0.5, a third team 3. Players weigh most because a story names
 * people; a pile of seconds is not the deal anyone remembers.
 */
export function tradeWeight(t) {
  const parties = new Set([...Object.values(t.adds ?? {}), ...Object.values(t.drops ?? {})]);
  const picks = (t.draftPicks ?? []).reduce((s, p) => s + (p.ownerId === p.previousOwnerId ? 0 : p.round === 1 ? 1.5 : 0.5), 0);
  return 2 * Object.keys(t.adds ?? {}).length + picks + (parties.size > 2 ? 3 : 0);
}

/** What each side of a trade received: players first, then picks by season and round. */
function tradeSides(t, name, playerName) {
  const got = new Map();
  const side = (rid) => got.get(rid) ?? got.set(rid, { players: [], picks: [] }).get(rid);
  for (const [pid, to] of Object.entries(t.adds ?? {})) side(to).players.push(playerName(pid) ?? "a player");
  for (const p of t.draftPicks ?? []) if (p.ownerId !== p.previousOwnerId) side(p.ownerId).picks.push(p);
  return [...got.entries()].map(([rid, g]) => ({
    rosterId: rid,
    name: name(rid),
    assets: [...g.players, ...g.picks.sort((a, b) => Number(a.season) - Number(b.season) || a.round - b.round).map((p) => `a ${p.season} ${ordinal(p.round)}`)],
  }));
}

/**
 * The facts one season's story needs. Inputs are handed in so this stays testable:
 * `rosters` (that season's roster rows), `bracket`, `draftBoard`, `maxpf` (that season's
 * true max PF record), `trades` (that season's), `nameAt(season, rosterId)`, `ownerAt`,
 * `playerName(pid)`, and `status` of the league.
 */
export function seasonFacts({ season, status, settings = {}, rosters, bracket = [], draftBoard, maxpf, trades = [], prevSeason, prevResult = null, nameAt, ownerAt, playerName }) {
  const name = (rid) => nameAt(season, rid);
  const ranked = [...rankSeasonRosters(rosters, season, status !== "complete").entries()].sort((a, b) => a[1].rank - b[1].rank).map(([rosterId, r]) => ({ rosterId, ...r, name: name(rosterId) }));
  if (!ranked.length) return null;
  const finished = status === "complete";
  const result = seasonResult(season, bracket);
  const inPlayoffs = new Set(bracket.flatMap((g) => [g.team1, g.team2]).filter((x) => x != null));
  const top = ranked[0];
  const tiedTop = ranked.filter((r) => r.wins === top.wins && r.losses === top.losses);
  const pointsLeader = [...ranked].sort((a, b) => b.fpts - a.fpts)[0];

  // The best single week of the regular season, from the banked scores the max PF record keeps.
  let bestWeek = null;
  const regular = maxpf?.regularWeeks ?? Infinity;
  for (const [w, rows] of Object.entries(maxpf?.weeks ?? {})) {
    if (Number(w) > regular) continue;
    for (const [rid, , , actual] of rows) {
      if (Number.isFinite(actual) && (!bestWeek || actual > bestWeek.points)) bestWeek = { week: Number(w), rosterId: rid, name: name(rid), points: actual };
    }
  }

  // The final's score: one week per round (playoff_round_type 0) puts it in the bracket's last week.
  let finalScore = null;
  const rounds = Math.max(0, ...bracket.map((g) => g.round ?? 0));
  if (finished && result.championRosterId != null && settings.playoff_round_type === 0 && settings.playoff_week_start && rounds) {
    const rows = maxpf?.weeks?.[String(settings.playoff_week_start + rounds - 1)] ?? [];
    const pts = (rid) => rows.find((r) => r[0] === rid)?.[3];
    const a = pts(result.championRosterId);
    const b = pts(result.runnerUpRosterId);
    if (Number.isFinite(a) && Number.isFinite(b) && a > b) finalScore = { winner: a, loser: b };
  }

  const firstPick = draftBoard?.picks?.[0] ?? null;
  const draft = firstPick?.playerName
    ? { startup: draftBoard.type === "snake" && !prevSeason, team: firstPick.usedByName, player: firstPick.playerName, tradedFor: firstPick.wasTraded ? firstPick.originalRosterName : null }
    : null;

  // The deal that moved the most, named by what each side received; and any deal with more
  // than two teams, which is rare enough to be part of the story on its own.
  const toTrade = (t) => {
    const sides = tradeSides(t, name, playerName);
    return { sides, multiTeam: sides.length > 2, byHand: !!t.recorded };
  };
  const byWeight = [...trades].sort((a, b) => tradeWeight(b) - tradeWeight(a) || a.created - b.created);
  const trade = byWeight[0] ? toTrade(byWeight[0]) : null;
  const multiTeam = byWeight.slice(1).filter((t) => tradeSides(t, name, playerName).length > 2).map(toTrade);

  const handovers = [];
  if (prevSeason) {
    for (const r of ranked) {
      const now = ownerAt(season, r.rosterId);
      const before = ownerAt(prevSeason, r.rosterId);
      if (now && before && now !== before) handovers.push({ newName: r.name, oldName: nameAt(prevSeason, r.rosterId) });
    }
  }

  // Last season's two finalists, as they stand now: only told of a season still being played.
  const standing = (rid) => {
    const r = rid != null ? ranked.find((x) => x.rosterId === rid) : null;
    return r ? { rosterId: rid, name: r.name, wins: r.wins, losses: r.losses, ties: r.ties, rank: r.rank } : null;
  };
  const defending = !finished && prevResult ? { champion: standing(prevResult.championRosterId), runnerUp: standing(prevResult.runnerUpRosterId) } : null;

  return {
    season,
    label: seasonLabel(season),
    finished,
    weeksPlayed: finished ? null : Number(settings.last_scored_leg) || 0,
    defending,
    teams: ranked.length,
    top,
    tiedTop,
    pointsLeader,
    pointsLeaderMissed: finished && inPlayoffs.size > 0 && !inPlayoffs.has(pointsLeader.rosterId),
    topExit: finished ? exitPhrase(result.placeByRoster.get(top.rosterId)) : null,
    last: ranked.at(-1),
    ranked,
    champion: result.championRosterId != null ? { rosterId: result.championRosterId, name: name(result.championRosterId), rank: ranked.find((r) => r.rosterId === result.championRosterId)?.rank ?? null } : null,
    runnerUpRosterId: result.runnerUpRosterId ?? null,
    runnerUp: result.runnerUpRosterId != null ? name(result.runnerUpRosterId) : null,
    finalScore,
    bestWeek,
    draft,
    firstPick: firstPick?.playerName ? { player: firstPick.playerName, usedByRoster: firstPick.usedByRoster, originalRoster: firstPick.originalRoster } : null,
    trade,
    multiTeam,
    tradeCount: trades.length,
    handovers,
  };
}

/** Up to three pieces by name, then a count of the rest. */
function pieces(assets) {
  if (assets.length <= 3) return list(assets);
  const rest = assets.length - 2;
  return `${assets.slice(0, 2).join(", ")} and ${count(rest)} more pieces`;
}

/** One trade as a clause: "X sending A to Y for B", or a multi-team deal's legs. */
function dealPhrase(t) {
  if (t.multiTeam) {
    return `a ${count(t.sides.length)}-team deal${t.byHand ? ", made by hand because Sleeper couldn't run trades between three teams yet," : ""} that sent ${t.sides.map((s, i) => `${i === t.sides.length - 1 ? "and " : ""}${pieces(s.assets)} to ${s.name}`).join("; ")}`;
  }
  const [a, b] = t.sides;
  if (!b) return `${pieces(a.assets)} going to ${a.name}`;
  return `${b.name} sending ${pieces(a.assets)} to ${a.name} for ${pieces(b.assets)}`;
}

/** The arrivals and the draft that open a season. */
function tellOpening(f) {
  const opening = [];
  if (f.handovers.length) {
    opening.push(
      f.handovers.length === 1
        ? `${f.handovers[0].newName} arrived, taking over the team ${f.handovers[0].oldName} had run.`
        : `New managers took over ${count(f.handovers.length)} teams: ${list(f.handovers.map((x) => `${x.newName} (from ${x.oldName})`))}.`,
    );
  }
  if (f.draft) {
    if (f.draft.startup) opening.push(`The league began with a startup draft, and ${f.draft.team} opened it by taking ${f.draft.player}.`);
    else opening.push(`The rookie draft opened with ${f.draft.team} taking ${f.draft.player} first overall${f.draft.tradedFor ? `, with a pick that had been ${f.draft.tradedFor}'s` : ""}.`);
  }
  return opening;
}

/**
 * A season still being played, in the present tense: the lead, the scoring, the best week,
 * last season's finalists and the bottom. Rebuilt from the standings on every load. Pure.
 */
function soFar(f, { trades = true } = {}) {
  const out = [];
  const lead = f.weeksPlayed ? `${count(f.weeksPlayed).replace(/^./, (c) => c.toUpperCase())} week${f.weeksPlayed === 1 ? "" : "s"} in, ` : "So far, ";
  const pl = f.pointsLeader;
  const topScores = pl.rosterId === f.top.rosterId;
  if (f.tiedTop.length > 3) out.push(`${lead}${count(f.tiedTop.length)} teams share the best record at ${rec(f.top)}, ${f.top.name} ahead on points.`);
  else if (f.tiedTop.length > 1) out.push(`${lead}${list(f.tiedTop.map((r) => r.name))} share the best record at ${rec(f.top)}, ${f.top.name} ahead on points.`);
  else out.push(`${lead}the lead belongs to ${f.top.name} at ${rec(f.top)}${topScores ? `, with the most points too (${one(pl.fpts)})` : ""}.`);
  const bw = f.bestWeek;
  // team names are singular and plural alike ("The Terror Twins"), so the sentences never conjugate one
  if (!topScores && bw?.rosterId === pl.rosterId) out.push(`The most points so far belong to ${pl.name} (${one(pl.fpts)}), and so does the best week, ${one(bw.points)} in week ${bw.week}.`);
  else {
    if (!topScores) out.push(`The most points so far belong to ${pl.name} (${one(pl.fpts)}), ${ordinal(pl.rank)} in the standings.`);
    if (bw) out.push(`The best week so far belongs to ${bw.name}: ${one(bw.points)} in week ${bw.week}.`);
  }
  const { champion: c, runnerUp: ru } = f.defending ?? {};
  if (c && ru && rec(c) === rec(ru)) out.push(`Last season's finalists are both ${rec(c)}: ${c.name}, the champion, and ${ru.name}.`);
  else {
    if (c) out.push(`Last season's champion, ${c.name}, is ${rec(c)}, ${ordinal(c.rank)}.`);
    if (ru) out.push(`Last season's runner-up, ${ru.name}, is ${rec(ru)}, ${ordinal(ru.rank)}.`);
  }
  const bottom = f.ranked.filter((r) => r.wins === f.last.wins && r.losses === f.last.losses && r.ties === f.last.ties);
  if (f.weeksPlayed && bottom.length === 1 && f.last.rosterId !== f.top.rosterId) out.push(`Last place belongs to ${f.last.name} at ${rec(f.last)}.`);
  else if (f.weeksPlayed && bottom.length === 2) out.push(`${list(bottom.map((r) => r.name))} share last place at ${rec(f.last)}.`);
  if (trades && f.trade) out.push(`${f.tradeCount === 1 ? "The only trade so far" : `Of ${f.tradeCount} trades so far, the biggest`} was ${dealPhrase(f.trade)}.`);
  return out;
}

/**
 * The story, as paragraphs of plain sentences. Pure. A season still being played is told in
 * the present tense (`soFar`); `opening: false` leaves out the arrivals and the draft, for a
 * season whose written opening already tells them (AUTHORED_PRELUDES), and the trades with them.
 */
export function tellSeason(f, { opening: withOpening = true } = {}) {
  if (!f) return null;
  if (!f.finished) {
    const head = withOpening ? tellOpening(f) : [];
    return [head, soFar(f, { trades: withOpening })].filter((p) => p.length).map((p) => p.join(" "));
  }
  const opening = withOpening ? tellOpening(f) : [];

  const middle = [];
  if (f.tiedTop.length > 1) {
    middle.push(`${list(f.tiedTop.map((r) => r.name))} shared the best record at ${rec(f.top)}, ${f.top.name} ahead on points.`);
  } else {
    middle.push(`${f.top.name} owned the regular season at ${rec(f.top)}${f.pointsLeader.rosterId === f.top.rosterId ? `, with the most points in the league too (${one(f.top.fpts)})` : ""}.`);
  }
  if (f.pointsLeader.rosterId !== f.top.rosterId) {
    middle.push(
      f.pointsLeaderMissed
        ? `${f.pointsLeader.name} scored the most points (${one(f.pointsLeader.fpts)}) and still missed the playoffs.`
        : `${f.pointsLeader.name} scored the most points (${one(f.pointsLeader.fpts)}), ${ordinal(f.pointsLeader.rank)} in the standings.`,
    );
  }
  if (f.bestWeek) middle.push(`The best week belonged to ${f.bestWeek.name}: ${one(f.bestWeek.points)} in week ${f.bestWeek.week}.`);
  if (f.trade) {
    middle.push(`${f.tradeCount === 1 ? "The season's only trade" : `Of ${f.tradeCount} trades, the biggest`} was ${dealPhrase(f.trade)}.`);
    for (const m of f.multiTeam) middle.push(`There was also ${dealPhrase(m)}.`);
  } else {
    middle.push("Nobody made a trade.");
  }

  const ending = [];
  if (f.champion) {
    const final = f.runnerUp ? `, beating ${f.runnerUp} in the final${f.finalScore ? ` ${one(f.finalScore.winner)} to ${one(f.finalScore.loser)}` : ""}` : "";
    if (f.champion.rank === 1) ending.push(`${f.champion.name} turned the best regular season into the title${final}.`);
    else {
      ending.push(`${f.champion.name} won the title${f.champion.rank ? ` from ${ordinal(f.champion.rank)} place` : ""}${final}.`);
      if (f.topExit && f.top.name !== f.runnerUp) ending.push(`${f.top.name}, the regular season's best, ${f.topExit}.`);
    }
  }
  ending.push(`${f.last.name} finished last at ${rec(f.last)}.`);

  return [opening, middle, ending].filter((p) => p.length).map((p) => p.join(" "));
}

/**
 * The narrated chapter for a finished season (D207), or null. Used only while the record
 * still agrees with the story: the same league, champion and runner-up as when it was written.
 */
export function narrated(facts, leagueId, stories = AUTHORED_STORIES) {
  const a = facts?.finished ? stories[facts.season] : null;
  if (!a || a.leagueId !== leagueId || facts.champion?.rosterId !== a.champion || facts.runnerUpRosterId !== a.runnerUp) return null;
  return { title: a.title, narrated: true, paragraphs: a.paragraphs };
}

/**
 * The written opening of a season still being played (D214), or null: the same league and
 * the same first pick as when it was written.
 */
export function prelude(facts, leagueId, preludes = AUTHORED_PRELUDES) {
  const a = facts ? preludes[facts.season] : null;
  if (!a || a.leagueId !== leagueId || facts.firstPick?.player !== a.firstPick) return null;
  return { title: a.title, paragraphs: a.paragraphs };
}

/**
 * The drawn scene beside a narrated chapter (D211): the final, and the one move the chapter turns on.
 * Only for a narrated chapter, so it is gated the same way. Pure but for the handed-in lookups:
 * team(rid, season?) -> { rosterId, name, avatarId?, teamLogoUrl? } as of that season (default this
 * one); trades: transactions; playerName(pid).
 */
export function seasonScene(facts, recipe, { team, trades = [], playerName = () => null }, odds = LOTTERY_ODDS) {
  if (!facts?.finished) return null;
  const final =
    facts.champion && facts.runnerUpRosterId != null && facts.finalScore
      ? { winner: team(facts.champion.rosterId), loser: team(facts.runnerUpRosterId), score: facts.finalScore }
      : null;
  let move = null;
  const m = recipe?.move;
  if (m?.kind === "trade") {
    const t = trades.find((x) => x.transactionId === m.transactionId);
    if (t) move = { kind: "trade", caption: m.caption, sides: tradeSides(t, (rid) => team(rid).name, playerName).map((sd) => ({ ...team(sd.rosterId), assets: sd.assets })) };
  } else if (m?.kind === "first-pick" && facts.firstPick) {
    const fp = facts.firstPick;
    const prev = odds?.seasons?.[String(Number(facts.season) - 1)];
    const row = prev?.weeks?.[prev.regularWeeks]?.find((x) => x[0] === fp.originalRoster);
    move = {
      kind: "first-pick",
      caption: m.caption,
      note: m.note ?? null,
      player: fp.player,
      team: team(fp.usedByRoster),
      // the pick's first owner as it was when its record set the odds: the season before
      from: fp.originalRoster !== fp.usedByRoster ? team(fp.originalRoster, String(Number(facts.season) - 1)) : null,
      chance: row && row[2] > 0 ? row[2] : null,
    };
  }
  return final || move ? { final, move } : null;
}

/**
 * Every season's story, newest first: the finished seasons and the current one so far.
 * -> [{ season, label, finished, title, narrated, paragraphs, scene? }]
 */
export function loadSeasonStories(h) {
  // Same for every reader (no lens in it), so one build per corpus snapshot: keyed on the corpus's
  // own chain array, which lives exactly as long as the cached corpus does. The page, its share
  // metadata and its share card all ask; only the first builds. A failed build is not kept.
  const key = h.chain;
  if (!storyMemo.has(key)) storyMemo.set(key, buildSeasonStories(h).catch((e) => (storyMemo.delete(key), Promise.reject(e))));
  return storyMemo.get(key);
}
const storyMemo = new WeakMap();

async function buildSeasonStories(h) {
  const [principals, bySeason, maxpf, index] = await Promise.all([getPrincipals(h), loadSeasonRosters(h), loadMaxPf(), buildDraftIndex(h)]);
  const nameAt = (season, rid) => {
    const ownerId = principals.ownerAt(season, rid);
    const pr = ownerId ? principals.byOwnerId.get(ownerId) : undefined;
    // That season's own team name first (D207), today's name only as a fallback.
    return principals.nameAt?.(season, rid) ?? (pr ? pr.teamName || pr.displayName : `Roster ${rid}`);
  };
  const playerName = (pid) => h.players.get(pid)?.fullName ?? null;
  const out = [];
  for (let i = 0; i < h.chain.length; i++) {
    const league = h.chain[i];
    const season = league.season;
    const rosters = bySeason.get(season);
    if (!rosters?.length) continue;
    const draftBoard = await getDraftBoard(h, season, { principals, index });
    const facts = seasonFacts({
      season,
      status: league.status,
      settings: league.settings ?? {},
      rosters,
      bracket: h.brackets.get(season) ?? [],
      draftBoard,
      // only the record kept for this very league; another league's weeks would name the wrong teams
      maxpf: maxpf?.seasons?.[season]?.leagueId === league.leagueId ? maxpf.seasons[season] : null,
      trades: h.transactions.filter((t) => t.type === "trade" && String(t.season) === season),
      prevSeason: i > 0 ? h.chain[i - 1].season : null,
      prevResult: i > 0 ? seasonResult(h.chain[i - 1].season, h.brackets.get(h.chain[i - 1].season) ?? []) : null,
      nameAt,
      ownerAt: (s, rid) => principals.ownerAt(s, rid),
      playerName,
    });
    const told = narrated(facts, league.leagueId);
    if (told) {
      const team = (rid, at = season) => ({ rosterId: rid, name: nameAt(at, rid), ...(principals.avatarAt?.(at, rid) ?? {}) });
      const scene = seasonScene(facts, AUTHORED_SCENES[season], { team, trades: h.transactions, playerName });
      out.push({ season, label: facts.label, finished: true, ...told, scene });
      continue;
    }
    const open = prelude(facts, league.leagueId);
    const paragraphs = open ? [...open.paragraphs, ...tellSeason(facts, { opening: false })] : tellSeason(facts);
    // liveFrom: where the written opening ends and the standings' own paragraphs begin (D214)
    if (paragraphs?.length) out.push({ season, label: facts.label, finished: facts.finished, title: open?.title ?? null, narrated: !!open, paragraphs, liveFrom: open && !facts.finished ? open.paragraphs.length : null });
  }
  return out.reverse();
}
