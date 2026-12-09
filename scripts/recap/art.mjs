// Season recap art (D216): turns the hand-made scenes (recap-YYYY.png|jpg|webp in a folder) into
// public/recap/art/YYYY-<width>.webp and writes lib/recapArt.data.js. Near-black bars baked into
// the top or bottom of a scene are trimmed. Usage: node scripts/recap/art.mjs <folder>
import { readdirSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const src = process.argv[2];
if (!src)
  throw new Error(
    "usage: node scripts/recap/art.mjs <folder of recap-YYYY images>",
  );
const OUT = "public/recap/art";
const WIDTHS = [960, 1440, 2000];
mkdirSync(OUT, { recursive: true });

/** First and last rows with any pixel brighter than the bars (sampled every 4th column). */
async function contentRows(file) {
  const { data, info } = await sharp(file)
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const lit = (y) => {
    for (let x = 0; x < info.width; x += 4)
      if (data[y * info.width + x] > 40) return true;
    return false;
  };
  let top = 0;
  while (top < info.height - 1 && !lit(top)) top++;
  let bottom = info.height - 1;
  while (bottom > top && !lit(bottom)) bottom--;
  return { top, height: bottom - top + 1, width: info.width };
}

const art = {};
for (const f of readdirSync(src).sort()) {
  const m = /^recap-(\d{4})\.(png|jpe?g|webp)$/i.exec(f);
  if (!m) continue;
  const file = path.join(src, f);
  const { top, height, width } = await contentRows(file);
  const base = sharp(file).extract({ left: 0, top, width, height });
  const widths = WIDTHS.filter((w) => w < width).concat(width);
  for (const w of widths) {
    await base
      .clone()
      .resize({ width: w })
      .webp({ quality: 80, effort: 6 })
      .toFile(path.join(OUT, `${m[1]}-${w}.webp`));
  }
  art[m[1]] = { width, height, widths };
  console.log(
    m[1],
    `${width}x${height}`,
    top ? `(trimmed ${top}px of bars)` : "",
    widths.join(","),
  );
}

writeFileSync(
  "lib/recapArt.data.js",
  `// Season recap art (D216): written by scripts/recap/art.mjs. Re-run it; do not edit.\n// season -> { width, height (after trimming), widths: the WebP sizes in public/recap/art }.\nexport const RECAP_ART = ${JSON.stringify(art, null, 2)};\n`,
);
