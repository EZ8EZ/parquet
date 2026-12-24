# Staying on Vercel's free plan

**Read this before adding a page, a timer, a scheduled job, or anything that calls the live site.**

Vercel switched the whole app off on 2026-12-22 (every URL answered `402 DEPLOYMENT_DISABLED`) because the
month's Active CPU ran out. Support lifted it on 2026-12-23 and raised the limits 3x for 30 days.
**Assume there is no second rescue:** other Hobby users report that the unblock is given once per team. Next time the choices are
paying for Pro or about 30 days dark, and a paused team does not resume by itself when the 30 days end.

- **Until about 2027-01-22** the CPU limit is about 12 hours. **After that it is 4 again.** Always plan for 4.
- As we understand it, usage is counted over the last 30 days, not per calendar month. To be safe when the boost ends,
  the 30 days before it must already total under 4 hours, so **the fix has to hold from day one**.

## The limits (per team, shared by every project; checked against Vercel's docs 2026-12-23)

| Resource | Free per 30 days | Per day | What spends it here |
|---|---|---|---|
| **Active CPU** | **4 hours** | **480 s** | Building a lock board. **This is what tripped.** |
| **Fast Origin Transfer** | **10 GB** | 340 MB | Page weight times requests that reach a function. The next closest. |
| Fast Data Transfer | 100 GB | 3.4 GB | Everything sent to phones, images included |
| Function invocations | 1,000,000 | 33,000 | Every page, API call and page-view beacon |
| CDN requests | 1,000,000 | 33,000 | Every file, cached or not |
| Provisioned memory | 360 GB-hours | 12 GB-hours | Time functions stay open, waiting on Sleeper included |
| Image transformations | 5,000 | 166 | Nothing: we do not use `next/image` |
| Deployments | - | 100 | Every push to a branch or main |

CPU counts work, not waiting: time spent on Sleeper or the database is free, but parsing and simulating is not.
`proxy.js` counts too, and runs on every page. Builds do not use the Active CPU allowance.

## What things cost (D254, local production build; estimates, not Vercel's meter)

| Action | CPU | How many fit in 480 s a day |
|---|---|---|
| `/` with everything it triggers, cold data | 1.24 s | 387 |
| Building one board (the range measured for D254) | 0.5 to 1.3 s | 370 to 960 |
| Rebuilding a board a minute later (D276, was 0.44 s) | 0.23 s | 2,100 |
| Board already in memory | 0.09 s | 5,300 |
| Film Room visit (was the report card) | 0.07 s | 6,800 |

**Rule of thumb: anything that builds a board every 10 minutes costs 0.6 to 1.6 hours a month.** Three of those took us down.

## Ways to trip it, most likely first

1. **A robot calling the live site.** *What happened.* The snapshot job requested three boards every ten minutes, about
   13,000 a month, or 2.3 to 4.8 CPU hours. This covers keep-warm pings, uptime monitors, scheduled audits, scrapers and
   agents looping over production. **Do scheduled work on GitHub Actions with the app's own code**, as
   `scripts/lockin/calls-and-alerts.mjs` does. Production may be asked only for small, CDN-cached data.
2. **Live refresh on open phones. The biggest risk left.** Each automatic rebuild of a board costs about 0.7 s of CPU here.
   Since D256 a phone asks `/api/lockin/pulse` once a minute instead (one answer for everyone, kept at the CDN) and rebuilds
   only when its own matchup moved: within a minute or so for a game starting or ending or a lineup change, every 4 minutes
   while points tick up. One phone for one hour of games is about 19 rebuilds, **13 s**, down from 30 and 21 s. See "How many
   people fit". Never shorten the times in `lib/lockin/pulse.js` or `IDLE_MS` without redoing that sum, and never put anything
   personal in the pulse. If usage climbs, slow this down first.
3. **More than one board per visit.** D253 quietly built a second board on every open. Work out variants in the same
   simulation pass, or load them on tap.
4. **Prefetching.** `next/link` renders linked pages before anyone taps. One report card visit rendered seven other pages.
   Always use `components/ui/Link.jsx`.
5. **Shorter caches.** Boards live in one server process's memory (`DESK_HOT_MS`, `DESK_QUIET_MS`), so every new instance
   and every deployment starts cold. Shortening them multiplies cost.
6. **Heavy maths in a request.** Season simulations, refits and backtests belong in a GitHub job that writes to the `data`
   branch. More simulation runs per board also raises the cost of everything above.
7. **Heavy pages.** At 0.59 MB uncompressed, about 17,000 board loads is 10 GB. The board was 1.25 MB before D254. Load detail on tap.
8. **Crawlers and link sharing.** `app/robots.js` asks crawlers to stay out, but a rude one can ignore it. Posting the link
   somewhere public has the same effect. Vercel's Firewall (Attack Mode, IP blocks) is the switch to reach for.
