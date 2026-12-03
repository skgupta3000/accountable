#!/bin/sh
# Screenshot each mockup HTML in this folder to a PNG beside it.
cd "$(dirname "$0")"
for f in "$@"; do
  npx -y playwright@latest screenshot --channel chrome --full-page --viewport-size "1440,900" --wait-for-timeout 1500 \
    "file:///$(pwd -W 2>/dev/null || pwd)/$f" "${f%.html}.png" >/dev/null && echo "shot $f"
done
