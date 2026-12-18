#!/usr/bin/env bash
# Builds playground/lib.rs: the program with a 60 second review window for devnet testing.
set -euo pipefail
cd "$(dirname "$0")/.."
sed 's/pub const REVIEW_WINDOW_SECS: i64 = 7 \* 24 \* 60 \* 60;/pub const REVIEW_WINDOW_SECS: i64 = 60; \/\/ TEST BUILD ONLY/' \
  programs/bounty/src/lib.rs > playground/lib.rs
grep -n "REVIEW_WINDOW_SECS: i64" playground/lib.rs
