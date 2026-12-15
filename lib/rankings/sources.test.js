import { describe, expect, it } from "vitest";
import {
  decodeEntities,
  latestDizzleRankingsPost,
  parseCsv,
  parseDayMonthYear,
  parseDizzleCsv,
  parseFantasyPros,
  parseHashtag,
  sheetIdFromPost,
} from "./sources.js";

// Hand-written fixtures in each page's SHAPE: invented players, not copied pages.
const card = (rank, name, badges) => `
  <div class="card dyn-card">
    <div class="dyn-head" onclick="dynTog(this)">
      <div class="dyn-rank">${rank}<span class="dyn-trend"><i class="fa fa-arrows-h"></i> </span></div>
      <div>
        <div class="dyn-name">${name} <span class="small"></span></div>
        <div class="dyn-meta">
          ${badges.map((b) => `<span class="badge badge-light-secondary">${b}</span>`).join("\n")}
        </div>
      </div>
    </div>
  </div>`;
const HB = `<html><body>
  <span class="text-muted"><strong>Updated:</strong> 03 November 2026 by Someone</span>
  <div class="dyn-list">
    ${card(1, "Alpha Bravo", ["C", "SA", "22.9yo"])}
    ${card(2, "2027 Draft (Pick 1)", ["DRA", "19yo"])}
    ${card(3, "Kel&#39;el Delta", ["PF", "C", "OKC", "24.5yo"])}
    ${card(4, "Echo Foxtrot Jr.", ["PG", "PHO", "30.1yo"])}
  </div></body></html>`;

describe("parseHashtag", () => {
  it("reads rank, name and team, and drops draft-pick rows", () => {
    const out = parseHashtag(HB);
    expect(out.rows).toEqual([
      { rank: 1, name: "Alpha Bravo", team: "SA" },
      { rank: 3, name: "Kel'el Delta", team: "OKC" },
      { rank: 4, name: "Echo Foxtrot Jr.", team: "PHO" },
    ]);
    expect(out.skipped).toBe(1);
    expect(out.asOf).toBe("2026-11-03");
  });
  it("takes the team, not a second position, on a two-position card", () => {
    expect(parseHashtag(HB).rows[1].team).toBe("OKC");
  });
  it("returns no rows, not a throw, on a page it does not recognise", () => {
    expect(parseHashtag("<html>redesigned</html>")).toEqual({ rows: [], asOf: null, skipped: 0 });
    expect(parseHashtag(undefined).rows).toEqual([]);
  });
});

describe("parseCsv", () => {
  it("handles quotes, doubled quotes and CRLF", () => {
    expect(parseCsv('a,"b,c","d ""e"""\r\n1,2,3')).toEqual([
      ["a", "b,c", 'd "e"'],
      ["1", "2", "3"],
    ]);
  });
});

describe("parseDizzleCsv", () => {
  const CSV = [
    ",,,,,,,",
    "#,Player,Position,Team,DOB,Age,Prev. Rank, +/- Change",
    "1,Alpha Bravo,PF/C,SAS,1/4/2004,22.9,1,0",
    ",TIER BREAK,,,,,,",
    '2,"Golf, Hotel",SF/PF,DAL,12/21/2006,20.0,5,3',
    "x,Not A Row,,,,,,",
    "3,India Juliet,PG,,,,,",
  ].join("\n");
  it("reads rows by header name and skips tier breaks", () => {
    expect(parseDizzleCsv(CSV).rows).toEqual([
      { rank: 1, name: "Alpha Bravo", team: "SAS", dob: "1/4/2004" },
      { rank: 2, name: "Golf, Hotel", team: "DAL", dob: "12/21/2006" },
      { rank: 3, name: "India Juliet", team: null, dob: null },
    ]);
  });
  it("finds nothing without the header row", () => {
    expect(parseDizzleCsv("1,Alpha Bravo,PF\n").rows).toEqual([]);
  });
});

describe("Dizzle Dynasty discovery", () => {
  const archive = {
    posts: [
      { slug: "mock", title: "Dizzle Dynasty's 2027 NBA Mock Draft 1.0", post_date: "2026-12-06T00:00:00Z", audience: "everyone" },
      { slug: "paid", title: "Dynasty Rankings Update (December 2026)", post_date: "2026-12-10T00:00:00Z", audience: "only_paid" },
      { slug: "old", title: "Dynasty Rankings Update (October 2026)", post_date: "2026-10-01T00:00:00Z", audience: "everyone" },
      { slug: "nov", title: "9Cat/Points Dynasty Rankings Update (November 2026)", post_date: "2026-12-01T12:00:00Z", audience: "everyone" },
      { slug: "rook", title: "2026 Dizzle Dynasty Rookie Ranks", post_date: "2026-12-11T00:00:00Z" },
    ],
  };
  it("picks the newest free rankings post, not a mock, a rookie list or a paid post", () => {
    expect(latestDizzleRankingsPost(archive)).toEqual({
      slug: "nov",
      date: "2026-12-01",
      title: "9Cat/Points Dynasty Rankings Update (November 2026)",
    });
    expect(latestDizzleRankingsPost({})).toBeNull();
  });
  it("reads the sheet id from the post body", () => {
    const body = { body_html: '<p><a href="https://docs.google.com/spreadsheets/d/AbCdEfGhIjKlMnOpQrStUvWx_123-z/edit?usp=sharing">ranks</a></p>' };
    expect(sheetIdFromPost(body)).toBe("AbCdEfGhIjKlMnOpQrStUvWx_123-z");
    expect(sheetIdFromPost({ body_html: "<p>no link</p>" })).toBeNull();
  });
});

describe("parseFantasyPros", () => {
  const html = `<script>
var ecrData = {"type":"Keeper\\/Dynasty","total_experts":3,"last_updated_ts":1793184463,"players":[{"player_name":"Alpha Bravo","player_team_id":"SAS","rank_ecr":"1"},{"player_name":"Golf Hotel","player_team_id":"DAL","rank_ecr":"2"},{"player_name":"","rank_ecr":"3"}]};
var other = 1;
</script>`;
  it("reads the embedded board", () => {
    const out = parseFantasyPros(html);
    expect(out.rows).toEqual([
      { rank: 1, name: "Alpha Bravo", team: "SAS" },
      { rank: 2, name: "Golf Hotel", team: "DAL" },
    ]);
    expect(out.experts).toBe(3);
    expect(out.asOf).toBe("2026-10-28");
  });
  it("survives a missing or broken blob", () => {
    expect(parseFantasyPros("<html></html>").rows).toEqual([]);
    expect(parseFantasyPros("var ecrData = {broken};\n").rows).toEqual([]);
  });
});

describe("small helpers", () => {
  it("decodes entities and dates", () => {
    expect(decodeEntities("Kel&#39;el &amp; D&#x27;Angelo")).toBe("Kel'el & D'Angelo");
    expect(parseDayMonthYear("01 December 2026 by x")).toBe("2026-12-01");
    expect(parseDayMonthYear("sometime")).toBeNull();
  });
});
