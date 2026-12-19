#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist
git archive --format=zip --prefix=gym-up/ -o dist/gym-up-source.zip HEAD
printf 'Packaged the committed source at dist/gym-up-source.zip\n'
