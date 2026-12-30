---
sidebar_position: 99
---

# Video Shrinker: re-encoding gigabytes in a tab

A twenty minute interview came off the camera at 3 GB, too big to send anywhere. The usual
answers are a command line encoder or an upload to a stranger's server. The
[Image Converter](./image-converter.md) had already shown that neither is needed for pictures;
this is the same promise for video, where the file no longer fits in memory.

![The Video Shrinker with a clip loaded: preview on the left, output, quality and trim settings on the right, and the estimated size above the Convert button](/img/video-shrinker/ready.webp)

## Three ways to do it in a browser

| Approach                           | Why not, or why                                                                                      |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------- |
| ffmpeg compiled to WebAssembly     | Tens of megabytes to download, software encoding only, and its virtual disk wants the file in memory |
| Playing the video into a recorder  | Runs in real time, so twenty minutes of video takes twenty minutes                                   |
| WebCodecs with a container library | Uses the encoder the machine already has; the page supplies only the container handling              |

WebCodecs is deliberately low level. It turns compressed chunks into frames and back, and knows
nothing about MP4 or MKV, so it needs a library that can take containers apart and build them.
Mediabunny does that part.

## Only the output has to fit in memory

```mermaid
flowchart LR
    A[File on disk] -->|small slices| B[Take container apart]
    B --> C[Decode]
    C --> D[Scale]
    D --> E[Encode]
    E --> F[MP4 held in memory]
    F --> G[Save]
```

A chosen file is a handle, not its contents, and slices of it are read as the conversion reaches
them. The size of the source therefore does not matter. The size of the result does, because it
is built in memory before it is saved, and the estimate shown before converting is what keeps
that visible.

The estimate is bit rate times length. It is honest because the encoder is asked for a bit rate
rather than a quality level, at the price of quality varying with how busy the picture is.

## The browser decides which files work

Which formats can be decoded and encoded depends on the browser, the operating system and
sometimes the graphics card. Every file is therefore asked about, never assumed:

- A picture that cannot be decoded still leaves its sound, so audio only stays available.
- H.264 and AAC are asked for first because they play everywhere. Where a browser cannot encode
  them, an open codec goes into the same container. The file is valid, but an older player may
  refuse it.
- The preview and the converter read the file separately, so one can fail while the other works.

## Cancelling before there is anything to cancel

Choosing codecs and preparing the conversion are asynchronous, so there is a short gap after
Convert is pressed in which no conversion exists yet. The standalone page this grew from passed
Cancel straight to the conversion, and a press in that gap was silently lost. An abort signal
created before the first step closes the gap: it remembers the request, and the conversion looks
at it when it is ready to start. Leaving the page uses the same signal.