9. **Testing against production.** Lighthouse, `phone-audit`, `visual-review` and Playwright belong on `localhost`.
   Preview deployments spend the same allowance as production. After a deploy, a handful of `curl`s is enough.
10. **`no-store` on answers that are the same for everyone.** If a response does not depend on who asks, give it `s-maxage`
    so the CDN answers repeats. Never do that with anything personal or behind the password.
11. **Vercel schedules.** Each run is a function call. `weekly-watchdog-kick` is one tiny request an hour, Monday to
    Wednesday, about 310 a month. Keep any schedule hourly or slower, and never let one render a page.
12. **`next/image`.** Player photos would burn 5,000 transformations quickly. Keep plain `<img>`.
13. **Other projects on the same Vercel team.** They share every limit above, and one of them can switch Parquet off.
14. **Too many deployments.** 100 a day. The `data` branch gets a commit every ten minutes and must keep its `vercel.json`
    with `git.deploymentEnabled: false`, or it alone would pass that.
15. **Commercial use.** The Hobby plan is for personal, non-commercial use. Taking money through the app, or running ads,
    needs Pro. So does running firm business on it.
16. **Dodging the limits.** Vercel treats working around its limits as a breach of fair use. Do not open a second account.

**A related trap outside Vercel:** GitHub Actions minutes are free only because this repository is public. The snapshot job
runs almost around the clock (about 43,000 minutes a month). Making the repository private would exhaust the
free private allowance within days and stop the data. Move or shrink that job first.

## How many people fit (estimate, D256)

Each person: an hour a night with the board open during games (13 s) plus 5 opens (about 5 s). The pulse adds about 20 s a day
in total, however many people there are. Vercel's meter has read up to twice our local figures, so the last column doubles them.

| People, every night | CPU a day, measured here | If the meter reads double | Of 480 s |
|---|---|---|---|
| 1 | 38 s | 76 s | 16% |
| 4 | 92 s | 184 s | 38% |
| **7 (half the league)** | **146 s** | **292 s** | **61%** |
| 14 | 272 s | 544 s | 113%: over |

Past about ten nightly regulars, move to Pro or raise `LIVE_REFRESH_MS`.

## Before you merge

- Does anything new call production on a timer? **Stop.** Move it to GitHub Actions.
- Does a page now build more than one board, or do new work on every open? Measure server CPU before and after on a local
  production build, and write the numbers in the decision entry.
- Multiply it out: *CPU seconds x times per day*. **If one feature needs more than 50 s a day (10%), rethink it.**
- `lib/hosting.test.js` fails the build for the tripwires a test can see. If it fails, change the design, not the limit.

## Watching it

Only the owner can see the meter: Vercel dashboard, **Usage**, last 30 days, Active CPU and Fast Origin Transfer.

- Daily for the first week after 2026-12-23, then weekly, and again on **2027-01-15**, a week before the boost ends.
- Healthy: under **8 minutes (0.13 CPU hours) a day**, and under **2.5 hours** for the last 30 days.
- **Until 2027-01-22 judge the daily bars, not the 30-day total.** The total still holds the days before the fix (it read
  4 h 20 min on 2026-12-23), so the table below applies to it only from then on. Until then: over 5 minutes a day on
  average, find the cause; over 8, slow the refresh the same day.

**What the meter showed (owner's dashboard, 2026-12-23).** Parquet was the only project using CPU. Use jumped on 2026-12-05,
the day the snapshot job started calling production, and doubled on 2026-12-17, when that job went from part of the day to
all of it. About 7 minutes a day with the job running 7 to 9 hours, about 17 with it running around the clock: roughly
14 a day for the robot (about 7 hours a month, more than D254 estimated) and an estimated 2 to 3 for everything else.

| Last 30 days | Do this |
|---|---|
| Over 2.5 h (60%) | Find the cause this week. Compare days: a flat line all night is a robot; evening peaks are live refresh. |
| Over 3.2 h (80%) | Double `LIVE_REFRESH_MS`, `UPDATING_REFRESH_MS` (`lib/lockin/pulse.js`) and `DESK_HOT_MS`, and deploy the same day. |
| Over 3.6 h (90%) | Turn automatic refresh off (the button still works), or **upgrade to Pro before the limit, not after**. |

## If it is switched off anyway

1. Confirm it: `curl -I https://parquet-ez.vercel.app/teams` shows 402 (`DEPLOYMENT_DISABLED`) or 503 (`DEPLOYMENT_PAUSED`).
2. **Fix the cause first.** Upgrading without fixing it means paying for it.
3. Upgrade to Pro, which lifts the pause, or wait it out and resume the project by hand. Asking support again costs nothing, but do not count on it.
4. **Redeploy main.** Merges made while the account is blocked are refused ("Account is blocked") and are not retried.
   On 2026-12-23 the site came back running the old, expensive code because both D254 deploys had been refused. Check that
   the latest production deployment is main's latest commit.
