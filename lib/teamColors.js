/**
 * One colour per manager (D219), the ring colours of the drawn season art (D216-D217), keyed by
 * Sleeper roster id. Three are lifted for a dark screen where the art's own colour sits too close
 * to the background (maroon, indigo, white).
 */
const TEAM_COLORS = Object.freeze({
  1: "#E6E9EF", // Roon, white ring
  2: "#D4A373", // Yag, tan
  3: "#FF7A1A", // Maxito, orange
  4: "#E5383B", // Kapur, red
  5: "#3A86FF", // Vood, blue
  6: "#8B7DFF", // EZ, violet
  7: "#B14AED", // Nuge, purple
  8: "#FFD60A", // Natey, yellow
  9: "#9AD62A", // Zach, lime
  10: "#FF5FA2", // Cooke, pink
  11: "#C23B55", // DeWitt, maroon (lifted from #8D2B3A)
  12: "#C9CED8", // hrou, silver
  13: "#1FAE4B", // Lucas, green
  14: "#6D66F0", // JWay, indigo (lifted from #4F46E5)
});

/** A team's colour, or the brand violet for a roster the palette does not know. */
export function teamColor(rosterId) {
  return TEAM_COLORS[rosterId] ?? "#8B7DFF";
}
