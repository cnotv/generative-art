---
sidebar_position: 133
---

# A bassist who reads the score

:::note Source files

`src/views/Experiments/BassPlayer/BassPlayer.vue`, `bassPlayerRig.ts`, `bassModel.ts`,
`fretboard.ts`, `config.ts`, `types.ts`.

:::

The Bass Player view puts the Rig Animator's character on a stage with a bass and lets the
Strudel rock, funk and jazz songs play. Nothing is keyframed. Every frame the view asks Strudel which notes are
sounding, picks out the bass line, works out where on the neck a bassist would stop that note,
and solves the character's arms to reach it.

## The instrument is built, not downloaded

The bass is a handful of primitives shaped like a classic offset waist jazz bass: a body cut from
a smoothed outline with rounded edges, a neck and fretboard with dot inlays, a flared headstock
with four tuners in a row, two single coil pickups, a chrome bridge and control plate, and four
strings. The strings are whole: each rests on a bone nut at the end of the board and runs on,
fanning out, to its own tuner post, the low string's nearest the nut; at the other end each rests
on its own chrome saddle and runs down into the bridge plate where it anchors. A string that
simply stops in the air at the nut or floats above a bridge block reads as unfinished from any
distance, so the model test checks every string touches its nut and saddle and ends on its post. The body is gloss black under a clearcoat, the neck lacquered maple, and the hardware
polished chrome; they only shine because the scene has an environment map to reflect, and
without one a clearcoat looks like plain paint. Building it in code avoids a third
party asset licence, and more usefully it means the instrument knows its own geometry. The
frets sit where equal temperament puts them, each one shortening the string by a twelfth root of
two, so the same function that draws a fret also tells the fretting hand where to go. The model
is one unit long and scaled to the character's measured height, so it fits whatever character
holds it.

| Headstock                                                                                          | Bridge                                                                                         |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| ![Strings run from the nut and fan out to their four tuner posts](/img/bass-player/headstock.webp) | ![Strings rest on chrome saddles and anchor in the bridge plate](/img/bass-player/bridge.webp) |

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

## Fingers that read

Every fretting fingertip rests on the strings, as a bassist's do to mute them, and the one
pressing a note comes down onto it from a clear lift at the start of the note and lifts again at
its end, so the fretting reads from across the stage. The plucking fingers each keep their own
lane along the string, the index toward the neck: aiming both at the same spot on different
strings made them cross. And only a fast note brings in the middle finger; slow notes are all
plucked with the index, which is what a bassist actually does.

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
  from an assumed palm side.

The second version still curled the fretting fingers toward the audience, with the palm open to
the room. A real bassist's palm faces the neck: the wrist hangs below it, the knuckles sit just
under its lower edge a little in front of the board, the fingers arch up over the strings and
press down into them just behind the fret, and the thumb rests on the back of the neck behind
the middle finger. Matching that took three changes. The curl now points back into the board
rather than out of it. The fretting hand lands its knuckle, not its fingertip, because a resting
fingertip is a poor guide to where the whole hand should be: landing the tip let the solver push
the knuckles out in front of the board. And the thumb is aimed at a point on the back of the
neck like any other digit.

![Close-up of the fretting hand: fingers come up from behind the neck and press the strings between the frets](/img/bass-player/fretting.webp)

## A hand learned from a real bassist

The finger curls above were still set by eye, and they looked like a fist laid on the board. The
fix was to measure a real player. Four of the CoverSolutions "Bass Only" play-along videos show
the fretting hand from the front, and their soundtrack is the isolated bass, so every frame can
be paired with the note being played.

```mermaid
flowchart LR
  V[Video frame] --> H[MediaPipe hand landmarks, 3D]
  H --> J[Bend of every finger joint]
  A[Isolated bass audio] --> P[pYIN pitch]
  P --> N[Note on a string and fret, same rule as the view]
  J --> T[Median bend per joint, per string]
  N --> T
  T --> C[Learned hand poses in config]
```

