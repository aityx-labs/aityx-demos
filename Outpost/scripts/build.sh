#!/usr/bin/env bash
# Builds the app's web build, outpost_app/build/web/, the way the index
# server serves it (Index/bin/server.dart, at /demos/outpost/ on port 8800).
# Outpost is a static page (HTML, CSS and plain JavaScript, no Flutter and no
# packages): the build is a copy of outpost_app/web/, checked to be made for
# its path (<base href="/demos/outpost/">), so a build is a second.
# Run by the repository's build-all.sh and start-all.sh, or by hand:
# `bash scripts/build.sh`. Targets: web (the default) and all, the same thing.
#
# The build carries the version, X.Y.Z (scripts/version.sh: X and Y from
# version.X.txt and version.Y.txt, Z the build time): it takes the place of
# __OUTPOST_VERSION__ in the build's index.html: the page shows it at the
# end of the City rules tab, and loads its scripts as outpost.js?v=X.Y.Z, so
# a new page never runs a cached copy of an older build's script.
#
# The build is redone only when it's missing or older than its sources (the
# page or the version files), so a start after no change copies nothing.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
app="$root/outpost_app"
src="$app/web"
out="$app/build/web"
base_href=/demos/outpost/

# stale <target> <source>...: whether the target is missing or older than any
# file under the sources.
stale() {
  local target="$1"
  shift
  [[ -e "$target" ]] || return 0
  [[ -n "$(find "$@" -newer "$target" -print 2>/dev/null | head -1)" ]]
}

build_web() {
  if ! grep -q "<base href=\"$base_href\">" "$src/index.html"; then
    echo "error: $src/index.html has no <base href=\"$base_href\">" >&2
    exit 1
  fi
  if ! grep -q '__OUTPOST_VERSION__' "$src/index.html"; then
    echo "error: $src/index.html has no __OUTPOST_VERSION__ for the version" >&2
    exit 1
  fi
  if stale "$out/index.html" "$src" "$root/version.X.txt" "$root/version.Y.txt"; then
    echo "build: web (outpost_app/build/web is missing or older than outpost_app/web or the version)"
    # shellcheck source=version.sh
    source "$root/scripts/version.sh"
    rm -rf "$out"
    mkdir -p "$out"
    cp -R "$src/." "$out/"
    # The version into the page; written last, so index.html is newer than
    # every source and the next start finds the build up to date.
    sed "s/__OUTPOST_VERSION__/$VERSION/g" "$src/index.html" >"$out/index.html"
    echo "build: version $VERSION"
  else
    echo "build: web is up to date"
  fi
}

[[ $# -gt 0 ]] || set -- web
for target in "$@"; do
  case "$target" in
    web | all) build_web ;;
    *)
      echo "error: unknown target '$target' (web, all)" >&2
      exit 2
      ;;
  esac
done
