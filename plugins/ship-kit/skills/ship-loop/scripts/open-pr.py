#!/usr/bin/env python3
"""Open a pull request over the GitHub REST API (no GraphQL needed).

Usage:
  open-pr.py --repo OWNER/REPO --head BRANCH --title "..." --body-file body.md [--base main]

Prints the PR number and head sha on two lines. The body is read from a file and sent
as JSON, so backticks, quotes and ${...} in it never meet a shell.
"""
import argparse
import json
import subprocess
import sys

p = argparse.ArgumentParser()
p.add_argument("--repo", required=True)
p.add_argument("--head", required=True)
p.add_argument("--base", default="main")
p.add_argument("--title", required=True)
p.add_argument("--body-file", required=True)
a = p.parse_args()

with open(a.body_file, encoding="utf-8") as f:
    body = f.read()

payload = json.dumps({"title": a.title, "head": a.head, "base": a.base, "body": body})
r = subprocess.run(
    ["gh", "api", "-X", "POST", f"repos/{a.repo}/pulls", "--input", "-",
     "--jq", ".number, .head.sha"],
    input=payload, capture_output=True, text=True,
)
if r.returncode != 0:
    sys.stderr.write(r.stderr or r.stdout)
    sys.exit(r.returncode)
print(r.stdout.strip())