Each joint's bend is the angle between its two bones. The knuckle needs care: measured against
the line from the wrist, the ring and pinky knuckles read as half bent even on a flat hand,
because the palm arcs and the fingers splay. Their bend is instead measured as how far the first
bone leaves the plane of the palm, which is zero for a flat hand whatever the splay.

About 1,600 fretted frames gave a clear trend:

| String | Frames | Index knuckle | Index middle joint |
| ------ | ------ | ------------- | ------------------ |
| low E  | 349    | 0.93 rad      | 0.82 rad           |
| A      | 695    | 0.86 rad      | 0.94 rad           |
| D      | 495    | 0.66 rad      | 0.93 rad           |
| G      | 80     | 0.39 rad      | 0.92 rad           |

The knuckle bends most for the string furthest from the palm, and the middle joints curl far less
than the hand-set 1.4 radians: a bassist's fingers arch, they do not clench. The view eases the
fretting hand into the learned shape of whichever string it plays.

The learned shape alone then overshot. A real hand's fingers and a character's are not the same
length relative to the neck, so a finger bent by the learned amount and aimed at its string put
its tip past it. Each finger is now fitted as well as aimed: its two outer joints are scaled
together, keeping the learned ratio between them, until the span from knuckle to tip equals the
knuckle's distance to the string. Idle fingers rest over their own
knuckles, about a finger's width apart, rather than a whole fret apart: reaching a fret per
finger laid them along the neck and stretched the skin into something that no longer read as
a hand. The knuckles themselves run along a fixed line just under the

The wrist needed the same care. The arm arrives from behind the neck while the fingers want to
point across it, so the hand was turned about 80 degrees from the forearm and the join read as a
step. The hand's direction is now eased back toward the forearm's line until the wrist bends no
more than about 35 degrees, which makes the forearm and the hand one gentle arch. The knuckles
still land on their line under the neck, because the solver moves the wrist to make them.
neck's lower edge, whichever string is played, as the videos show, rather than at an offset from
each note, which dropped the hand far below the neck on the high strings.

![The fretting hand after learning: palm under the neck, fingers arching over to press the strings](/img/bass-player/fretting-learned.webp)

## The bass hangs on the chest

The bass is attached to the character's chest bone, the one the shoulders hang off, so it rides
the body. It first hung from the lowest spine bone, below the one that sways with the music; the
shoulders then moved while the bass stayed put, and the arms stretched and twisted to follow. The arms are solved
every frame with the rig package's two bone inverse kinematics, which only rotates the shoulder
and elbow, against targets expressed in the bass's own space. Because the targets move with
the bass, the head nod and upper spine sway never pull the hands off the strings. Both follow the whole mix
rather than a fixed beat loop, through a chain of smooth stages so the head never snaps. Every
sound that starts pushes, the kick hardest and everything else lightly; the push ramps in and
fades; a critically damped spring follows it; and the spring's swing is measured around its own
slow average and scaled by its recent peak. That last step is what makes a busy song and a
sparse one both nod fully, while a steady wash of hi hats only lifts the average and barely
moves the head. The first version kicked the spring's velocity on every hit, which is smooth in
position but changes speed in a single frame, and that read as a jerk; the test now holds the
nod's change of speed per frame under what a smooth full swing of its own needs. The spring runs slow, about one and a half swings a second, so the head rolls with the groove
rather than ticking on every hit.

The same follower bends the knees: a slight bend at rest and a small bounce on top. The thigh
tips forward, the shin back twice as far and the foot forward again, so the foot keeps its angle,
and the hips drop by exactly the height the bent leg loses, which keeps the feet planted without
an IK (inverse kinematics) solve. The bend's sign depends on how the rig's leg bones are rolled,
so it was checked by measuring whether the knee moved ahead of the line from hip to foot.

Two things made the first spring barely move. Strudel reports its haps on its own frame, which
can land after ours, so a kick checked against our last frame was often already behind it and
never counted; a sound is now matched against the last start counted instead. And songs scale
whole stacks down with gain to mix them, so a hap's gain said nothing about how hard it hit and
shrank every kick to a quarter; gain is now ignored.

