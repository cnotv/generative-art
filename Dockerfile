ARG NODE_VERSION=20.18.1
FROM node:${NODE_VERSION}-alpine AS build

WORKDIR /usr/src/app

COPY . .

# Vite inlines these at build time, so they have to exist before `pnpm build`, not at run time
ARG VITE_UMAMI_WEBSITE_ID
ARG VITE_SENTRY_DSN
# Not secret: they only name where the maps go. The token is a build secret, never an ARG,
# so it cannot end up in an image layer or in `docker history`.
ARG SENTRY_ORG
ARG SENTRY_PROJECT

RUN npm install -g pnpm@9 && pnpm install

# The plugin deletes the maps after uploading; the find also covers a build without a token,
# so the image ships no .map file either way.
RUN --mount=type=secret,id=sentry_auth_token \
    SENTRY_AUTH_TOKEN="$(cat /run/secrets/sentry_auth_token 2>/dev/null || true)" pnpm build \
    && find dist -name '*.map' -delete

FROM caddy:2-alpine

COPY --from=build /usr/src/app/dist /srv
COPY Caddyfile /etc/caddy/Caddyfile

EXPOSE 3000
