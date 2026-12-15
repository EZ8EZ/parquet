---
name: project-setup
description: Use when starting a new project or repo with Claude Code, onboarding Claude to an existing repo, or when sessions keep relearning the same commands and traps - "set up this repo for Claude", "new project", "why does every session rediscover X". A short checklist of what to put in place on day one.
---

# Project setup

Most lost time in long AI-built projects comes from facts that lived only in one session's memory. Write them down once, in the place every session reads.

## Day one
1. **CLAUDE.md under ~60 lines, mostly commands.** Install, dev server, unit tests, one e2e spec, lint, migration check, and how to sign in locally. Test it: a fresh session told "run the tests" should succeed on the first try. Long prose belongs elsewhere; rules get ignored as the file grows.
2. **Harness rules go in `.claude/settings.json`, not in prose.** Permissions allowlists, attribution and hooks are enforced there. A sentence in CLAUDE.md is only a request.
3. **A decision log** (`docs/DECISIONS.md`, entries `## Dxxx. Title (date)`): why, what changed, what did not, how it was checked. Short, and written when the change ships.
4. **One verification skill** for the product's core flow (for a mobile-first app, the `phone-audit` skill). Claude is only as good as its ability to check its own work.
5. **The ship loop** (`ship-loop` skill): small PRs, squash merge, CI green, production checked.
6. **Feature-specific agents, not job titles.** "Value-curve theorist" with its own notes file beats "backend engineer". Give each a memory file it reads first and appends to last. Always add one read-only red-team reviewer.

## While working
- **New task, new session.** Before a long session ends or compacts, write a handoff note (what's done, what's open, exact next step) to a file. Don't trust the summary.
- **Use subagents to keep the main context clean:** wide searches, audits and studies return a conclusion, not twenty file reads.
- **Turn anything you do more than once a day into a skill or a script.** Put scripts in the skill's `scripts/` folder, never in a scratchpad that disappears with the container.
- **Every skill gets a Gotchas section,** grown from real failures. The description is a trigger ("use when..."), not a summary.
- **Squash merge, one feature per PR.** It keeps history revertable.

## Skip
- Routing Claude through other models' APIs or proxies just to save cost. It adds data exposure and failure modes for little gain.
- Long "best practices" files nobody runs. A failing check beats a paragraph.
