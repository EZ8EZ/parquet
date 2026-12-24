#!/usr/bin/env bash
# Wait until every check run on a commit has finished.
# Usage: wait-ci.sh OWNER/REPO SHA [MIN_CHECKS=1] [TIMEOUT_SECONDS=1800]
# Exit 0 = all finished with no failure, 1 = a check failed, 2 = timed out.
# Prints one line per check: name|status|conclusion
# "All finished" has to hold on two looks 20 s apart with the same number of checks: a fast app check
# (Vercel's) can finish before GitHub has started the workflow ones.
set -u
repo=${1:?OWNER/REPO}
sha=${2:?SHA}
min=${3:-1}
timeout=${4:-1800}
end=$((SECONDS + timeout))
settled=0
while :; do
  out=$(gh api "repos/$repo/commits/$sha/check-runs?per_page=100" \
    --jq '.check_runs[] | "\(.name)|\(.status)|\(.conclusion)"' 2>/dev/null || true)
  n=$(printf '%s\n' "$out" | grep -c '|' || true)
  if [ "$n" -ge "$min" ] && ! printf '%s\n' "$out" | grep -qE '\|(queued|in_progress|pending|waiting|requested)\|'; then
    if [ "$settled" -ne "$n" ]; then
      settled=$n
      sleep 20
      continue
    fi
    printf '%s\n' "$out"
    if printf '%s\n' "$out" | grep -qE '\|(failure|timed_out|action_required|startup_failure)$'; then
      exit 1
    fi
    exit 0
  fi
  settled=0
  if [ "$SECONDS" -ge "$end" ]; then
    echo "timeout after ${timeout}s"
    printf '%s\n' "$out"
    exit 2
  fi
  sleep 20
done
