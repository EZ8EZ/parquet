#!/usr/bin/env bash
# Print the annotations (file:line, title, message) of every failed check run on a commit.
# Usage: failed-annotations.sh OWNER/REPO SHA
set -u
repo=${1:?OWNER/REPO}
sha=${2:?SHA}
gh api "repos/$repo/commits/$sha/check-runs?per_page=100" \
  --jq '.check_runs[] | select(.conclusion=="failure") | "\(.id)\t\(.name)\t\(.output.title // "")"' |
while IFS=$'\t' read -r id name title; do
  echo "== $name: $title"
  gh api "repos/$repo/check-runs/$id/annotations" \
    --jq '.[] | "  \(.path):\(.start_line) \(.title // "") :: \(.message)"' 2>/dev/null
done
