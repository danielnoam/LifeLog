#!/usr/bin/env bash
# Signs out/LifeLog.exe, the portable Windows app, for its own updater
# (src-tauri/src/portable.rs), checked against the same key as the
# installer's signature. keel-desktop.yml runs it (steps.desktopFiles in
# keel.config.json) once the build's files are in out/. Without the key
# there's no latest.json and the app sends you to the release page.
set -euo pipefail

if [ ! -f out/LifeLog.exe ]; then echo "No portable app in this build"; exit 0; fi
if [ -z "${TAURI_SIGNING_PRIVATE_KEY:-}" ] || [ -z "${PUBKEY:-}" ]; then echo "No updater key, so no signature"; exit 0; fi
npx tauri signer sign out/LifeLog.exe
ls out/LifeLog.exe.sig
