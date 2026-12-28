#!/usr/bin/env bash
# Thin wrapper kept for convenience; the build logic lives in build.ts
# (cross-platform). Equivalent to: bun run build:bible-edit (from repo root)
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
exec bun build.ts "$@"
