#!/usr/bin/env bash
# keel: puts a pull request's build on the pre-release test-<branch>.
#
#   bash tools/test-build.sh create App.apk     # android.yml
#   bash tools/test-build.sh attach App.ipa     # ios.yml
#   bash tools/test-build.sh desktop out/*      # desktop.yml
#
# Only an open pull request labelled for that platform gets one: `test`
# (keel.config.json's test says which platforms that is), test-android,
# test-ios, test-desktop, or test-linux (Linux and Windows). `create` remakes
# the pre-release (and its tag) at the pushed commit on every push; the others
# wait for the one at this commit and add their files, or make it when no APK
# is coming. A pre-release is never GitHub's "latest", so the app's updater,
# which reads releases/latest, never offers it. The notes start with four
# lines the app reads: version, branch, commit, pr. test-builds.yml builds it
# when the label goes on and removes it when the label comes off, the pull
# request closes or the branch goes.
# Needs GH_TOKEN, V (the app version), GITHUB_SHA, GITHUB_REF_NAME and
# GITHUB_REPOSITORY.
set -euo pipefail
MODE="$1"
shift
FILES=("$@")
ask() { node "$(dirname "$0")/app-config.js" "$1"; }
APP="$(ask file)"
PLAIN=" $(ask test) "
TITLE_WORDS="$(ask testTitle)"

BRANCH="${GITHUB_REF_NAME:?}"
TAG="test-$(printf '%s' "$BRANCH" | tr -c 'A-Za-z0-9._-' '-')"
PR="$(gh pr list --head "$BRANCH" --state open --json number,title,labels --jq '.[:1][] | "\(.number)\t\([.labels[].name] | join(","))\t\(.title)"' 2>/dev/null || true)"
if [ -z "$PR" ]; then
  echo "$BRANCH has no open pull request, so no test build"
  exit 0
fi
NUMBER="${PR%%	*}"
REST="${PR#*	}"
LABELS=",${REST%%	*},"
TITLE="${REST#*	}"

# wants <platform>: its own label, or `test` when that covers it.
wants() {
  case "$LABELS" in *,"test-$1",*) return 0 ;; esac
  case "$LABELS" in *,test,*) case "$PLAIN" in *" $1 "*) return 0 ;; esac ;; esac
  return 1
}
APK=false; IPA=false; DESKTOP=false; LINUX=false
if wants android; then APK=true; fi
if wants ios; then IPA=true; fi
if wants desktop; then DESKTOP=true; fi
if wants linux; then DESKTOP=true; LINUX=true; fi
# The title is read as text, never run.
if [ -n "$TITLE_WORDS" ]; then
  case "$(printf '%s' "$TITLE" | tr '[:upper:]' '[:lower:]')" in *"$(printf '%s' "$TITLE_WORDS" | tr '[:upper:]' '[:lower:]')"*) APK=true ;; esac
fi

publish() {
  gh release delete "$TAG" --yes --cleanup-tag >/dev/null 2>&1 || true
  {
    echo "version: ${V:?}"
    echo "branch: $BRANCH"
    echo "commit: $GITHUB_SHA"
    echo "pr: $NUMBER"
    echo
    echo "A test build of pull request #$NUMBER, built from \`$BRANCH\` at $GITHUB_SHA. It isn't a release: the app's update check never offers it."
    if [ "$APK" = true ]; then
      echo
      ask testNote
    fi
    if [ "$IPA" = true ]; then
      echo
      if [ "$APK" = true ]; then echo "**iPhone:** $APP.ipa is added a few minutes later, unsigned; install it with AltStore or SideStore."
      else echo "**iPhone:** $APP.ipa is unsigned; install it with AltStore or SideStore."; fi
    fi
    if [ "$DESKTOP" = true ]; then
      echo
      echo "**Computer:** $(ask testNoteDesktop)"
    fi
  } > test-notes.md
  gh release create "$TAG" "${FILES[@]}" --prerelease --target "$GITHUB_SHA" --title "Test: $TITLE" --notes-file test-notes.md
  echo "published $TAG for #$NUMBER at $GITHUB_SHA"
}

# Adds the files to the pre-release another workflow makes at this commit.
# The version too: built again after a release (rebuild-test-builds.js), the
# commit is the same and the old pre-release is about to go.
attach() {
  for i in $(seq 1 40); do
    if [ "$(gh release view "$TAG" --json targetCommitish,body --jq '.targetCommitish + " " + (.body | split("\n")[0] | rtrimstr("\r"))' 2>/dev/null || true)" = "$GITHUB_SHA version: ${V:?}" ]; then
      gh release upload "$TAG" "${FILES[@]}" --clobber
      echo "attached ${FILES[*]} to $TAG"
      exit 0
    fi
    sleep 30
  done
  echo "No $TAG pre-release of $V at $GITHUB_SHA after 20 minutes (did the build that makes it publish one?)"
  exit 1
}

case "$MODE" in
  create)
    if [ "$APK" != true ]; then echo "#$NUMBER isn't labelled for an APK, so no APK test build"; exit 0; fi
    # test-split adds the APK per CPU type a release has, to try the
    # updater's pick of the phone's own before a release does.
    if [ "$(ask perCpuApks)" = true ]; then
      case "$LABELS" in *,test-split,*) FILES+=("$APP"-*.apk) ;; esac
    fi
    publish
    ;;
  attach)
    if [ "$IPA" != true ]; then echo "#$NUMBER isn't labelled for an IPA, so no IPA test build"; exit 0; fi
    if [ "$APK" != true ]; then publish; exit 0; fi
    attach
    ;;
  desktop)
    if [ "$DESKTOP" != true ]; then echo "#$NUMBER isn't labelled for a computer, so no desktop test build"; exit 0; fi
    # With no APK or IPA coming, one desktop job makes the pre-release: the
    # Linux one when Linux is built too (Windows then waits for it, so the two
    # never remake it over each other), else the Windows one.
    if [ "$APK" != true ] && [ "$IPA" != true ]; then
      if [ "$LINUX" != true ] || [[ "${FILES[*]}" == *.AppImage* ]]; then publish; exit 0; fi
    fi
    attach
    ;;
  *)
    echo "usage: test-build.sh create|attach|desktop <file>..."
    exit 2
    ;;
esac
