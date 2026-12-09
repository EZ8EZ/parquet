import { RECAP_ART } from "@/lib/recapArt.data";
import { ArtViewer } from "./ArtViewer";

/** The season's illustrated scene (D216), or null when that season has none yet. */
export function seasonArt(season) {
  const a = RECAP_ART[String(season)];
  if (!a) return null;
  const src = (w) => `/recap/art/${season}-${w}.webp`;
  return {
    ...a,
    src: src(Math.max(...a.widths)),
    srcSet: a.widths.map((w) => `${src(w)} ${w}w`).join(", "),
  };
}

/**
 * The scene, read left to right like the season (D216): offseason, regular season, the final.
 * The whole picture fits the card's width; a tap opens a full-screen viewer that pans and closes (D217).
 */
export function SeasonArt({ season, label, title }) {
  const art = seasonArt(season);
  if (!art) return null;
  return (
    <ArtViewer
      art={art}
      label={label}
      alt={`${label}${title ? `, ${title}` : ""}: the season drawn as one cartoon scene, offseason to final`}
    />
  );
}
