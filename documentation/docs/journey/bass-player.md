---
sidebar_position: 133
---

# A bassist who reads the score

:::note Source files

`src/views/Experiments/BassPlayer/BassPlayer.vue`, `bassPlayerRig.ts`, `bassModel.ts`,
`loadCharacter.ts`, `fretboard.ts`, `handPositions.ts`, `config.ts`, `types.ts`.

:::

The Bass Player view puts the Rig Animator's character on a stage with a bass and lets the
Strudel rock, funk and jazz songs play. Nothing is keyframed. Every frame the view asks Strudel which notes are
sounding, picks out the bass line, works out where on the neck a bassist would stop that note,
and solves the character's arms to reach it.

## The instrument is built, not downloaded

The bass is a handful of primitives shaped like a classic offset waist jazz bass: a body cut from
a smoothed outline with rounded edges, a neck and fretboard with dot inlays, a flared headstock
with four tuners in a row, two single coil pickups, a chrome bridge and control plate, and four
strings. The body is gloss black under a clearcoat, the neck lacquered maple, and the hardware
polished chrome; they only shine because the scene has an environment map to reflect, and
without one a clearcoat looks like plain paint. Building it in code avoids a third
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

## Hands measured from video

The fingering above is a textbook rule, so where it can the view borrows a real bassist's hand
instead. Hand landmarks were read from seventeen videos of bass lines with an on screen tab, and
for each note from the first to the fourth fret one real frame was chosen: the most central one of
the largest group of similar note events. Frames are never averaged across videos, because every
camera sees the fingers shifted across the neck by its own parallax, and an average would mix
those shifts into a hand nobody held. The first ten videos barely played the high notes of the D
and G strings, so some were borrowed from a neighbour. Reading only the tabs of many more videos
first is cheap, and picked out the seven worth tracking; every note now has its own frame.

Which finger presses is the weak link. Along the neck the four fingertips are only a fraction of a
fret apart, and seen from the back of the hand one finger often hides another, so the landmark
model draws two fingertips on one finger. A blind check against the images, in which the viewer
knows the target but not the finger the model chose, confirmed a finger on six of the sixteen
notes; on most frames the honest answer was that it cannot be told. Four notes earned the middle
of three confidence grades and the rest the lowest. More events made the hand position steadier
but did little for the finger, which needs a second camera angle rather than more footage.

Because each note comes from its own camera and frame, neighbouring notes need not agree. On the
E string the knuckle moves about two string widths across the neck between the second and third
fret, which no player does. It is left as measured rather than smoothed. Each entry carries its
grade, event count and source frame, so a better recording can replace it note by note.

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
rather than out of it. The fretting hand lands its knuckle, not its fingertip, at a fixed offset
below the note, because a resting fingertip is a poor guide to where the whole hand should be:
landing the tip let the solver push the knuckles out in front of the board. And the thumb is
aimed at a point on the back of the neck like any other digit.

![Close-up of the fretting hand: fingers come up from behind the neck and press the strings between the frets](/img/bass-player/fretting.webp)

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

## A measured knuckle is out of a shorter finger's reach

The measured hand places the knuckle, and the fingertip aims from there. The avatar's fingers are
shortened, so from where the real bassist held their knuckle the avatar's tip stopped up to three
strings short. The knuckle now slides along its line to the fingertip until the finger spans the
gap exactly: the direction of the measured hand is kept and the press lands on its string.

## Damping, vibrato and slap

The song only says when a note starts and ends, so note length is what picks the technique. A
note of a beat or more rings and takes vibrato. A shorter one is stopped by both hands, which
stay on the strings through the rest that follows. The two songs on the slap bass sound are
slapped, the thumb on the low strings and an index pop on the high ones. Only the character
changes; the music plays as written.

A slap reads as a slap only when the forearm turns. Lifting the thumb straight off the string
looked like a slow pluck, so the striking hand now rolls about its own length: turned in at the
moment the thumb bumps the string, rolled away after it, and the other way round for a pop.

## A curled finger aimed by its knuckle can come out twisted

Each finger starts hooked and is turned from the knuckle so its tip reaches the string. The
shortest turn that does this says nothing about which way the hook ends up facing, so a finger
could arch sideways and read as twisted. Every fretting finger is now rolled about its own
knuckle to tip line until the middle joint arches out from the fretboard, which moves no tip.

