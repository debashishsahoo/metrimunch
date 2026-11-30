#!/bin/sh
# Renders the app icons from public/favicon.svg. Run after changing the logo:
#   sh scripts/generate-icons.sh
# Needs rsvg-convert (librsvg). The PNGs are committed, so builds don't need it.
set -eu
cd "$(dirname "$0")/.."
out=public/icons
logo=public/favicon.svg
paper="#F4F7F5"
mkdir -p "$out"

# Plain icons: the logo on transparency.
rsvg-convert -w 192 -h 192 "$logo" -o "$out/icon-192.png"
rsvg-convert -w 512 -h 512 "$logo" -o "$out/icon-512.png"

# Maskable (Android crops to a circle or squircle): logo inside the central
# 80% safe zone, on a solid background. Apple's home-screen icon is the same
# idea with a little less padding, since iOS only rounds the corners.
padded() {
  scale=$1
  offset=$(awk "BEGIN { print (32 - 32 * $scale) / 2 }")
  logo_body=$(sed 's/<svg[^>]*>//; s/<\/svg>//' "$logo")
  printf '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="%s"/><g transform="translate(%s %s) scale(%s)">%s</g></svg>' \
    "$paper" "$offset" "$offset" "$scale" "$logo_body"
}
padded 0.62 | rsvg-convert -w 512 -h 512 -o "$out/maskable-512.png"
padded 0.74 | rsvg-convert -w 180 -h 180 -o "$out/apple-touch-icon.png"
echo "Icons written to $out"
