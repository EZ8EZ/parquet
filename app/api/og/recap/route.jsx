import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { getLeagueHistory } from "@/lib/history";
import { loadSeasonStories } from "@/lib/seasonStory";

/*
 * THE RECAP'S SHARE CARD (D214): what a link to one season unfurls as in a group chat. The
 * season, its chapter title, and the final with the champion's own avatar; a season still
 * being played shows where it stands instead. Same for every reader, so it is cached hard.
 * The champion's avatar is fetched here, not by the renderer, so a slow CDN costs a plain
 * monogram, never a broken card. Type is Inter, the app's own face, as two static weights cut
 * from app/fonts/InterVariable.woff2 (the renderer takes no variable fonts), Latin only.
 */

const fonts = Promise.all(
  [400, 800].map(async (weight) => ({ name: "Inter", weight, style: "normal", data: await readFile(join(process.cwd(), `assets/og/inter-${weight}.ttf`)) })),
);

const C = { bg: "#0b0e16", surface: "#151a25", ink: "#f3f5fa", secondary: "#a5aec0", accent: "#8b7dff", accentText: "#a99fff", wash: "#2d2e51" };
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : "");

async function avatarData(t) {
  const url = t?.teamLogoUrl || (t?.avatarId ? `https://sleepercdn.com/avatars/thumbs/${t.avatarId}` : null);
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    // the CDN labels JPEGs image/png; the renderer goes by the label, so read the bytes instead
    const buf = Buffer.from(await res.arrayBuffer());
    const type = buf[0] === 0xff && buf[1] === 0xd8 ? "image/jpeg" : buf[0] === 0x89 && buf[1] === 0x50 ? "image/png" : buf.subarray(0, 3).toString() === "GIF" ? "image/gif" : null;
    return type ? `data:${type};base64,${buf.toString("base64")}` : null;
  } catch {
    return null;
  }
}

/** The first sentence of a paragraph, kept short enough for a card. */
function lead(p) {
  const s = (p ?? "").split(/(?<=\.)\s/)[0] ?? "";
  return s.length > 150 ? `${s.slice(0, 147).replace(/\s+\S*$/, "")}…` : s;
}

export async function GET(req) {
  const want = new URL(req.url).searchParams.get("season");
  const season = want && /^\d{4}$/.test(want) ? want : null;
  const h = await getLeagueHistory();
  const stories = await loadSeasonStories(h).catch(() => []);
  const story = (season && stories.find((s) => s.season === season)) || stories.find((s) => s.finished);
  if (!story) return new Response("No season to show", { status: 404 });

  const final = story.scene?.final ?? null;
  const champ = final?.winner ?? null;
  const face = await avatarData(champ);
  const initials = (champ?.name ?? "?").replace(/^Team\s+/i, "").slice(0, 2).toUpperCase();

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: C.bg, color: C.ink, padding: "64px 72px", fontFamily: "Inter" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 26, letterSpacing: 3, fontWeight: 800, color: C.secondary, textTransform: "uppercase" }}>Parquet · Season recap</div>
          <div style={{ display: "flex", alignItems: "baseline", marginTop: 28, fontSize: 40, fontWeight: 700, color: C.accentText }}>
            {story.label}
            {!story.finished && <span style={{ marginLeft: 14, fontWeight: 400, color: C.secondary }}>so far</span>}
          </div>
          <div style={{ display: "flex", marginTop: 12, fontSize: 76, fontWeight: 800, lineHeight: 1.05, letterSpacing: -1.5, maxWidth: 1000 }}>{story.title ?? `The ${story.label} season`}</div>
        </div>
        {champ ? (
          <div style={{ display: "flex", alignItems: "center", background: C.surface, borderRadius: 28, padding: "24px 28px" }}>
            {face ? (
              // eslint-disable-next-line @next/next/no-img-element -- rendered to PNG by next/og, not a page image
              <img src={face} width={104} height={104} style={{ borderRadius: 52, border: `4px solid ${C.accent}` }} alt="" />
            ) : (
              <div style={{ display: "flex", width: 104, height: 104, borderRadius: 52, background: C.wash, border: `4px solid ${C.accent}`, alignItems: "center", justifyContent: "center", fontSize: 38, fontWeight: 700, color: C.accentText }}>{initials}</div>
            )}
            <div style={{ display: "flex", flexDirection: "column", marginLeft: 28 }}>
              <div style={{ display: "flex", fontSize: 24, color: C.secondary, textTransform: "uppercase", letterSpacing: 2 }}>Champion</div>
              <div style={{ display: "flex", fontSize: 46, fontWeight: 800 }}>{champ.name}</div>
              <div style={{ display: "flex", fontSize: 28, color: C.secondary }}>
                {f1(final.score.winner)} to {f1(final.score.loser)} over {final.loser.name}
              </div>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", background: C.surface, borderRadius: 28, padding: "28px 32px", fontSize: 32, lineHeight: 1.35, color: C.ink }}>
            {lead(story.paragraphs.at(-1))}
          </div>
        )}
      </div>
    ),
    { width: 1200, height: 630, fonts: await fonts, headers: { "Cache-Control": "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400" } },
  );
}
