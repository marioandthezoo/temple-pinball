// The parts of the table that move: every new ball is served onto a different
// layout. The outer walls, side lanes, slingshots, flippers and shooter lane
// are the same in all of them (see table.ts).

export type Pt = [number, number];

/** Position and direction (radians) of an arrow light or a sign. */
export interface Mark {
  x: number;
  y: number;
  angle: number;
}

export interface LayoutDef {
  id: string;
  /** Shown on the dot-matrix display: at most 21 characters. */
  name: string;
  /** Centres of the A-R-K lanes, 60 apart. */
  lanes: [number, number, number];
  bumpers: { x: number; y: number }[];
  /** Snake targets: centre and direction of each face (0 = horizontal). */
  drops: [Mark, Mark, Mark];
  /** The three H-A-T targets share the line from `a` to `b`. `shift` slides
   *  their lights along it, to clear a wall. */
  stand: { a: Pt; b: Pt; shift?: number };
  /** `kick` is the direction the ball is thrown back out: chosen so that it
   *  comes down to a flipper, whichever snakes are standing. */
  scoop: { x: number; y: number; kick: number };
  /** The entrance channel narrows from the two mouth corners to the two end
   *  corners; from there the ball rides `path` to an inlane. `light` is how
   *  far its arrow sits past the mouth (default: 44 in front of it). */
  ramp: { mouth: [Pt, Pt]; end: [Pt, Pt]; path: Pt[]; light?: number };
  /** Extra rails, such as the roof that sheds balls off the ramp entrance. */
  walls: Pt[][];
  /** Rubber posts beyond those at the wall ends and the ramp mouth. */
  posts: Pt[];
  /** The boulder rolls along `y` between x0 and x1. */
  boulder: { y: number; x0: number; x1: number };
  /** Shot arrows. */
  arrows: { scoop: Mark; drops: Mark };
  signs: { scoop: Mark; drops: Mark; ramp: Mark; locks: Pt };
}

export interface Layout extends LayoutDef {
  /** Centre line of the ramp entrance: start, unit direction, length. */
  axis: { mx: number; my: number; dx: number; dy: number; len: number };
  /** The elevated track as evenly spaced points. */
  track: { pts: Pt[]; length: number };
}

const UP = -Math.PI / 2;

const TEMPLE: LayoutDef = {
  id: 'temple',
  name: 'THE GOLDEN TEMPLE',
  lanes: [200, 260, 320],
  bumpers: [
    { x: 215, y: 270 },
    { x: 325, y: 270 },
    { x: 270, y: 352 },
  ],
  drops: [
    { x: 240, y: 560, angle: 0 },
    { x: 280, y: 560, angle: 0 },
    { x: 320, y: 560, angle: 0 },
  ],
  stand: { a: [98, 652], b: [138, 604] },
  scoop: { x: 120, y: 470, kick: 0.83 },
  ramp: {
    mouth: [[395, 560], [440, 585]],
    end: [[445, 452], [492, 470]],
    path: [[468, 461], [492, 360], [474, 262], [404, 214], [300, 202], [192, 214], [124, 258], [94, 350], [84, 480], [79, 630], [76, 776]],
  },
  walls: [[[498, 432], [445, 452]]],
  posts: [],
  boulder: { y: 462, x0: 182, x1: 368 },
  arrows: { scoop: { x: 172, y: 548, angle: -2.17 }, drops: { x: 280, y: 628, angle: UP } },
  signs: {
    scoop: { x: 144, y: 510, angle: 0 },
    drops: { x: 280, y: 588, angle: 0 },
    ramp: { x: 401, y: 500, angle: -1.14 },
    locks: [164, 438],
  },
};

