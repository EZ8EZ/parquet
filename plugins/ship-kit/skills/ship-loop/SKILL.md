---
name: ship-loop
description: Use when a change is ready to go out - "ship it", "open a PR", "merge when green", "ship commit merge as you go" - or when CI fails on a PR you opened. Runs commit, PR, CI wait, merge and production check over the GitHub REST API (works where gh porcelain and GraphQL are refused).
---

# Ship loop

One change, one PR, merged green, checked in production. Do not stop at "PR opened".

## The loop
1. **Run the fast checks on what you touched** (lint, unit tests, the e2e specs that cover the pages you changed) before you push. CI is the second net, not the first.
2. **Commit and push** to your working branch. One feature per commit message.
3. **Open the PR**: `python3 scripts/open-pr.py --repo OWNER/REPO --head BRANCH --title "..." --body-file body.md`. It prints the PR number and head sha. Mirror the repo's PR template if one exists.
4. **Watch it**: subscribe to PR activity if the harness offers it; otherwise run `scripts/wait-ci.sh OWNER/REPO SHA 5` in the background. It exits 0 green, 1 red, 2 timeout.
5. **On red**: `scripts/failed-annotations.sh OWNER/REPO SHA` prints the failing checks' annotations. Find the root cause, fix, and show the failure, then the same check passing. Never skip, disable or quarantine a test.
6. **Merge** only with the owner's standing or explicit go-ahead: `gh api -X PUT repos/OWNER/REPO/pulls/N/merge -f merge_method=squash -f sha=FULL_SHA`. Passing `sha` refuses the merge if someone pushed after your CI run.
7. **Sync the branch** to the merged main: `git fetch origin main && git reset --hard origin/main && git checkout -B BRANCH && git push --force-with-lease origin BRANCH`. The branch only held already-merged history, so this is safe.
8. **Verify production**: `scripts/wait-deploy.sh OWNER/REPO MERGE_SHA` waits for the production deployment, then curl or Playwright the changed routes. Say plainly what you could and could not check (for example a page behind a password you don't have).

## Gotchas
- `gh pr ...`, `gh issue ...`, `gh repo view` use GraphQL; where GraphQL is refused, use `gh api` REST for everything.
- A `cancelled` check on an old sha usually means a newer push superseded it. Check the current head before you call it a failure.
- CodeQL flags URL checks like `url.includes("example.com")`, even in test stubs. Compare `new URL(url).hostname === "example.com"` instead of dismissing the alert. Leave security threads open for the owner to close.
- Pushing to a branch with an open PR adds the commits to that PR. Push a follow-up change only after the merge, unless you mean to bundle it, and update the PR body if you do.
- Notification queues fill with stale events from PRs you already merged. Drain them, act only on the current head, and don't narrate the noise.
- Writing the PR body with Python (json.dump) avoids shell-quoting bugs with backticks and `${}` in heredocs.
- Production can lag the merge: framework fetch caches serve stale data for minutes after the data source changes. Re-check before you call a stale number a bug.
