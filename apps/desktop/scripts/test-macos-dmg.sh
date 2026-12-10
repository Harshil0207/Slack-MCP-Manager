#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 || ! -f "$1" ]]; then
  echo "Expected exactly one release DMG" >&2
  exit 1
fi
image=$1
hdiutil verify "$image"

work=$(mktemp -d)
mount="$work/volume"
mkdir "$mount"
hdiutil attach -nobrowse -readonly -mountpoint "$mount" "$image"
trap 'hdiutil detach "$mount"' EXIT
app_name='Multi-Workspace Slack MCP Manager'
app="$work/$app_name.app"
ditto "$mount/$app_name.app" "$app"

if [[ ${GITHUB_REF_TYPE:-} == tag ]]; then
  : "${APPLE_TEAM_ID:?Missing APPLE_TEAM_ID}"
  [[ "$APPLE_TEAM_ID" =~ ^[A-Z0-9]{10}$ ]]
  requirement="anchor apple generic and certificate leaf[field.1.2.840.113635.100.6.1.13] exists and certificate leaf[subject.OU] = \"$APPLE_TEAM_ID\""
  codesign --verify --strict -R="$requirement" "$image"
  codesign --verify --deep --strict "$app"
  codesign --verify --strict -R="$requirement" "$app"
  spctl --assess --type open --context context:primary-signature --verbose=2 "$image"
  spctl --assess --type execute --verbose=2 "$app"
fi

SMOKE_TEST=1 SMOKE_OUTPUT="$work/smoke.txt" "$app/Contents/MacOS/$app_name"
grep -Fx 'SMOKE_OK' "$work/smoke.txt"
