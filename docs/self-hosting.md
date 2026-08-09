# Self-hosting Cloudflare OS (Docker / Coolify)

Official Cloudflare deployments go through [os.cloudflare.app/deploy](https://os.cloudflare.app/deploy).
This document covers running the **same codebase on your own server** with Docker — the path Coolify, plain Docker Compose, and similar PaaS tools use.

> **How it works.** Cloudflare OS needs Durable Objects, KV, R2, and Worker Loaders.
> Standalone `workerd` does not implement the KV/R2 simulators; `wrangler dev` (Miniflare) does.
> Self-hosting therefore containers the `pnpm run-local` stack: one process runs the router,
> workshop-backend, and every gatekeeper Worker under `wrangler dev`, persists state under
> `/data/state`, and serves the built frontend on port **8787**.

This is an **early-access** self-hosting path. It is suitable for personal / small-team use.
Expect higher memory use than a Cloudflare-deployed instance, and read the [security caveats](#security-caveats) below.

## Requirements

| Resource | Recommendation |
| --- | --- |
| CPU | 2+ cores (image build is heavy) |
| RAM | **4 GB+** for the running container (15 gatekeeper workers + Chromium) |
| Disk | 10 GB+ for the image; separate volume for `/data` |
| Node (local builds only) | 22.14.x |
| pnpm | 11.17.x (via Corepack) |

## Quick start (Docker Compose)

```bash
git clone https://github.com/cloudflare/cloudflare-os.git
cd cloudflare-os

cp .env.example .env
# Edit PUBLIC_BASE_URL if you are not using http://localhost:8787

docker compose up -d --build
```

Open [http://localhost:8787](http://localhost:8787).

1. Sign up with username **`admin`** (or whatever you put in `ADMINS`) and a password.
2. Open **AI Providers** / onboarding and paste an Anthropic, OpenAI, Google, or Ollama key.
3. Start chatting / building gadgets.

Data lives in the Docker volume `os-data` mounted at `/data`.

```bash
docker compose logs -f os     # follow logs
docker compose down           # stop (keeps the volume)
docker compose down -v        # stop and DELETE all user data
```

## Deploy on Coolify

### Option A — Docker Compose build pack (recommended)

1. In Coolify: **New Resource → Docker Compose**.
2. Connect this Git repository; Compose file path: `docker-compose.yaml`.
3. Coolify reads `SERVICE_URL_OS_8787` and assigns a public URL (and Traefik route to port 8787).
4. Optionally set a custom domain on the `os` service; then set `PUBLIC_BASE_URL` to that
   `https://…` origin (no trailing slash) in **Environment Variables**.
5. Ensure the persistent volume for `/data` is retained across deploys (the Compose file already
   declares `os-data`).
6. Deploy. First boot can take several minutes (healthcheck `start_period` is 300s).

The image entrypoint copies `SERVICE_URL_OS_8787` → `PUBLIC_BASE_URL` when the latter is empty,
so a default Coolify wildcard domain works without extra env vars. **Custom domains and HTTPS**
should set `PUBLIC_BASE_URL` explicitly so OAuth redirect URIs match.

### Option B — Dockerfile build pack

1. **New Resource → Application → Dockerfile**.
2. Dockerfile location: `Dockerfile`; port: **8787**.
3. Add a persistent storage mount: host/volume path → container `/data`.
4. Set environment variables from the [table below](#environment-variables) (`PUBLIC_BASE_URL` is required for any non-localhost access).
5. Raise the healthcheck start period to at least **300 seconds**.
6. Deploy.

WebSockets (`/api` Cap'n Web RPC) must pass through the proxy. Coolify's Traefik does this by
default; if you terminate TLS elsewhere, forward `Host` and the WebSocket upgrade headers.

## Environment variables

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `PUBLIC_BASE_URL` | Yes for public access | entrypoint ← `SERVICE_URL_OS_8787` | Public origin (`https://os.example.com`). Seeds every gatekeeper `BASE_URL` and the Context Library `sharingDomain`. |
| `ADMINS` | No | `admin` | Comma-separated (or JSON array) account ids allowed to use `/admin` after signup. Use emails when email-code signup or OAuth is enabled (e.g. `you@hseri.com`). |
| `PORT` | No | `8787` | Host port mapping for plain Compose only. |
| `AUTH_GATEKEEPERS` | No | _(unset)_ | Comma-separated vendor ids enabled for "Continue with …" sign-in (`github`, `google`, `cloudflare`, …). See [oauth-signin.md](oauth-signin.md). |
| `DISABLE_PASSWORD_AUTH` | No | unset / password on | Set `true` only together with a non-empty `AUTH_GATEKEEPERS`. |
| `SIGNUP_EMAIL_DOMAINS` | No | _(unset)_ | Comma-separated domains allowed for **new** accounts (`hseri.com,hseri.cn`). Exact match; existing users can always sign in. |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` / `EMAIL_FROM` | For email-code signup | — | Enables 6-digit email verification signup. Prefer secrets for `SMTP_PASS`. See [oauth-signin.md](oauth-signin.md). |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | For GitHub connector / login | — | Injected into `gatekeeper-github`. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | For Google | — | Injected into `gatekeeper-google`. |
| `CLOUDFLARE_OAUTH_CLIENT_ID` / `CLOUDFLARE_OAUTH_CLIENT_SECRET` | For Cloudflare | — | Injected into `gatekeeper-cloudflare`. |
| Other `*_CLIENT_ID` / `*_CLIENT_SECRET` | Per connector | — | See each `packages/gatekeeper-*/README.md`. |
| `CF_AI_GATEWAY*` | No | — | Optional platform AI Gateway mode; see [public-server.md](public-server.md). |
| `DEFAULT_LLM_BASE_URL` | With `DEFAULT_LLM_MODEL` | — | OpenAI-compatible API root (usually ends in `/v1`) for a deployment-wide built-in model. |
| `DEFAULT_LLM_MODEL` | With `DEFAULT_LLM_BASE_URL` | — | Model id sent to the endpoint (also the built-in model id shown to users). |
| `DEFAULT_LLM_MODEL_NAME` | No | `DEFAULT_LLM_MODEL` | Display name in the model picker. |
| `DEFAULT_LLM_API_KEY` | No | _(empty)_ | Optional bearer token; leave empty to send no `Authorization` header. |
| `DEFAULT_LLM_CONTEXT_WINDOW` | No | `128000` | Context window in tokens (used for agent compaction budgeting). |
| `DEFAULT_LLM_MAX_TOKENS` | No | `4096` | Response token cap. |

### Built-in default LLM

Set `DEFAULT_LLM_BASE_URL` + `DEFAULT_LLM_MODEL` to offer every user a shared model against your
private OpenAI-compatible endpoint (vLLM, SGLang, one-api, LiteLLM, Ollama's `/v1`, …) without
pasting a key. It appears as a non-deletable **built-in** entry in AI Providers.

This path is always routed **direct** to your base URL — it never goes through Cloudflare AI
Gateway. Classic BYOK (users paste their own Anthropic / OpenAI / Google / Ollama /
openai-compatible keys in the UI) still works alongside it; those keys remain stored in each
user's Durable Object.

Without `DEFAULT_LLM_*`, LLM API keys for Anthropic / OpenAI / Google / Ollama are **not** env
vars — each user pastes them in the UI.

## OAuth redirect URIs

When `PUBLIC_BASE_URL=https://os.example.com`, register each enabled connector with:

| Provider | Redirect URI |
| --- | --- |
| GitHub | `https://os.example.com/gatekeeper/github/oauth` |
| Google | `https://os.example.com/gatekeeper/google/oauth` |
| Cloudflare | `https://os.example.com/gatekeeper/cloudflare/oauth` |
| _(others)_ | `https://os.example.com/gatekeeper/<short-name>/oauth` |

Changing `PUBLIC_BASE_URL` later also changes the Context Library `sharingDomain`. Existing
context collections keyed on the old domain will not automatically migrate — treat the public
URL as stable once you have real data.

## Persistence and backups

| Path | Contents |
| --- | --- |
| `/data/state` | Miniflare persistence for Durable Objects (SQLite), KV (`BLUEPRINTS`, `AVATARS`, gatekeeper KV), and R2 (`BLUEPRINT_CONTENT`). **This is your user data.** |

Backup example:

```bash
docker compose stop os
docker run --rm -v cloudflare-os_os-data:/data -v "$PWD:/backup" alpine \
  tar czf /backup/cloudflare-os-data-$(date +%F).tar.gz -C /data .
docker compose start os
```

(Adjust the volume name with `docker volume ls | grep os-data`.)

## Upgrades

```bash
git pull
docker compose up -d --build
```

The `/data` volume is reused. Major upstream changes that alter Durable Object schemas may still
require a migration note from upstream — watch release notes.

## What works / what does not

| Feature | Self-hosted |
| --- | --- |
| Username / password auth | Yes |
| Agent chat with BYOK (paste provider key in UI) | Yes |
| Built-in default LLM (`DEFAULT_LLM_*` OpenAI-compatible endpoint) | Yes |
| Gadgets, blueprints, sharing (same instance) | Yes |
| Gatekeepers (GitHub, Google, …) | Yes, after OAuth app setup |
| Context Library + Scheduler (auto-provisioned) | Yes |
| Gadget PDF export | Yes (Chromium in the image) |
| `webFetch` HTML→Markdown via Workers AI | Needs Cloudflare login + `--use-workers-ai-binding` (not enabled in the default image CMD) |
| Platform AI Gateway / Cloudflare usage limits | Optional; needs CF account env vars |
| Cloudflare Access login | Optional; not the default |

## Security caveats

1. **This is `wrangler dev` in production clothing.** Local Miniflare relaxes some production
   network restrictions (notably, `global_fetch_strictly_public` is not enforced the same way as
   on Cloudflare). Do not expose a self-hosted instance to untrusted users without additional
   network controls.
2. **All Workers share one container.** A bug or resource spike in one gatekeeper affects the
   whole instance. Prefer Cloudflare-hosted deploy for multi-tenant / high-trust boundaries.
3. **Keep `/data` private and backed up.** It contains user credentials hashes, API tokens stored
   for BYOK models, and gadget contents.
4. **Put TLS in front** (Coolify / Caddy / Traefik). The container itself speaks HTTP on 8787.

## Troubleshooting

| Symptom | Things to check |
| --- | --- |
| Coolify shows unhealthy / 502 | Wait for first-boot bundle (up to ~5 minutes). `docker compose logs os`. |
| Page loads, WebSocket / RPC fails | Proxy must allow WebSocket upgrades on `/api`. |
| OAuth returns to localhost | Set `PUBLIC_BASE_URL` to the real `https://` origin and re-register redirect URIs. |
| PDF export fails | Image includes Chromium + a `--no-sandbox` shim; ensure `shm_size` ≥ 256MB (Compose sets 1GB). |
| Out of memory | Raise container memory to 4GB+; Chromium + many Workers is heavy. |
| Lost data after recreate | Confirm the `/data` volume was not removed (`docker compose down -v` deletes it). |

## Related docs

* [public-server.md](public-server.md) — public multi-user mode, AI Gateway, billing flags
* [oauth-signin.md](oauth-signin.md) — authentication gatekeepers
* Root [README.md](../README.md) — product overview and Cloudflare-hosted deploy
