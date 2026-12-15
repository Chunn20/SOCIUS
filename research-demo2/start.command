#!/bin/zsh
set -e
cd "$(dirname "$0")/.."
exec python3 -B research-demo2/serve.py "$@"
