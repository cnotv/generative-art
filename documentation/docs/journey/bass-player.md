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
  B --> C[Notes sounding together]
  C --> D[Fingering: string, fret, finger]
  D --> E[Fingertip points on the neck]
  E --> F[Left hand solved from the fingertip]
  C --> G[Pluck stroke from note progress]
  G --> H[Right hand solved from the fingertip]
```

The guitar in these songs often doubles the bass riff on the same notes, so pitch alone cannot
tell the two apart. Each song in the config names the sound its bass is played on, and only
haps on that sound move the hands.

## Fingering

Each sounding note goes on the highest free string whose open note is not above it, which keeps
the hand near the nut the way a player's would, and a chord spreads its notes over separate
strings. The hand then plays one finger per fret: the index sits on the lowest fretted note,
and the middle, ring and pinky own the three frets above it. A finger with a note presses that
string at that fret; a finger without one hovers just off the board over its own fret, so the
whole hand spans the four frets it would really cover. Open strings need no finger.

| Notes                   | Fretted as                               |
| ----------------------- | ---------------------------------------- |
| One fretted note        | index on it                              |
| Root and fifth (F2, C3) | index on the D string, ring two frets up |
| A note four frets up    | pinky, stretched                         |
| Open string             | no press; the hand stays where it was    |

The plucking hand alternates index and middle, one note each. The plucking fingertip sweeps
across its string at the start of the note and comes to rest past it, toward the thumb.

## Solving from the fingertip

Two bone inverse kinematics only rotates the shoulder and elbow to put a wrist somewhere. A
fingertip is three more joints away, so the hand is solved in rounds: solve the arm for a wrist
guess, turn the hand, measure where the playing fingertip actually landed, and move the wrist
target by the miss. The correction carries over to the next frame, so three rounds a frame are
enough for the fingertip to land within a hair of its point.

Two things made the first version look wrong while its numbers looked perfect.

- **Aiming the fingers inside the rounds.** Each finger is aimed at its own point by turning its
  knuckle, and doing that before measuring let the finger absorb the whole miss. The wrist never
  moved, so the fingertip sat exactly on the string while the hand floated in front of the neck
  and reached back to it. The fingers are now aimed once, after the wrist has settled with them
  still in their resting curl.
- **The hand's roll was free.** Pointing the hand one way still leaves it free to spin about
  that direction, and the back of the fretting hand ended up facing the audience. The roll is now
  set from the way the resting fingers actually curl, read off the middle finger, rather than
  from an assumed palm side: the fretting fingers have to curl forward onto the board from under
  the neck, the plucking fingers into the bass top.

![Close-up of the fretting hand: fingers come up from behind the neck and press the strings between the frets](/img/bass-player/fretting.webp)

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
