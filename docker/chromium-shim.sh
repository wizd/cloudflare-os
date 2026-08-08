#!/bin/sh
# Wrangler looks for google-chrome / chromium on PATH and launches it without
# Docker-friendly flags. This shim forwards to the distro Chromium binary with
# --no-sandbox / --disable-dev-shm-usage so Gadget PDF export works in containers.
exec /usr/bin/chromium \
  --no-sandbox \
  --disable-dev-shm-usage \
  --disable-gpu \
  "$@"
