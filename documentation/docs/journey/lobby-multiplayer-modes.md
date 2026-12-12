---
sidebar_position: 100
---

# Games Lobby: Rooms, Matchmaking and Multiplayer Modes

The games site ([cnotv/games-lobby](https://github.com/cnotv/games-lobby)) plays peer to
peer on [`@webgamekit/multiplayer-p2p`](../packages/multiplayer-p2p.md). This page records how
joining works there, what broke, and why the rules look the way they do.

## The room page

The page left of the panel holds what shapes a round: the game's options, Rhythm's Mode, the
Private switch, join requests, and Start at its foot. A people button next to the rules opens a
panel with what is about the players: own name and colour, leave room, the list and the chat.
While the panel is closed, a yellow exclamation mark over the button says someone wrote.

![The start page with options, Private, a join request and Start at the foot](/img/lobby/start-page-join-request.webp)

![The multiplayer panel with name, colour, players and chat](/img/lobby/multiplayer-panel.webp)

Private and the join requests first lived inside the panel. Games that can be played alone start
private, which means no search at all, so with the switch out of sight two players could only
meet by copying an address. A setting that decides whether anyone can find you belongs where it
is seen.

## Two rooms at once

| Room                          | Who is in it                         | Carries                               |
| ----------------------------- | ------------------------------------ | ------------------------------------- |
| Game room                     | every player of one round            | profiles, chat, configuration, scores |
| Matchmaker room, one per game | public hosts and players still alone | offers of game rooms, answers         |

```mermaid
sequenceDiagram
    participant A as Host (room A)
    participant M as Matchmaker
    participant B as Newcomer (room B)
    A->>M: join
    B->>M: join
    A->>B: offer room A
    B->>A: offer room B
    B->>A: accept the offer of room A
    B->>B: leave room B, join room A
    Note over A,B: A stays where it is and keeps offering room A
```

## Rules of the search

| Rule                                                                 | Because                                              |
| -------------------------------------------------------------------- | ---------------------------------------------------- |
| Only the elected host searches; a new host starts, a new guest stops | one voice offers each room                           |
| A match does not end the search                                      | a third player must still find the room              |
| A host with company shows no incoming requests                       | accepting one would pull them away from their guests |
| A move is announced from inside the matchmaker                       | leaving and rejoining at once loses the matchmaker   |
| One offer per peer, the latest                                       | a peer that moved no longer has the earlier room     |

## The rejoin fault

Two matched players ended up with the same room id in their address and could not see each
other. The requester, on hearing it was accepted, "switched" to the room in the message, which
was its own: it left and joined again in the same instant.

Trystero keeps one object per room id and hands it out again while the id is registered.
Leaving is asynchronous: a goodbye is sent, there is a short wait, and only then is the id
released. A join inside that window receives the room that is about to be torn down, with no
error. The correct model: **leaving is not done when the call returns**, so never join an id you
have just left. The player who is already in the room does nothing.

## A third player

Both sides stopped searching after a match, so nobody offered the room any more. A match is the
start of a room's life in the matchmaker, not the end.

## The address

A public room carries its id in the address, ready to be shared. A private one drops an id that
the tab made up itself, and keeps one that came from a link or a match, which is the only way
back after a reload. Telling the two apart needs memory: the tab remembers the ids it created for
as long as it lives.

## Identity

| Problem                                              | Cause                                                | Rule                                                                              |
| ---------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------- |
| Two players with the same name and colour            | two tabs of one browser share the saved profile      | a guest who shares both takes a name and colour nobody has; the host keeps theirs |
| A new name reverted for the others after two seconds | the second announcement had captured the old profile | read the profile at the moment of every send                                      |
| The own list entry kept the old name                 | the change was broadcast but never written locally   | peers do not echo, so write your own entry                                        |
| Rhythm's chat showed a colour code for every message | the colour was passed where the text belongs         | build chat messages with sender id, sender name and text only                     |

Two guests renaming in the same instant may pick the same pair. They then match each other, so
the rule applies again until they differ.

## Rhythm: VS and Band

![Band lobby on the host and a guest, each part under the player name](/img/lobby/band-lobby.webp)

|       | VS                                        | Band                               |
| ----- | ----------------------------------------- | ---------------------------------- |
| Chart | the channel the host picked, for everyone | one channel of the song per player |
| Score | each their own, highest wins              | one team score                     |
| End   | the first to finish settles it            | each part ends in its own time     |

Parts are not chosen. An earlier version let each player pick, which added a message, a race
between two picks and a field nobody needed. Every peer now derives the same assignment from the
sorted player ids, busiest channel first, and the host sends the assignment with the start, so a
player leaving mid round does not reshuffle the others. A band needs at least two players and a
song with two pitched channels.

Learning mode makes the song wait for one player's note. It cannot wait for one while others
play on, so it is hidden and off with company, and the saved choice returns when playing alone.

## Open points

- In a few headless test runs every page moved to new rooms by itself. Not reproduced since.
  One candidate: on the start page, cancel (Escape or gamepad B) leaves the room without asking,
  and a gamepad reaches every open browser.
- With several 3D games open on one machine, peers sometimes fail to connect or drop.
- There is no relay server, so two players behind strict networks may never connect.
- The host is the lowest peer id, so a newcomer can take the role and its settings.

## Library changes worth making

1. Leaving returns a promise, and joining a room that is still leaving waits for it.
2. Peer join and leave listeners accumulate; today each registration replaces the previous one.
3. The data subscription returns a working unsubscribe.
4. The matchmaker advertises a room to present and future peers itself, and reports the
   accepted room and peer.
5. Optional relay servers in the configuration.