const CAVERN: LayoutDef = {
  id: 'cavern',
  name: 'THE SERPENT CAVERN',
  lanes: [240, 300, 360],
  bumpers: [
    { x: 140, y: 325 },
    { x: 212, y: 260 },
    { x: 238, y: 350 },
  ],
  drops: [
    { x: 366, y: 552, angle: 0.36 },
    { x: 403, y: 566, angle: 0.36 },
    { x: 440, y: 580, angle: 0.36 },
  ],
  stand: { a: [186, 588], b: [246, 566], shift: -13 },
  scoop: { x: 124, y: 474, kick: 1.28 },
  ramp: {
    mouth: [[244, 626], [316, 626]],
    end: [[256, 512], [304, 512]],
    path: [[280, 512], [282, 400], [306, 290], [372, 226], [440, 262], [470, 350], [480, 480], [483, 630], [484, 776]],
    light: 22,
  },
  walls: [[[256, 512], [280, 486], [304, 512]]],
  posts: [],
  boulder: { y: 430, x0: 170, x1: 420 },
  arrows: { scoop: { x: 160, y: 570, angle: -1.93 }, drops: { x: 384, y: 626, angle: -1.19 } },
  signs: {
    scoop: { x: 148, y: 514, angle: 0 },
    drops: { x: 394, y: 592, angle: 0.36 },
    ramp: { x: 280, y: 643, angle: 0 },
    locks: [174, 442],
  },
};

const MINE: LayoutDef = {
  id: 'mine',
  name: 'THE LOST MINE',
  lanes: [186, 246, 306],
  bumpers: [
    { x: 326, y: 284 },
    { x: 420, y: 316 },
    { x: 350, y: 384 },
  ],
  drops: [
    { x: 114, y: 588, angle: -0.36 },
    { x: 150, y: 574, angle: -0.36 },
    { x: 186, y: 560, angle: -0.36 },
  ],
  stand: { a: [314, 566], b: [370, 548] },
  scoop: { x: 436, y: 474, kick: 2.52 },
  ramp: {
    mouth: [[217, 596], [275, 584]],
    end: [[198, 484], [246, 474]],
    path: [[222, 478], [204, 380], [214, 270], [290, 206], [390, 214], [452, 268], [476, 370], [482, 500], [484, 640], [484, 776]],
  },
  walls: [[[198, 484], [228, 452], [246, 474]]],
  posts: [],
  boulder: { y: 466, x0: 306, x1: 384 },
  arrows: { scoop: { x: 384, y: 604, angle: -1.19 }, drops: { x: 181, y: 635, angle: -1.95 } },
  signs: {
    scoop: { x: 420, y: 514, angle: 0 },
    drops: { x: 160, y: 604, angle: -0.36 },
    ramp: { x: 281, y: 522, angle: 1.31 },
    locks: [394, 438],
  },
};

const WELL: LayoutDef = {
  id: 'well',
  name: 'THE HIDDEN WELL',
  lanes: [220, 280, 340],
  bumpers: [
    { x: 280, y: 236 },
    { x: 204, y: 298 },
    { x: 356, y: 298 },
    { x: 280, y: 352 },
  ],
  drops: [
    { x: 216, y: 588, angle: -0.2 },
    { x: 280, y: 568, angle: 0 },
    { x: 344, y: 588, angle: 0.2 },
  ],
  stand: { a: [376, 548], b: [430, 572] },
  scoop: { x: 280, y: 480, kick: 1.72 },
  ramp: {
    mouth: [[120, 585], [165, 560]],
    end: [[68, 470], [115, 452]],
    path: [[92, 461], [70, 360], [88, 262], [156, 214], [270, 202], [380, 214], [448, 262], [474, 360], [482, 500], [484, 640], [484, 776]],
  },
  walls: [[[62, 432], [115, 452]]],
  posts: [],
  boulder: { y: 434, x0: 178, x1: 382 },
  arrows: { scoop: { x: 280, y: 532, angle: UP }, drops: { x: 280, y: 628, angle: UP } },
  signs: {
    scoop: { x: 324, y: 498, angle: 0 },
    drops: { x: 280, y: 594, angle: 0 },
    ramp: { x: 158, y: 500, angle: 1.14 },
    locks: [206, 488],
  },
};

