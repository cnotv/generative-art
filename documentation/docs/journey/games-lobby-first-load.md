---
sidebar_position: 99
---

# Games Lobby: First Load, NO_FCP and the 5 MB Entry Chunk

Two findings from [cnotv/games-lobby](https://github.com/cnotv/games-lobby), the site cut out of this repository. Both come from one symptom: the lobby sat blank for seconds on a slow machine, and on CI that sometimes failed the build. The fixes are in games-lobby pull requests 97 and 99. Neither is visible from the code alone.

## A blank page fails Lighthouse with NO_FCP

The `lighthouse` job failed now and then with `NO_FCP`, "the page did not paint any content". On a push to `main` that also skipped the image build and the deploy.

### What the logs showed

| Observation                                                       | What it rules out or points to                                      |
| ----------------------------------------------------------------- | ------------------------------------------------------------------- |
| It was always Run #1 of 3, in all four failed jobs                | A cold start, not a broken page: runs 2 and 3 never got a turn      |
| The navigation failed exactly 30 s after it started               | That is `maxWaitForFcp`; nothing at all had painted by then         |
| In passing jobs Run #1 was also the slowest, 22 to 83 s against about 14 s for runs 2 and 3 | The same cold start, just under the limit                |
| The report listed no request outside localhost                    | Not the network, not fonts, not a third party                       |
| Locally the page painted in 0.5 to 1.4 s                          | The page is fine on a fast machine; the runner is slow, not the app |

### The model

The page was an empty root element. Nothing can paint until the entry bundle has been downloaded, parsed and run, and only then does Vue draw anything. On a shared runner, with a cold Chrome, that sequence sometimes outlasts Lighthouse's wait. The lobby is not special here: any client rendered app has a blank interval, and it is as long as the slowest machine makes it.

```mermaid
sequenceDiagram
    participant Chrome
    participant HTML as index.html
    participant Bundle as Entry bundle
    participant Vue

    Chrome->>HTML: request
    HTML-->>Chrome: empty root element
    Note over Chrome: nothing to paint yet
    Chrome->>Bundle: download, parse, run
    Bundle->>Vue: mount
    Vue-->>Chrome: first content
    Note over Chrome: Lighthouse gave up after 30 s on its first run
```

Blocking every script reproduces it on any machine, every time. That is the test worth keeping: it turns an occasional CI flake into a deterministic check.

### The fix, and a trap in it

Put something paintable in the HTML itself, so first paint no longer depends on any script. The games-lobby page carries the same CSS cube as `LoaderCube.vue` here, plus a line of text. Vue replaces it when it mounts, and every route page is generated from this file, so each one gets it.

The text is not decoration. First contentful paint counts text, images, canvas and SVG. It does not count a background colour or a border, so a cube built from bordered faces would still leave Lighthouse with nothing to measure. This follows from the definition of the metric; the cube alone was not measured on its own.

A related trap sits in the lobby view: it fades in from an opacity of 0.01 instead of 0, because a fully transparent page paints nothing and Lighthouse reports the same error.

A retry around the Lighthouse step was the first attempt and was dropped. It hid the flake without explaining it, and once first paint stopped depending on scripts there was nothing left to retry.

## Why the entry chunk was 5 MB

Fixing first paint left the real cost: the lobby route was already lazy, yet every visitor downloaded a single 5 MB entry file before anything rendered. Rendering the lobby itself needed about 160 KB more.

### What was in it

| Package                          | Size in the entry | Why it was there                                         |
| -------------------------------- | ----------------- | -------------------------------------------------------- |
| `@dimforge/rapier3d-compat`      | 2.2 MB            | Physics engine with its WASM inlined, pulled in by the 3D package |
| `three`                          | 1.9 MB            | Same route in                                            |
| `lucide-vue-next`                | 1.4 MB            | The whole icon set, although icons are imported by name  |
| `radix-vue`, Sentry, vue-flow, Strudel | about 2 MB  | Eager panels, and Sentry replay                          |

### Three causes, one model

The entry chunk is everything reachable from `main.ts` through static imports. A dynamic import starts a new chunk; a static one does not, however far down the graph it sits. Each cause below is a way the graph reached further than anyone meant.

```mermaid
flowchart TD
    main[main.ts] --> app[App.vue]
    app --> panels[Dev panels, imported up front]
    app --> scene[Scene config store]
    scene -->|one constant| pkg["@webgamekit/threejs"]
    pkg --> three[three.js]
    pkg --> rapier[Rapier and its WASM]
    panels --> flow[Strudel flow editor, vue-flow]
```

1. **Tree-shaking was switched off.** The build config disabled it in 2024, in a commit whose whole message was "Fix Rapier issue on production", carried over from this repository. With it off, a bundler keeps every export of every package, which is how the full icon set and Sentry replay got in. The commit names no failing symptom, so the safe way to lift it was to run the five Rapier games in a production build with it on. All five start and run: minigolf, marble madness, marble editor, rock runner and word runner. If the original problem returns, it will be a Rapier initialisation failure in a production build, and the games above are where to look.
2. **The dev panels were mounted unconditionally.** Config, Debug, Elements, Timeline and Sound are developer tools, yet `App.vue` imported all of them. They now mount through an async component the first time they open and stay mounted after that, so their state and closing animation are unchanged.
3. **One constant dragged in all of three.js.** `App.vue` read the scene config store only to apply a text selection setting. That store imports its defaults from `@webgamekit/threejs`, which declares no `sideEffects` field. Without that field a bundler must assume importing the package has side effects, so it keeps the whole thing, and the three.js and Rapier bundles came with it. The watcher moved into the Config panel, the only place that setting changes, and its default allows selection, so nothing is needed before that panel opens.

### Results

| Measure                          | Before        | After                         |
| -------------------------------- | ------------- | ----------------------------- |
| Entry chunk                      | 5,030 KB      | 520 KB (184 KB gzip)          |
| Bytes on first load              | 2,155 KB      | 722 KB                        |
| Lighthouse performance, local median of 3 | 54   | 66                            |
| Largest contentful paint         | 13.2 s        | 6.0 s                         |

The entry is now emitted under its own file name, and the size check holds it to 250 kB brotli. A regression then fails the pull request instead of surfacing as a slow site months later.

## Lessons

| Lesson                                                                                              | Why it matters                                                       |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Chart the entry chunk by package before touching anything                                           | The three causes were all visible in one source map breakdown        |
| Ask which packages lack a `sideEffects` field                                                       | One constant import from such a package costs the whole package      |
| When a bundler option is off, find the commit that turned it off                                    | `git log -S` on the option names the reason, or shows there is none  |
| Keep the shell of the app free of heavy code                                                        | Everything `App.vue` imports is paid for by every visitor            |
| Give a CI timeout a deterministic reproduction                                                      | Blocking scripts replaced a flake that took hours of runs to see     |

## Upstream follow up

`@webgamekit/threejs` and `@webgamekit/animation` in this repository declare no `sideEffects`, and their defaults live in one large module. Declaring `sideEffects`, or shipping the defaults as a separate entry point, would remove this trap for every consumer rather than leaving each to work around it.
