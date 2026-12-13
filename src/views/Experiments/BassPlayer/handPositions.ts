import type { HandPosition, HandPositionSource } from './types'

/**
 * Where a real bassist's fretting hand is for each note, keyed `string:fret` with the low E as
 * string 0. Measured from CoverSolutions "Bass Only" videos: the note read off the on screen
 * tab, the hand with MediaPipe hand landmarks. Each point is [distance from the nut as a share of
 * the scale length, string], the knuckle of the pressing finger and the four fingertips, index
 * first. A measured entry from the first to the fourth fret is one real frame (the medoid of the
 * dominant cluster of note events), not an average. `HAND_POSITION_SOURCES` says how far each of
 * those entries can be trusted; entries above the fourth fret come from an earlier method and
 * were not graded.
 */
export const HAND_POSITIONS: Record<string, HandPosition> = {
  '0:1': {
    finger: 'Ring',
    knuckle: [0.0279, 6.6622],
    tips: [
      [0.0128, -0.6765],
      [0.0291, -1.7037],
      [0.0416, -1.1962],
      [0.06, 0.5646]
    ]
  },
  '0:2': {
    finger: 'Ring',
    knuckle: [0.0902, 6.8199],
    tips: [
      [0.0788, -0.3975],
      [0.0906, -0.926],
      [0.0976, -0.4639],
      [0.1203, 0.9743]
    ]
  },
  '0:3': {
    finger: 'Middle',
    knuckle: [0.1177, 4.5503],
    tips: [
      [0.124, -0.5877],
      [0.1334, -1.0084],
      [0.1468, -0.6305],
      [0.1725, 0.7235]
    ]
  },
  '0:4': {
    finger: 'Middle',
    knuckle: [0.1962, 6.1195],
    tips: [
      [0.1736, 0.235],
      [0.1857, -0.3461],
      [0.205, -0.2252],
      [0.2312, 0.4518]
    ]
  },
  '0:5': {
    finger: 'Middle',
    knuckle: [0.1792, 4.96],
    tips: [
      [0.1814, 0.97],
      [0.2221, 0.3],
      [0.2316, 0.76],
      [0.2264, 2.31]
    ]
  },
  '0:9': {
    finger: 'Ring',
    knuckle: [0.3642, 5.8],
    tips: [
      [0.3338, 0.35],
      [0.3675, -0.4],
      [0.3863, 0.29],
      [0.3947, 2.43]
    ]
  },
  '0:12': {
    finger: 'Ring',
    knuckle: [0.482, 5.42],
    tips: [
      [0.4395, 0.81],
      [0.4709, 0.1],
      [0.4893, 0.58],
      [0.4982, 2.09]
    ]
  },
  '1:1': {
    finger: 'Index',
    knuckle: [0.0248, 5.0504],
    tips: [
      [0.0437, -0.3943],
      [0.0522, -0.7602],
      [0.0707, -0.3595],
      [0.0929, 0.7603]
    ]
  },
  '1:2': {
    finger: 'Index',
    knuckle: [0.0543, 4.6423],
    tips: [
      [0.1069, -0.5341],
      [0.1196, -0.8186],
      [0.1332, -0.69],
      [0.1373, 0.229]
    ]
  },
  '1:3': {
    finger: 'Index',
    knuckle: [0.1123, 4.6424],
    tips: [
      [0.1459, -0.2257],
      [0.1555, -0.5433],
      [0.1707, -0.0263],
      [0.1958, 1.1214]
    ]
  },
  '1:4': {
    finger: 'Pinky',
    knuckle: [0.1635, 5.0409],
    tips: [
      [0.0812, 1.3538],
      [0.1256, -0.2146],
      [0.1563, -0.1492],
      [0.1833, 1.1292]
    ]
  },
  '1:5': {
    finger: 'Pinky',
    knuckle: [0.2184, 4.83],
    tips: [
      [0.1197, 0.74],
      [0.1742, -0.25],
      [0.2058, -0.15],
      [0.2312, 0.94]
    ]
  },
  '1:7': {
    finger: 'Pinky',
    knuckle: [0.3104, 4.92],
    tips: [
      [0.2416, 1.06],
      [0.2772, -0.06],
      [0.2986, 0.16],
      [0.3111, 1.15]
    ]
  },
  '1:9': {
    finger: 'Ring',
    knuckle: [0.3613, 5.86],
    tips: [
      [0.3349, 1.04],
      [0.3726, 0.33],
      [0.3914, 1.07],
      [0.4003, 3.31]
    ]
  },
  '2:1': {
    finger: 'Middle',
    knuckle: [0.0319, 5.5677],
    tips: [
      [0.0439, 0.9525],
      [0.0556, 0.7564],
      [0.0674, 1.1191],
      [0.0836, 2.0064]
    ]
  },
  '2:2': {
    finger: 'Middle',
    knuckle: [0.0672, 5.0506],
    tips: [
      [0.0482, 2.0303],
      [0.0778, 1.962],
      [0.0905, 2.3332],
      [0.1003, 3.6594]
    ]
  },
  '2:3': {
    finger: 'Ring',
    knuckle: [0.1241, 5.5352],
    tips: [
      [0.0633, 2.539],
      [0.1171, 1.3229],
      [0.1366, 2.2019],
      [0.1563, 3.7725]
    ]
  },
  '2:4': {
    finger: 'Pinky',
    knuckle: [0.1788, 5.1295],
    tips: [
      [0.0949, 2.3097],
      [0.1505, 0.7486],
      [0.1733, 0.7004],
      [0.1889, 1.7644]
    ]
  },
  '2:5': {
    finger: 'Pinky',
    knuckle: [0.2171, 5.47],
    tips: [
      [0.1303, 0.31],
      [0.168, -0.46],
      [0.2033, 0.02],
      [0.2297, 1.7]
    ]
  },
  '3:1': {
    finger: 'Index',
    knuckle: [0.0575, 6.5231],
    tips: [
      [0.0356, 3.691],
      [0.0542, 3.3998],
      [0.069, 3.5423],
      [0.093, 4.0082]
    ]
  },
  '3:2': {
    finger: 'Index',
    knuckle: [0.0907, 5.0404],
    tips: [
      [0.1015, 2.0038],
      [0.1219, 1.3523],
      [0.1423, 1.6883],
      [0.1539, 3.0465]
    ]
  },
  '3:3': {
    finger: 'Pinky',
    knuckle: [0.1465, 5.3961],
    tips: [
      [0.0534, 1.896],
      [0.0816, 1.1232],
      [0.119, 0.9441],
      [0.1422, 2.7871]
    ]
  },
  '3:4': {
    finger: 'Pinky',
    knuckle: [0.1934, 5.2395],
    tips: [
      [0.0961, 2.3499],
      [0.1474, 1.1281],
      [0.1815, 1.2498],
      [0.1917, 2.6939]
    ]
  }
}

