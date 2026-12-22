#!/bin/sh
# The unit test validates the provider definition with SillyTavern's own
# registerCustomProvider(). This fetches the few client modules it needs from
# SillyTavern/SillyTavern (staging) at a pinned commit into vendor/sillytavern.
set -eu
ST_COMMIT=12e58a3fd5f579641bcdbfd78e8de0c3cf07cee0
cd "$(dirname "$0")/.."
if [ ! -d vendor/sillytavern/.git ]; then
  rm -rf vendor/sillytavern
  git clone -q --filter=blob:none --no-checkout --depth 1 -b staging https://github.com/SillyTavern/SillyTavern.git vendor/sillytavern
fi
git -C vendor/sillytavern fetch -q --depth 1 origin "$ST_COMMIT"
git -C vendor/sillytavern sparse-checkout set --no-cone \
  /public/scripts/custom-providers.js /public/scripts/custom-connection.js \
  /public/scripts/events.js /public/lib/eventemitter.js
git -C vendor/sillytavern checkout -q "$ST_COMMIT"
