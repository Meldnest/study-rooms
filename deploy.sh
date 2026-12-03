#!/usr/bin/env bash
# One-shot deploy to GitHub Pages under a GitHub organisation (or your own account).
# Requires: git, GitHub CLI (gh) logged in with `gh auth login`, and permission to create repos in the org.
# Usage: ./deploy.sh <github-org-or-user> [repo-name]
#   e.g. ./deploy.sh meldnest            → https://meldnest.github.io/study-rooms/
set -euo pipefail
OWNER="${1:?Usage: ./deploy.sh <github-org-or-user> [repo-name]}"
REPO="${2:-study-rooms}"
gh auth status >/dev/null 2>&1 || { echo "Run: gh auth login"; exit 1; }
git init -q 2>/dev/null || true
git checkout -q -B main
git add -A
git -c user.name="$(gh api user -q .login)" -c user.email="$(gh api user -q '.id')+$(gh api user -q .login)@users.noreply.github.com" \
  commit -q -m "CKA Study Room" || true
if ! gh repo view "$OWNER/$REPO" >/dev/null 2>&1; then
  # Public: GitHub Pages on a free organisation plan needs a public repository.
  gh repo create "$OWNER/$REPO" --public --source=. --remote=origin --push \
    --description "Study Rooms: invite-only exam prep with learnwith paths, audio, flashcards, practice papers and AI-generated rooms"
else
  git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$OWNER/$REPO.git"
  git push -u origin main
fi
gh api -X POST "repos/$OWNER/$REPO/pages" -f build_type=workflow >/dev/null 2>&1 || \
gh api -X PUT  "repos/$OWNER/$REPO/pages" -f build_type=workflow >/dev/null 2>&1 || true
gh workflow run pages.yml -R "$OWNER/$REPO" >/dev/null 2>&1 || true
SITE="https://$(echo "$OWNER" | tr '[:upper:]' '[:lower:]').github.io/$REPO/"
echo "Repository: https://github.com/$OWNER/$REPO"
echo "Site (live in ~1–2 min): $SITE"
echo "Watch the deploy: gh run watch -R $OWNER/$REPO"
echo "For multi-user (docs/MULTI-USER.md), add $(echo "$OWNER" | tr '[:upper:]' '[:lower:]').github.io to Firebase → Authentication → Settings → Authorized domains."
