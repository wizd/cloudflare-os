#!/bin/sh
set -e

# Coolify injects SERVICE_URL_OS_8787 (magic env). Prefer an explicit PUBLIC_BASE_URL,
# otherwise adopt the Coolify-generated public URL so OAuth redirect URIs stay correct.
if [ -z "${PUBLIC_BASE_URL:-}" ]; then
  if [ -n "${SERVICE_URL_OS_8787:-}" ]; then
    export PUBLIC_BASE_URL="$SERVICE_URL_OS_8787"
  elif [ -n "${SERVICE_URL_OS:-}" ]; then
    export PUBLIC_BASE_URL="$SERVICE_URL_OS"
  fi
fi

# Ensure the persist directory exists even if the volume is a fresh mount.
mkdir -p /data/state

exec "$@"
