#!/usr/bin/env bash
# keel: signs the iOS app ad hoc before it's zipped into the .ipa.
#
#   bash tools/sign-ipa.sh Payload/App.app
#
# The signature is what carries the entitlements: without one, the App Group
# that extensions (widgets, the share sheet) read the app's data through
# wouldn't exist once AltStore or SideStore sign it for real. Which file each
# part gets is keel.config.json's iosEntitlements. Inside out: frameworks,
# extensions, the app.
set -euo pipefail

APP_DIR="$1"
ask() { node "$(dirname "$0")/app-config.js" "$1"; }

if [ -d "$APP_DIR/Frameworks" ]; then
  find "$APP_DIR/Frameworks" -maxdepth 1 -name "*.framework" -exec codesign --force --sign - {} \;
fi

sign() { # <path> <name in iosEntitlements>
  local ent
  ent="$(ask "iosEntitlements.$2")"
  if [ -z "$ent" ]; then codesign --force --sign - "$1"; return; fi
  codesign --force --sign - --entitlements "$ent" "$1"
  if grep -q application-groups "$ent"; then
    codesign -d --entitlements - "$1" 2>&1 | grep application-groups > /dev/null || { echo "$2 lost its App Group"; exit 1; }
  fi
}

# One that's named but wasn't built would ship without its widgets.
for NAME in $(ask iosEntitlements); do
  [ "$NAME" = App ] || [ -d "$APP_DIR/PlugIns/$NAME.appex" ] || { echo "no $NAME.appex in the app"; exit 1; }
done
for EXT in "$APP_DIR"/PlugIns/*.appex; do
  [ -d "$EXT" ] || continue
  NAME="$(basename "$EXT" .appex)"
  [ -n "$(ask "iosEntitlements.$NAME")" ] || { echo "keel.config.json's iosEntitlements has none for $NAME"; exit 1; }
  sign "$EXT" "$NAME"
done
sign "$APP_DIR" App
