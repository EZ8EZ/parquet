/**
 * THE AWARD TITLE CARD - one family, two scales (VISION M7).
 *
 * The Superlatives have 30-for-30 names and had phone-book bodies: twelve sections,
 * each the identical 4-row list. The names deserved title cards, so each award now
 * OPENS on one - the name set huge in Fraunces on the poster ground (near-black in
 * dark, deep cream on paper; see --color-poster in globals.css), one stat as the
 * deck line in the broadcast voice (mono, tabular), the winner's team mark - and the
 * existing ranked list runs beneath, unchanged in content. /recap's three held-award
 * mini-cards are the same family at mini scale, so recap and awards read as one
 * system rather than two treatments of the same object.
 *
 * HOUSE RULES, load-bearing:
 *  - D6: everything a poster sets is a MEASUREMENT the model already publishes -
 *    the award title, the stat line, the winner's name. No grade, no verdict is
 *    introduced here, and the honesty caveats stay in the subtitles below.
 *  - Monochrome + gold ONLY. These are league-wide awards - there is no "yours vs
 *    the field" comparison on a poster, so no second hue enters. The winner being
 *    you is marked by the caller (a Tag on the winner line), not by tinting the card.
 *  - No truncation anywhere in the family (kill-list #8): the title balances and
 *    wraps, the deck wraps. A deck like "Brayden Adeyemi · pick 11, 29th best in
 *    2024" is a full clause and loses its meaning cut mid-number.
 *  - The deck is set in the mono face deliberately, against .figure's usual
 *    "identifiers only" rule: VISION names title-card numbers as the broadcast
 *    voice's one job ("mono numerals... exists as a font choice, gets a job").
 *  - No entrance animation: the motion register (VISION M8) is closed at three
 *    moments and a poster fade-in is not one of them.
 */

/**
 * Full-scale poster, the head of one award's section on /awards.
 *
 * `as` is the heading element, decided by the page's own outline (h3 under the
 * group h2s on /awards) - the poster changes the size of the heading, never its
 * level. `children` is the winner line (team mark + name), page-local components
 * the family should not import.
 */
export function AwardPoster({ as: Heading = "h3", title, deck, children }) {
  return (
    <div className="bg-poster px-4 pb-4 pt-4">
      {/* The violet floor-line - the one accent element a monochrome card gets. */}
      <span aria-hidden="true" className="block h-[3px] w-7 rounded-full bg-accent" />
      <Heading className="mt-2.5 text-balance text-display font-bold tracking-tight text-ink">{title}</Heading>
      <p className="figure mt-1 text-note font-semibold text-accent-text">{deck}</p>
      {children}
    </div>
  );
}
