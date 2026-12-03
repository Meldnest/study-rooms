#!/usr/bin/env bash
# One-time multi-user setup for Study Rooms, run in Google Cloud Shell (already signed in as you):
#   bash firebase-setup.sh <project-id> <first-admin-email>
# It: publishes firestore.rules, makes <email> the first admin, creates (or reuses) a Firebase web app,
# and prints the four values for the FIREBASE_* repository variables.
# Prerequisites: a Firebase project with a Firestore database in Native mode.
# Google sign-in itself is switched on in the Firebase console (Authentication → Sign-in method → Google).
set -euo pipefail
P="${1:?project id}"; ADMIN="$(echo "${2:?admin email}" | tr '[:upper:]' '[:lower:]')"
RAW="https://raw.githubusercontent.com/Meldnest/study-rooms/main"
H="Authorization: Bearer $(gcloud auth print-access-token)"
J='Content-Type: application/json'
py() { python3 -c "$1"; }

echo "1/4 Enabling APIs"
gcloud services enable firestore.googleapis.com firebaserules.googleapis.com identitytoolkit.googleapis.com firebase.googleapis.com --project "$P" >/dev/null

echo "2/4 Publishing firestore.rules"
curl -fsS "$RAW/firestore.rules" -o /tmp/sr.rules
py 'import json;print(json.dumps({"source":{"files":[{"name":"firestore.rules","content":open("/tmp/sr.rules").read()}]}}))' > /tmp/sr.json
RS=$(curl -fsS -X POST -H "$H" -H "$J" -d @/tmp/sr.json "https://firebaserules.googleapis.com/v1/projects/$P/rulesets" | py 'import json,sys;print(json.load(sys.stdin)["name"])')
REL="projects/$P/releases/cloud.firestore"
if ! curl -fsS -X POST -H "$H" -H "$J" -d "{\"name\":\"$REL\",\"rulesetName\":\"$RS\"}" "https://firebaserules.googleapis.com/v1/projects/$P/releases" >/dev/null 2>&1; then
  curl -fsS -X PATCH -H "$H" -H "$J" -d "{\"release\":{\"name\":\"$REL\",\"rulesetName\":\"$RS\"}}" "https://firebaserules.googleapis.com/v1/$REL" >/dev/null
fi
echo "   rules live: $RS"

echo "3/4 First admin: $ADMIN"
curl -fsS -X PATCH -H "$H" -H "$J" \
  -d "{\"fields\":{\"role\":{\"stringValue\":\"admin\"},\"invitedBy\":{\"stringValue\":\"setup\"}}}" \
  "https://firestore.googleapis.com/v1/projects/$P/databases/(default)/documents/members/${ADMIN//@/%40}" >/dev/null
echo "   done"

echo "4/4 Web app"
FB="https://firebase.googleapis.com/v1beta1/projects/$P"
APP=$(curl -fsS -H "$H" "$FB/webApps" | py 'import json,sys;a=[x for x in json.load(sys.stdin).get("apps",[]) if x.get("displayName")=="Study Rooms"];print(a[0]["appId"] if a else "")')
if [ -z "$APP" ]; then
  curl -fsS -X POST -H "$H" -H "$J" -d '{"displayName":"Study Rooms"}' "$FB/webApps" >/dev/null
  for i in $(seq 1 20); do sleep 3
    APP=$(curl -fsS -H "$H" "$FB/webApps" | py 'import json,sys;a=[x for x in json.load(sys.stdin).get("apps",[]) if x.get("displayName")=="Study Rooms"];print(a[0]["appId"] if a else "")')
    [ -n "$APP" ] && break; done
fi
curl -fsS -H "$H" "$FB/webApps/$APP/config" | py 'import json,sys;c=json.load(sys.stdin);print("\nRepository variables (GitHub → Settings → Secrets and variables → Actions → Variables):");[print("  FIREBASE_%s=%s" % (k.upper(), c.get(v) or "")) for k,v in [("api_key","apiKey"),("project_id","projectId"),("auth_domain","authDomain"),("app_id","appId")]]'
echo
echo "Last step in the console: Authentication → Sign-in method → Google → Enable, and add your site's domain under Settings → Authorized domains."