/** Where each hand from the first to the fourth fret came from. */
export const HAND_POSITION_SOURCES: Record<string, HandPositionSource> = {
  '0:1': {
    kind: 'measured',
    grade: 'C',
    events: 161,
    videos: 6,
    fingerSource: 'landmarks',
    frame: { video: 'wlY6Dvs5bXI', time: 154.621 }
  },
  '0:2': {
    kind: 'measured',
    grade: 'C',
    events: 84,
    videos: 9,
    fingerSource: 'landmarks',
    frame: { video: 'IozdLdEw6OE', time: 291.291 }
  },
  '0:3': {
    kind: 'measured',
    grade: 'C',
    events: 511,
    videos: 11,
    fingerSource: 'landmarks',
    frame: { video: 'IozdLdEw6OE', time: 132.132 }
  },
  '0:4': {
    kind: 'measured',
    grade: 'C',
    events: 52,
    videos: 5,
    fingerSource: 'landmarks',
    frame: { video: 'kn4F3bxMZpg', time: 48.782 }
  },
  '1:1': {
    kind: 'measured',
    grade: 'C',
    events: 106,
    videos: 8,
    fingerSource: 'landmarks',
    frame: { video: 'a_wd9Cp0WNk', time: 189.856 }
  },
  '1:2': {
    kind: 'measured',
    grade: 'C',
    events: 90,
    videos: 6,
    fingerSource: 'landmarks',
    frame: { video: 'kn4F3bxMZpg', time: 76.476 }
  },
  '1:3': {
    kind: 'measured',
    grade: 'C',
    events: 247,
    videos: 7,
    fingerSource: 'landmarks',
    frame: { video: 'IozdLdEw6OE', time: 62.796 }
  },
  '1:4': {
    kind: 'measured',
    grade: 'B',
    events: 77,
    videos: 6,
    fingerSource: 'landmarks+eye',
    frame: { video: 'HpNnkOdei2Y', time: 138.005 }
  },
  '2:1': {
    kind: 'measured',
    grade: 'C',
    events: 45,
    videos: 5,
    fingerSource: 'landmarks',
    frame: { video: 'YD4L9AbfBco', time: 22.155 }
  },
  '2:2': {
    kind: 'measured',
    grade: 'B',
    events: 79,
    videos: 7,
    fingerSource: 'landmarks+eye',
    frame: { video: 'cN4LuJi5lgo', time: 239.973 }
  },
  '2:3': {
    kind: 'measured',
    grade: 'B',
    events: 58,
    videos: 9,
    fingerSource: 'landmarks+eye',
    frame: { video: 'IozdLdEw6OE', time: 95.629 }
  },
  '2:4': {
    kind: 'measured',
    grade: 'C',
    events: 118,
    videos: 5,
    fingerSource: 'landmarks+eye',
    frame: { video: '70SKSwtbr1E', time: 121.388 }
  },
  '3:1': {
    kind: 'measured',
    grade: 'C',
    events: 40,
    videos: 6,
    fingerSource: 'landmarks',
    frame: { video: 'cN4LuJi5lgo', time: 234.968 }
  },
  '3:2': {
    kind: 'measured',
    grade: 'C',
    events: 59,
    videos: 3,
    fingerSource: 'landmarks',
    frame: { video: 'cN4LuJi5lgo', time: 215.015 }
  },
  '3:3': {
    kind: 'measured',
    grade: 'C',
    events: 35,
    videos: 4,
    fingerSource: 'landmarks+eye',
    frame: { video: 'YD4L9AbfBco', time: 67.334 }
  },
  '3:4': {
    kind: 'measured',
    grade: 'B',
    events: 223,
    videos: 3,
    fingerSource: 'landmarks+eye',
    frame: { video: 'cN4LuJi5lgo', time: 208.942 }
  }
}
