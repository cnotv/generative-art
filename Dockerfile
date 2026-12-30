ARG NODE_VERSION=20.18.1
FROM node:${NODE_VERSION}-alpine AS build

WORKDIR /usr/src/app

COPY . .

# Vite inlines these at build time, so they have to exist before `pnpm build`, not at run time
ARG VITE_UMAMI_WEBSITE_ID
ARG VITE_SENTRY_DSN
# Sentry release name, the git sha; Vite inlines it so errors match the uploaded maps
ARG VITE_SENTRY_RELEASE

RUN npm install -g pnpm@9 && pnpm install

# Org, project and token are build secrets, never ARGs, so none can end up in an image layer.
# Any missing one skips the upload. The plugin deletes the maps after uploading; the find also
# covers a skipped upload, so the image ships no .map file either way.
# Bundling with source maps needs more than the 2 GB heap Node 20 allows itself by default.
RUN --mount=type=secret,id=sentry_auth_token \
    --mount=type=secret,id=sentry_org \
    --mount=type=secret,id=sentry_project \
    SENTRY_AUTH_TOKEN="$(cat /run/secrets/sentry_auth_token 2>/dev/null || true)" \
    SENTRY_ORG="$(cat /run/secrets/sentry_org 2>/dev/null || true)" \
    SENTRY_PROJECT="$(cat /run/secrets/sentry_project 2>/dev/null || true)" \
    NODE_OPTIONS=--max-old-space-size=4096 \
    pnpm build \
    && find dist -name '*.map' -delete

FROM caddy:2-alpine

COPY --from=build /usr/src/app/dist /srv
COPY Caddyfile /etc/caddy/Caddyfile

EXPOSE 3000
