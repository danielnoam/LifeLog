#!/usr/bin/env bash
# keel: signs the release APK Gradle built, as <file>.apk (keel.config.json).
#
# Android installs an update only over an app signed with the same key, so the
# key has to be the same one every time: it comes from two repository secrets,
# ANDROID_KEYSTORE_B64 (the .jks, base64) and ANDROID_KEYSTORE_PASSWORD. Its
# alias is keel.config.json's keyAlias (the app's name in lowercase unless
# set) and its password is the store's.
#
# Without the secrets it still signs, with a throwaway key made on the spot,
# so the APK installs and can be tried, and reports signed=false, which is
# what keeps the workflow from publishing it as a release. A published
# throwaway-signed APK would be the one every later update refuses to install
# over.
#
# With perCpuApks in keel.config.json it also makes <file>-<abi>.apk for each
# CPU type: the same APK with only that type's native libraries.
set -euo pipefail

ask() { node "$(dirname "$0")/app-config.js" "$1"; }
NAME="$(ask name)"
FILE="$(ask file)"
ALIAS="$(ask keyAlias)"
PER_CPU="$(ask perCpuApks)"

BT="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
IN=android/app/build/outputs/apk/release/app-release-unsigned.apk
KS="$RUNNER_TEMP/app.jks"
trap 'rm -f "$KS"' EXIT

if [ -n "${KEYSTORE_B64:-}" ] && [ -n "${KEYSTORE_PASSWORD:-}" ]; then
  printf '%s' "$KEYSTORE_B64" | base64 -d > "$KS"
  export KS_PASS="$KEYSTORE_PASSWORD"
  # Another app's keystore uploaded by mistake would otherwise fail later,
  # inside apksigner, with a vaguer error.
  if ! keytool -list -keystore "$KS" -storepass:env KS_PASS -alias "$ALIAS" >/dev/null 2>&1; then
    ALIASES="$(keytool -list -keystore "$KS" -storepass:env KS_PASS 2>/dev/null | awk -F, '/PrivateKeyEntry/ {print $1}' | paste -sd, - || true)"
    echo "::error title=Wrong signing key::ANDROID_KEYSTORE_B64 has no key under the alias \"$ALIAS\" (it has: ${ALIASES:-none, or the password is wrong}). Set the right keystore as the secret, or keyAlias in keel.config.json."
    exit 1
  fi
  echo "signed=true" >> "$GITHUB_OUTPUT"
else
  echo "::warning title=Unsigned build::No ANDROID_KEYSTORE_B64 / ANDROID_KEYSTORE_PASSWORD secrets, so this APK is signed with a throwaway key. It installs, but a later build won't install over it, and no release is published until the secrets are set."
  rm -f "$KS"
  export KS_PASS="throwaway-$RANDOM$RANDOM"
  keytool -genkeypair -keystore "$KS" -alias "$ALIAS" -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$KS_PASS" -keypass "$KS_PASS" -dname "CN=$NAME (throwaway)" >/dev/null
  echo "signed=false" >> "$GITHUB_OUTPUT"
fi

sign() {
  "$BT/zipalign" -p -f 4 "$1" "$RUNNER_TEMP/aligned.apk"
  "$BT/apksigner" sign --ks "$KS" --ks-key-alias "$ALIAS" \
    --ks-pass env:KS_PASS --key-pass env:KS_PASS \
    --out "$2" "$RUNNER_TEMP/aligned.apk"
}
sign "$IN" "$FILE.apk"
"$BT/apksigner" verify --print-certs "$FILE.apk" | head -3

if [ "$PER_CPU" = true ]; then
  ABIS="$(unzip -Z1 "$IN" 'lib/*' | cut -d/ -f2 | sort -u)"
  for ABI in $ABIS; do
    cp "$IN" "$RUNNER_TEMP/one.apk"
    for OTHER in $ABIS; do
      [ "$OTHER" = "$ABI" ] || zip -q -d "$RUNNER_TEMP/one.apk" "lib/$OTHER/*"
    done
    sign "$RUNNER_TEMP/one.apk" "$FILE-$ABI.apk"
  done
fi
ls -l "$FILE"*.apk
