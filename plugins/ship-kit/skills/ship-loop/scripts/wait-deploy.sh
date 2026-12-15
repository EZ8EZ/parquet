#!/usr/bin/env bash
# Wait for the deployment of a commit to reach a final state (Vercel, Netlify and others
# report deployments through the GitHub Deployments API).
# Usage: wait-deploy.sh OWNER/REPO SHA [ENVIRONMENT=Production] [TIMEOUT_SECONDS=900]
# Exit 0 = success, 1 = failure or error, 2 = timed out or no deployment found.
set -u
repo=${1:?OWNER/REPO}
sha=${2:?SHA}
env=${3:-Production}
timeout=${4:-900}
end=$((SECONDS + timeout))
while :; do
  id=$(gh api "repos/$repo/deployments?sha=$sha&environment=$env" --jq '.[0].id // empty' 2>/dev/null || true)
  if [ -n "$id" ]; then
    state=$(gh api "repos/$repo/deployments/$id/statuses" --jq '.[0].state // empty' 2>/dev/null || true)
    case "$state" in
      success) echo "deployed ($env, deployment $id)"; exit 0 ;;
      failure|error) echo "deployment $id: $state"; exit 1 ;;
    esac
  fi
  if [ "$SECONDS" -ge "$end" ]; then
    echo "timeout: no successful $env deployment for $sha after ${timeout}s (last state: ${state:-none})"
    exit 2
  fi
  sleep 20
done
