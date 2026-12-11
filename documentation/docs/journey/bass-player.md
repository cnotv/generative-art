---
sidebar_position: 133
---

# A bassist who reads the score

:::note Source files

`src/views/Experiments/BassPlayer/BassPlayer.vue`, `bassPlayerRig.ts`, `bassModel.ts`,
`fretboard.ts`, `config.ts`, `types.ts`.

:::

The Bass Player view puts the Rig Animator's character on a stage with a bass and lets the
Strudel rock songs play. Nothing is keyframed. Every frame the view asks Strudel which notes are
sounding, picks out the bass line, works out where on the neck a bassist would stop that note,
and solves the character's arms to reach it.

## The instrument is built, not downloaded

The bass is a handful of primitives: an extruded body outline, a neck, a fretboard, a
headstock with pegs, a pickup, a bridge and four strings. Building it in code avoids a third
party asset licence, and more usefully it means the instrument knows its own geometry. The
frets sit where equal temperament puts them, each one shortening the string by a twelfth root of
two, so the same function that draws a fret also tells the fretting hand where to go. The model
is one unit long and scaled to the character's measured height, so it fits whatever character
holds it.

## From a hap to a hand

```mermaid
flowchart LR
  A[Strudel drawer: active haps] --> B[Keep the song's bass sound]
  B --> C[Lowest note sounding]
  C --> D[String and fret]
  D --> E[Fret point on the neck]
  E --> F[Left arm two bone IK]
  C --> G[Pluck stroke from note progress]
  G --> H[Right arm two bone IK]
```

The guitar in these songs often doubles the bass riff on the same notes, so pitch alone cannot
tell the two apart. Each song in the config names the sound its bass is played on, and only
haps on that sound move the hands.

A note goes on the highest string whose open note is not above it, which keeps the fretting
hand near the nut the way a player's would. The left wrist eases toward each new fret rather
than jumping, and the right wrist pulls down through the string at the start of every note and
rests for the rest of it.

## The bass hangs on the spine

The bass is attached to the character's spine bone, so it rides the body. The arms are solved
every frame with the rig package's two bone inverse kinematics, which only rotates the shoulder
and elbow, against targets expressed in the bass's own space. Because the targets move with
the bass, the head nod and upper spine sway on the beat never pull the hands off the strings.

The first placement looked right from the front and wrong from the side: the neck swung so far
forward that the fretting arm was fully stretched out at the audience. The front view cannot
show depth, so the neck's forward swing was cut back and its upward tilt raised until the first
fret sat inside the arm's reach from both angles.

| Front                                                                                    | Side                                                                                                       |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| ![The character fretting the bass, neck rising to her left](/img/bass-player/front.webp) | ![From her right, the bass hangs flat in front of the belly, both elbows bent](/img/bass-player/side.webp) |