## The plucking arm came through the body, and the neck floated

The right elbow was hinted behind the player, so the forearm ran from behind the bass to a wrist
in front of it, straight through the upper edge of the body. The hint now sits in front, which
keeps the whole forearm over the face of the bass. The neck also started a little beyond the
pocket cut for it in the body, leaving a slot to see through; it now reaches into the body.

## Resting fingers follow the pressing one

Aiming each idle finger at its own measured spot made the hand look broken: the spots were read
from a flat camera view, so they drifted apart, crossed, or pulled the little finger inward.
Only the pressing finger and its knuckle now come from the measurement. The others point the
same way from their own knuckles, which keeps them as far apart as the hand holds them.

Fully parallel fingers then read as a closed, frozen hand. The resting tips now lean part of the
way toward a fret each, which keeps them in order while opening the hand, and they curl away
from the string as another finger presses, the little finger most, then settle as it lets go.

## The band

The bassist became one member of a band of four: up to two guitarists, the bassist and a drummer.
Each song names the sounds every stringed part plays on, one list per guitarist, because a
guitar part often switches sound inside a song (a chord sample for the riff, a muted one for the
break). The drums need no list: a drum sound is recognised by its own name once the kit prefix
is dropped, so `bd`, `garagekit_kick` and `linndrum_bd` all land on the kick. Claps and rim
clicks are played on the snare, and a sound the kit has no piece for is left to the mix.

```mermaid
flowchart LR
  Haps[Strudel haps] --> Bass[bass sound]
  Haps --> Guitar1[guitar 1 sounds]
  Haps --> Guitar2[guitar 2 sounds]
  Haps --> Kit[drum name to kit piece]
  Bass --> StringRig[string player rig]
  Guitar1 --> StringRig
  Guitar2 --> StringRig
  Kit --> Drummer[drummer rig]
```

The guitar is the bass builder with another spec: six strings, a shorter neck, a rounder body and
three pickups, sized so the arms reach the same way, which let the guitarists reuse the bassist's
fretting and plucking unchanged. The controls only offer the members a song has a part for, so a
song with one guitar part never shows a second guitarist.

The drummer exposed a trap the bassist had hidden. Seating a character is a fixed leg pose, so it
was set once when the rig was built, and the drummer stood up again on the first frame: something
between frames puts the legs back. The bassist never showed it because its knee bounce rewrites
the legs every frame anyway. A pose that must hold is reapplied every frame, not set once.

The guitarists are not bassists with a different body. A guitar neck is wider and the body bigger
for its length, so the same hand grips read as a bass: the guitar's fretting hand keeps its
fingers arched in a chord grip, and its picking hand pinches a pick and sweeps it across every
string the chord uses, down on one chord and up on the next, instead of plucking one string with a
finger. Each grip belongs to the instrument's spec, so a new instrument brings its own hands.

Moving alike made the band look like one animation four times, so each member has their own
style: which way the head turns, how fast the follower swings, and how much each kind of sound
drives it. The rhythm guitarist is driven by their own riff and bangs their head, the lead
guitarist sways slowly and tilts sideways, almost deaf to the drums, the bassist is locked to the
kick, and the drummer rocks on every hit.

## Fitting the kit to the arms

Laying a drum kit out by eye does not say whether the drummer can play it. A cymbal a little too
far away still looks right in a still, while the stick stops short of it on every hit. What settled
it was a temporary probe that struck each piece in turn and measured the gap between the stick tip
and its target. A reachable piece reads the same gap as the snare, which is the height the stick
rests above it; anything larger is how far the piece has to come in.

Pulling pieces in creates the next problem: drums end up inside each other, or a cymbal stand runs
through the drum below it. Both are plain distance checks on the floor plan, and both need doing
after every move.

```mermaid
flowchart LR
  A[Move a piece] --> B[Measure stick gap]
  B --> C[Check drum overlaps and stands]
  C -->|collides| A
  C -->|clear| D[Look at it from above]
```

## Keeping time while resting

A player whose part goes quiet while the song carries on taps a foot and nods now and then. Two
things were not obvious. The toes lift about the foot bone's own sideways axis, but turning the
foot outward has to happen about the world's vertical, because the bone's axes tilt with the leg
above it. And the drummer's right foot belongs to the kick pedal, so the drummer taps with the left.