/** The same table seen in a mirror, about the playfield's centre line. */
function mirrored(d: LayoutDef, id: string, name: string): LayoutDef {
  const X = (x: number) => 560 - x;
  const P = ([x, y]: Pt): Pt => [X(x), y];
  const turn = (a: number) => Math.PI - a;
  const arrow = (m: Mark): Mark => ({ x: X(m.x), y: m.y, angle: turn(m.angle) });
  // Text and flat faces lean the other way instead of turning upside down.
  const lean = (m: Mark): Mark => ({ x: X(m.x), y: m.y, angle: -m.angle });
  return {
    id,
    name,
    lanes: [X(d.lanes[2]), X(d.lanes[1]), X(d.lanes[0])],
    bumpers: d.bumpers.map((b) => ({ x: X(b.x), y: b.y })),
    drops: [lean(d.drops[2]), lean(d.drops[1]), lean(d.drops[0])],
    stand: { a: P(d.stand.b), b: P(d.stand.a), shift: -(d.stand.shift ?? 0) },
    scoop: { x: X(d.scoop.x), y: d.scoop.y, kick: turn(d.scoop.kick) },
    ramp: {
      mouth: [P(d.ramp.mouth[1]), P(d.ramp.mouth[0])],
      end: [P(d.ramp.end[1]), P(d.ramp.end[0])],
      path: d.ramp.path.map(P),
      light: d.ramp.light,
    },
    walls: d.walls.map((w) => w.map(P)),
    posts: d.posts.map(P),
    boulder: { y: d.boulder.y, x0: X(d.boulder.x1), x1: X(d.boulder.x0) },
    arrows: { scoop: arrow(d.arrows.scoop), drops: arrow(d.arrows.drops) },
    signs: { scoop: lean(d.signs.scoop), drops: lean(d.signs.drops), ramp: lean(d.signs.ramp), locks: P(d.signs.locks) },
  };
}

/** Sample the elevated ramp path (Catmull-Rom) into evenly spaced points. */
function sampleTrack(p: Pt[], step: number): { pts: Pt[]; length: number } {
  const raw: Pt[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[Math.max(0, i - 1)];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[Math.min(p.length - 1, i + 2)];
    const at = (n: 0 | 1, t: number) =>
      0.5 * (2 * p1[n] + (p2[n] - p0[n]) * t + (2 * p0[n] - 5 * p1[n] + 4 * p2[n] - p3[n]) * t * t + (3 * p1[n] - p0[n] - 3 * p2[n] + p3[n]) * t * t * t);
    for (let k = 0; k < 20; k++) raw.push([at(0, k / 20), at(1, k / 20)]);
  }
  raw.push(p[p.length - 1]);
  const pts: Pt[] = [raw[0]];
  let acc = 0;
  let length = 0;
  for (let i = 1; i < raw.length; i++) {
    const d = Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
    acc += d;
    length += d;
    if (acc >= step) {
      pts.push(raw[i]);
      acc = 0;
    }
  }
  pts.push(raw[raw.length - 1]);
  return { pts, length };
}

/** Work out the parts of a layout that follow from its definition. */
export function makeLayout(d: LayoutDef): Layout {
  const mid = ([a, b]: [Pt, Pt]): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const [mx, my] = mid(d.ramp.mouth);
  const [ex, ey] = mid(d.ramp.end);
  const len = Math.hypot(ex - mx, ey - my);
  return {
    ...d,
    axis: { mx, my, dx: (ex - mx) / len, dy: (ey - my) / len, len },
    track: sampleTrack(d.ramp.path, 3),
  };
}

export const LAYOUTS: Layout[] = [
  TEMPLE,
  mirrored(TEMPLE, 'temple2', 'THE MIRROR TOMB'),
  CAVERN,
  mirrored(CAVERN, 'cavern2', 'THE BURIED SHRINE'),
  MINE,
  mirrored(MINE, 'mine2', 'THE RIVER OF GOLD'),
  WELL,
  mirrored(WELL, 'well2', 'THE FORGOTTEN RUINS'),
].map(makeLayout);