The first placement looked right from the front and wrong from the side: the neck swung so far
forward that the fretting arm was fully stretched out at the audience. The front view cannot
show depth, so the neck's forward swing was cut back and its upward tilt raised until the first
fret sat inside the arm's reach from both angles. A later measurement showed the fretting arm
still fully straight, shoulder to wrist exactly its length, which is what made the wrist fold
over: the bass was scaled down to half the character's height and drawn closer to the body
until the arm reached the first frets at about seven eighths of its length.

| Front                                                                                    | Side                                                                                                       |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| ![The character fretting the bass, neck rising to her left](/img/bass-player/front.webp) | ![From her right, the bass hangs flat in front of the belly, both elbows bent](/img/bass-player/side.webp) |

## A strap that rests on the body

The strap runs from the button on the bass side horn, across the chest, over the left shoulder
and down the back to the end pin, and hangs from the same chest bone as the bass. Its waypoints
are not guessed offsets: each is a ray cast from outside the body toward a bone, and the strap
rests just outside where the ray meets the body. The character's hair is part of the same mesh,
so the first surface a ray meets on the way to the shoulder can be a hair bun or a lock; taking
the innermost surface instead slid the strap under the shirt. The rule that works is the first
surface close enough to the bone to be the body. The band is built flat, its width square to
both its path and the direction out from the chest, so it wraps the shoulder rather than
standing on edge the way a band swept along the path's own frames does.

![From behind: the strap lies over the left shoulder and runs down the back to the end pin](/img/bass-player/strap-back.webp)

## Waiting for the song

Strudel takes a while to load its sounds, and a browser keeps the audio suspended until the
visitor first clicks, so there can be a long silence before the first note. The character fills
it: from asking for a song until its first sounds arrive, it holds one palm out to the
audience and cups the other hand over its headphone, listening. Each arm is solved with the same
two bone solve and hand turn as playing, toward a wrist point beside its anchor bone, and the
result is blended over the playing pose by a weight that eases in and out. The fingers' waiting
curl is worked out once at load, because posing a hand allocates, and the playing curl is put
back before each frame's playing solve, so a blend never leaves the fingers half bent.

## Autoplay on a phone

A phone only lets a page start sound inside a tap, so a song asked for on load stays silent
until one arrives. Two things lost that tap. The view only started Strudel once the character had
loaded, so a tap while the scene was still loading reached nothing, and the visitor, seeing
nothing happen, reloaded. And a Play pressed while Strudel was still loading started a second
engine beside the first, because the view kept the loaded handle rather than the load itself.
The view now listens for the first tap from the moment it mounts and asks for the song again
inside it, and keeps the loading promise, so every Play waits for the same engine.

## Stage

Every stage lamp is a real spotlight with its own model: a row on a truss behind the player and
two on a truss above the audience. Each frame a lamp picks its aim on its own slow path round the
player, the spotlight's target goes there, and the model turns to face it, so the housing, the
beam and the light always agree. The beam is a cone scaled to reach the aim at exactly the
spotlight's spread. The scene's directional light is only a dim fill with no shadow; every shadow
comes from a lamp, so the shadows on the floor and on the body slide as the lamps sweep. Only four
lamps cast shadows, which keeps the shadow maps within what the GPU can sample in one pass.

A plain transparent cone shows its straight silhouette, which reads as a plastic funnel rather
than light. The beam instead fades by how directly each point faces the viewer, to nothing at
the silhouette, and from the lamp to the floor, so it looks like haze catching the light. The
front lamps' beams stay hidden, because they hang between the camera and the player and would
wash over the whole frame; their light still shines. Fog in the backdrop colour fades the floor
and the far lamps into the dark. The lens sits a hair below the housing's open end: in the same plane
the two fought over every pixel, a checker that flickered as the lamp turned and read as spinning
on a phone's shallower depth buffer. The beam also fades in just past the lens: at a cone's tip every side
meets in one point, and fading each side by how squarely it faces the viewer turned that point
into a fan of stripes that wheeled round as the lamp moved, so the beam starts a little below it.
