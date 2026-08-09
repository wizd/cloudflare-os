# Self-hosted Cloudflare OS (Gadgets Workshop) for Docker / Coolify.
#
# Runs the same local `wrangler dev` stack as `pnpm run-local`, but listens on
# 0.0.0.0 and persists Durable Object / KV / R2 state under /data/state.
#
# See docs/self-hosting.md for Coolify setup, env vars, and caveats.

FROM node:22.14.0-bookworm-slim

# Chromium powers the local Browser Rendering binding (Gadget PDF export).
# fonts-* keep CJK / emoji from falling back to tofu boxes in exported PDFs.
# BuildKit cache mounts keep apt indexes/packages across Coolify rebuilds so a
# slow Debian mirror is less likely to abort the build mid-download.
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
  rm -f /etc/apt/apt.conf.d/docker-clean \
  && apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates \
    chromium \
    fonts-liberation \
    fonts-noto-cjk \
    fonts-noto-color-emoji

# Wrangler probes these names first on Linux; point them at our Docker-safe shim.
COPY docker/chromium-shim.sh /usr/local/bin/google-chrome
COPY docker/chromium-shim.sh /usr/local/bin/google-chrome-stable
COPY docker/entrypoint.sh /usr/local/bin/cloudflare-os-entrypoint
RUN chmod 755 \
      /usr/local/bin/google-chrome \
      /usr/local/bin/google-chrome-stable \
      /usr/local/bin/cloudflare-os-entrypoint \
  && ln -sf /usr/local/bin/google-chrome /usr/local/bin/chromium-browser

# Soften registry flakes that previously corrupted dual-workerd installs.
ENV CHROME_PATH=/usr/local/bin/google-chrome \
    PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=1 \
    CI=true \
    WRANGLER_SEND_METRICS=false \
    NODE_ENV=production \
    npm_config_fetch_retries=5 \
    npm_config_fetch_retry_mintimeout=20000 \
    npm_config_fetch_retry_maxtimeout=120000 \
    PNPM_NETWORK_CONCURRENCY=8

WORKDIR /app

# packageManager in package.json pins pnpm@11.17.0; corepack installs that exact version.
RUN corepack enable

# Copy lockfiles first for better layer caching, then the rest of the monorepo.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json wrangler.jsonc ./
COPY packages ./packages
COPY scripts ./scripts
COPY run-dev-server.js ./
COPY docker ./docker

RUN --mount=type=cache,target=/root/.local/share/pnpm/store,sharing=locked \
  pnpm install --frozen-lockfile

# Pre-build the pieces `pnpm serve` needs so container start only regenerates
# wrangler.dev.jsonc and boots workerd (gatekeeper one-shot UI builds still run
# at startup for packages that weren't covered, but the heavy vite/tsc work is done).
RUN pnpm --filter @gadgets/typed-storage build \
  && pnpm --filter @gadgets/workshop-frontend exec vite build \
  && node packages/workshop-backend/scripts/build-format-blueprints.mjs \
  && for d in packages/gatekeeper-*; do \
       if [ -d "$d/src/configurator" ]; then \
         node scripts/build-gatekeeper-configurator.mjs "$d" --quiet; \
       fi; \
       if [ -f "$d/build-app.mjs" ]; then \
         (cd "$d" && node build-app.mjs); \
       fi; \
     done

# Durable Object / KV / R2 persistence (mount a volume here in Coolify / Compose).
RUN mkdir -p /data/state
VOLUME ["/data"]

EXPOSE 8787

# First boot can take a few minutes while wrangler bundles every worker.
HEALTHCHECK --interval=30s --timeout=10s --start-period=300s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:8787/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["cloudflare-os-entrypoint"]
# --ip / --persist-to / --no-watch come from the `serve` script in package.json.
CMD ["pnpm", "serve"]
