#!/bin/sh
# Sets the same version in sw.js and index.html so phones pick up the new app automatically.
# Usage: tools/bump-version.sh tn-2027-01-something
set -e
V="$1"; [ -n "$V" ] || { echo "Usage: $0 <version>"; exit 1; }
cd "$(dirname "$0")/.."
sed -i "s/^const VERSION = '[^']*';/const VERSION = '$V';/" sw.js
sed -i "s/^const APP_VERSION='[^']*';/const APP_VERSION='$V';/" index.html
grep -n "VERSION = '\|APP_VERSION='" sw.js index.html
