#!/bin/sh
# @janhq/extension-api and @janhq/extension-runtime are not on npm. Jan's own
# sample builds against them as workspace packages, so this fetches the two
# folders from janhq/jan at a pinned commit into vendor/jan (gitignored).
set -eu
JAN_COMMIT=49a84bdeaebdfc0f36c00f252eb638f516a48432
cd "$(dirname "$0")/.."
if [ -d vendor/jan/.git ]; then
  git -C vendor/jan fetch -q --depth 1 origin "$JAN_COMMIT"
else
  rm -rf vendor/jan
  git clone -q --filter=blob:none --no-checkout --depth 1 https://github.com/janhq/jan.git vendor/jan
  git -C vendor/jan fetch -q --depth 1 origin "$JAN_COMMIT"
fi
git -C vendor/jan sparse-checkout set packages/extension-api packages/extension-runtime
git -C vendor/jan checkout -q "$JAN_COMMIT"
