---
sidebar_position: 17
---

# Deploying the multiplayer server

The Socket.IO server from `@webgamekit/multiplayer-server` runs as its own container,
separate from the website. Its image is built in GitHub Actions beside the website's, and the host
only pulls it.

:::note Source files
`Dockerfile.server`, `docker-compose.yml`, `.github/workflows/deploy.yml`,
`packages/multiplayer-server/`
:::

## Automatic deployment

Pushing to `main` runs `.github/workflows/deploy.yml`, which calls the deploy shared by every
project, in [cnotv/gateway](https://github.com/cnotv/gateway). It builds two images with the same tag:

| Image                                       | Built from          |
| ------------------------------------------- | ------------------- |
| `ghcr.io/cnotv/generative-art:<tag>`        | `Dockerfile`        |
| `ghcr.io/cnotv/generative-art:<tag>-server` | `Dockerfile.server` |

Only `docker-compose.yml` travels to the host. It names both images with `${IMAGE_TAG:-latest}`, so
the website and the server always come from the same commit. When the new version does not start, or
the site does not answer, the previous version of both comes back.

`Dockerfile.server` reads nothing outside `packages/multiplayer-server`. It installs with
`--legacy-peer-deps` because the npm in its Node image crashes resolving vitest's optional browser
peers.

The secrets have the same names in every project; gateway's README lists them and the command that
sets them.

## Running it locally

Through compose, exactly as deployed — it listens on 3001:

```bash
docker compose up -d --build multiplayer-server
docker compose logs -f multiplayer-server
```

Or directly, on whichever port suits. The demo view at `/tests/MultiplayerClient`
defaults to `http://localhost:3000`, so mapping to 3000 lets it connect without editing the
field:

```bash
docker build -f Dockerfile.server -t multiplayer-server:local .
docker run --rm -p 3000:3000 multiplayer-server:local
```

Without Docker at all:

```bash
pnpm --filter @webgamekit/multiplayer-server build
PORT=3000 pnpm --filter @webgamekit/multiplayer-server start
```

## Configuration

| Variable   | Default | Meaning                                    |
| ---------- | ------- | ------------------------------------------ |
| `PORT`     | `3000`  | Port the server listens on                 |
| `NODE_ENV` | unset   | Set to `production` by the compose service |

Compose sets `PORT: 3001` so the server does not collide with the website on 3000. The
published port and `PORT` must match — the container maps `3001:3001`, not `3001:3000`.

## Published port

The website's `3000` is published on every interface because the reverse proxy runs on another
machine and cannot reach a loopback only port; restrict it to the proxy at the cloud firewall.
The multiplayer server's `3001` is also published on every interface: the client
takes a server URL as a parameter and the server answers any origin (`cors: { origin: '*' }`), so
a browser may connect to it directly. Binding it to `127.0.0.1:3001` needs a proxy route with
WebSocket upgrade first. Check `ss -tnp | grep ':3001'` and `docker compose logs
multiplayer-server` on the host to see who connects before changing it.

## Operational notes

- The container runs as the unprivileged `node` user.
- The entrypoint handles `SIGTERM`, so `docker stop` returns in about a second rather than
  waiting out Docker's ten second kill timeout. A stop that consistently takes ten seconds
  means the signal handler is no longer wired up.
- `restart: unless-stopped` brings it back after a host reboot or a crash.
- To roll back, run the `Deploy to cloud` workflow by hand with the tag of an earlier image, such as
  `sha-1a2b3c4`. Both containers go back together.

## Verifying a deployment

The server logs its port on startup:

```bash
docker compose logs multiplayer-server   # multiplayer-server listening on port 3001
```

For an end-to-end check, point the demo view at the deployed URL and open it in two tabs:
each tab should appear in the other's player list, and closing one should drop it from the
other's list within a moment.