## Another body for the same bassist

Every member has a character control of their own. The view opens with a different one on each, and a picked file goes to the bassist. A control takes a VRM, GLB or FBX model from the visitor's own disk. Nothing is uploaded or
committed, which matters because character licences often allow using a model but not passing
it on, and this repository and its previews are public.

```mermaid
flowchart LR
  A[VRM humanoid map] --> B[Rename to Mixamo bone names]
  B --> C[Face the audience, match hip height]
  C --> D[Turn each bone's axes to the built-in rest pose]
  D --> E[Bind the skin again]
  E --> F[The same bass rig]
```

The rig was written against one Mixamo skeleton: fingers curl about their own local axis, and
knees and neck bend about theirs. A VRM skeleton has every bone's axes aligned with the world,
so driving it unchanged would curl fingers sideways. Rather than teach every solver a second
convention, the loaded skeleton is rewritten once: each joint stays where it is and only its
axes turn, and each bone's inverse bind matrix takes up the difference so nothing deforms.
Binding the skin again looked simpler and tore apart every download that is not stored in its
bind pose, which animated files often are not.

A VRM says which bone is which. A GLB or FBX does not, so its bones are matched by name, for
VRoid, Mixamo and the plain English names VRChat tools export. A skeleton with only two spine
bones gets a third marked in, and missing fingertips are added. The FBX export keeps textures in
a separate folder that a single file pick cannot reach, so the folder control takes the whole
character folder and matches textures to the model by file name, or by the short name VRoid files get renamed to. Only VRM 0 is read by its map:
version 1 falls back to the names.

Downloaded GLB files added their own traps. Sites number the bone names, so each is also tried
without its number. Two conventions can give one name to different bones (a left leg is the
upper one in VRChat exports and the lower one in Mixamo), so there is one table per convention
and the one that knows most bones wins. A hand without fingers gets the built-in character's,
unseen. A model with no skeleton at all is refused: there is nothing to pose.

## Characters in the repository

Only models whose licence allows passing them on are committed, under `public/characters/`,
with their credits beside them and in the dropdown. A downloaded model being free to use does
not make it free to share: a marketplace's standard licence usually forbids it. The copies are
shrunk (the stage draws colour and glow only, so the other maps were dead weight), and each is
fetched only when picked.

The drummer's seat is measured in world space for the same reason as the knee bounce: an
imported skeleton's bones can be in centimetres and hang off turned parents, so a length read
off a bone's local position means nothing.

## Loaded arms have to rest where the built-in ones do

Turning a loaded bone's axes onto the built-in orientation only works when the limb lies the
same way. Downloads often stand with their arms down, up to ninety degrees from the built-in
T pose, so every finger curled across the hand and through the neck. The arms and fingers are
now posed like the built-in ones first, skin included, and only then are the axes turned. Hands
larger for their arm than the built-in one's are shrunk, because the neck is sized for those.

## Arms that never cross, and instruments clear of the body

Giving each drum a fixed hand, and the other hand when that one was busy, crossed the arms
whenever two of one hand's pieces sounded together. Hands are now chosen by where the pieces
stand. Instruments hung at a set offset from the chest sank into thicker bodies and coats, so
the offset is now only the start: the posed torso is measured under the instrument, which moves
forward until its back clears it.

## A finger that pointed away was an arm that was too short

The picking index kept swinging outward while the guitarist played, although the hand looked
right before the first note. Calming the fingertip flick did not cure it. The cause was one step
earlier: the spot the pick was asked to reach was a little further from the shoulder than the arm
is long. The wrist solver kept adding the miss to its correction until the correction hit its
limit, leaving the arm locked straight, and the finger aim that ran afterwards stretched the index
towards the string to cover the gap.

```mermaid
flowchart LR
  target[Pick spot out of reach] --> windup[Wrist correction winds up]
  windup --> straight[Arm locks straight]
  straight --> aim[Index aimed at the string anyway]
  aim --> outward[Finger points outward]
```

Moving the pick spot towards the neck brought it within reach. The thumb and index are now closed
on the pick once, when the rig is built, and never aimed again: the only movement on a single note
is a small turn of the wrist. When a hand pose looks wrong only while playing, measure how far the
wrist landed from where it was asked to be before touching the fingers.

