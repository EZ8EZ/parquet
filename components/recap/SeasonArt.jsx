import { Expand } from "lucide-react";
import { RECAP_ART } from "@/lib/recapArt.data";

/** Height of the panorama on a phone (the img's h-[220px]); wider screens fit the card's width. */
const PHONE_H = 220;

/** The season's illustrated scene (D216), or null when that season has none yet. */
export function seasonArt(season) {
  const a = RECAP_ART[String(season)];
  if (!a) return null;
  const src = (w) => `/recap/art/${season}-${w}.webp`;
  return {
    ...a,
    src: src(Math.max(...a.widths)),
    srcSet: a.widths.map((w) => `${src(w)} ${w}w`).join(", "),
    // On a phone it is drawn PHONE_H tall at its own aspect; from 640px it fills the card (max ~640px).
    sizes: `(min-width: 640px) 640px, ${Math.round((PHONE_H * a.width) / a.height)}px`,
  };
}

/**
 * The scene, read left to right like the season (D216): offseason, regular season, the final.
 * On a phone it is a swipeable panorama at a fixed height, from 640px it fits the card, and a tap
 * opens the full-size picture.
 */
export function SeasonArt({ season, label, title }) {
  const art = seasonArt(season);
  if (!art) return null;
  return (
    <figure className="relative -mx-4 mt-3" data-testid="season-art">
      <div className="no-scrollbar overflow-x-auto overscroll-x-contain sm:overflow-visible">
        <a
          href={art.src}
          target="_blank"
          rel="noopener"
          className="block w-max sm:w-auto"
          aria-label={`Open the ${label} scene full size`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized WebP set; next/image adds nothing here */}
          <img
            src={art.src}
            srcSet={art.srcSet}
            sizes={art.sizes}
            width={art.width}
            height={art.height}
            alt={`${label}${title ? `, ${title}` : ""}: the season drawn as one cartoon scene, offseason to final`}
            decoding="async"
            className="block h-[220px] w-auto max-w-none sm:h-auto sm:w-full"
          />
        </a>
      </div>
      <span className="pointer-events-none absolute bottom-2 right-6 flex items-center gap-1 rounded-full bg-bg/75 px-2 py-0.5 text-micro font-semibold text-secondary backdrop-blur sm:right-2">
        <Expand size={12} aria-hidden="true" />
        <span className="sm:hidden">Swipe · tap to enlarge</span>
        <span className="hidden sm:inline">Tap to enlarge</span>
      </span>
    </figure>
  );
}
