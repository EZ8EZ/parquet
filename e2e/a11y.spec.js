import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { ALL_SURFACES } from "../lib/nav";
import { primeLens } from "./helpers";
/**
 * REGISTRY-DRIVEN ACCESSIBILITY SCAN, same shape as smoke.spec.js: one entry per
 * `ALL_SURFACES` route rather than a hand-kept list, so a route this file forgot
 * to add is a route the registry itself was always going to miss too.
 *
 * Full axe ruleset once per route. There is one (dark) theme, so one pass covers
 * contrast too.
 */
function describeViolations(violations) {
  return violations
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.help} - ${v.nodes.length} node(s)\n` +
        v.nodes
          .slice(0, 3)
          .map((n) => `  ${n.target.join(" ")}`)
          .join("\n"),
    )
    .join("\n\n");
}
/**
 * The page as a reader gets it. "load" fires while React may still be swapping the loading screen for
 * the streamed page, and entrances fade text in: scanned then, a page has no h1 or half its contrast.
 */
async function settled(page) {
  await expect(page.locator("h1").first()).toBeAttached();
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getComputedTiming().endTime === Infinity));
}
for (const surface of ALL_SURFACES) {
  test(`${surface.href} has no automated accessibility violations`, async ({
    page,
  }) => {
    await primeLens(page);
    await page.goto(surface.href);
    await settled(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations, describeViolations(results.violations)).toEqual(
      [],
    );
  });
}