## Why a hand is the hardest part of the band

A hand has five chains of three joints each, sits at the end of an arm that must reach an exact
spot, and is looked at closely from any angle. Every one of those joints can be right on its own
while the hand as a whole reads as broken. The rig therefore decides a hand in stages, and each
stage can undo the one before it.

```mermaid
flowchart TD
  rest[Rest pose of the loaded skeleton] --> curl[Grip: each finger curled about its own hinge]
  curl --> arm[Arm solved so the wrist hangs near the target]
  arm --> turn[Hand turned: which way the fingers point and curl]
  turn --> correct[Wrist corrected until the lead fingertip lands]
  correct --> aim[Remaining fingers aimed or held]
  aim --> prop[Pick placed between thumb and index]
```

What makes it hard:

| Difficulty                                            | What goes wrong                                              | What the rig does                                                |
| ----------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------- |
| Downloaded skeletons turn their bone axes differently | A curl becomes a sideways twist                              | Rest pose and axes are rewritten once, on load                   |
| Aiming a finger from its knuckle leaves its roll free | The finger reads as twisted                                  | The finger is rolled until its middle joint arches the right way |
| An arm has a fixed length                             | The solver stretches it straight and a finger covers the gap | The target stays within reach                                    |
| Two fingers must hold one small object                | They drift apart when aimed separately                       | They are closed on the pick once and then only the wrist moves   |
| Hands differ in size between characters               | The same neck fits one and swallows another                  | Oversized hands are shrunk and fingers shortened                 |

The two hands want opposite things. The fretting hand must change shape on every note, so its
fingers are aimed every frame. The picking hand must look the same on every note, so its pinch is
frozen.

## Loosening the drummer, then holding back

A drummer whose head alone moves reads as a statue with arms. What loosened the figure was
spreading the movement along the spine, with several small motions that do not line up:

```mermaid
flowchart LR
  hit[Drum hit] --> twist[Chest turns toward the piece struck]
  hit --> roll[Chest tips over toward it]
  stroke[Depth of the stroke] --> lean[Chest leans in]
  mix[Loudness of kick and drums] --> nod[Head and spine nod]
  twist --> ease[Eased in, then settles back square]
  roll --> ease
  lean --> ease
```

Each motion is split over two spine bones, so no single joint takes the whole bend, and each is
eased, so a fast run does not make the body jump from piece to piece. All the amounts are plain
numbers in the config: how far per unit of sideways distance, the limit, how fast it follows and
how long it takes to settle. The first livelier setting was too much. Keeping one third of the
increase over the stiff original was the value that stayed.

## How a position is adjusted

A request such as "the finger points outward" or "move the left leg out" is a description of a
picture, so it starts from a picture and ends on one.

```mermaid
flowchart TD
  ask[Request, ideally with a screenshot] --> repro[Build that character alone in a headless page]
  repro --> look[Render from several angles, before, during and after a stroke]
  look --> measure[Measure in the space the value is written in]
  measure --> stage[Find the stage that moves it]
  stage --> change[Change one value or one rule]
  change --> look
  look --> done[Check a second character]
```

Positions are written in the space of whatever they belong to, so they survive a character of
another size:

| What is placed                          | Written in                                                                        |
| --------------------------------------- | --------------------------------------------------------------------------------- |
| Strings, frets, pick spot, finger grips | The instrument's own space: along the neck, across the strings, out from the face |
| Elbow hints, drum kit pieces            | Character heights, from the player's position                                     |
| Legs and seat of the drummer            | World directions, because imported bones can hang off turned parents              |

Numbers that settle an argument between eyes and code: the distance from where the wrist was asked
to be to where it landed, the gap between two fingertips, the distance from a stick tip to its
drum, and whether a limb is fully straight. A still picture can hide all four.

## Notes linked without a pluck

The songs mark no articulation, so hammer-on, pull-off and slide are read off the fingering: a
quick note on the same string is slid to when the same finger takes it, hammered on when another
finger lands higher and pulled off when it lands lower. The plucking hand rests through it, and two
linked notes never follow each other, or a fast riff would leave that hand idle. Only the gesture
changes; the audio still attacks every note.
