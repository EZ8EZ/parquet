/**
 * The WAI-ARIA tabs keyboard pattern as one pure function, shared by <Tabs> and by any
 * tablist that draws its own buttons (components/LeagueBoard.jsx, D248). Given the key
 * pressed on tab `i` of `count`, returns the index to move to, or null when the key is
 * not a tab key: ArrowRight/ArrowLeft step and wrap, Home and End jump to the ends.
 */
export function tabKeyTarget(key, i, count) {
  const last = count - 1;
  if (last < 0) return null;
  if (key === "ArrowRight") return i === last ? 0 : i + 1;
  if (key === "ArrowLeft") return i === 0 ? last : i - 1;
  if (key === "Home") return 0;
  if (key === "End") return last;
  return null;
}
