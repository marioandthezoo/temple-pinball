// Table geometry for "Temple of the Golden Idol". Playfield is 600 × 1100
// units; the shooter lane runs up the right edge (x 540–580). This file holds
// what never moves; layouts.ts holds the parts that change with every ball.
import { LAYOUTS, type Layout, type Pt } from './layouts';
import { Circ, Flipper, Seg, World, makeCirc, makeSeg } from './physics';

export const TABLE_W = 600;
export const TABLE_H = 1100;
export const BALL_R = 12;

export const ARC = { cx: 300, cy: 300, r: 280 };
export const PLUNGER = { x: 560, y: 1048, top: 1060 };
export const SHOOTER_X = 540;

/** Pop bumper radius. */
export const BUMPER_R = 26;
/** Top lanes: where the ball trips them, and the guide rails between them. */
export const LANE_Y = 150;
export const laneGuides = (l: Layout): number[] => [l.lanes[0] - 30, ...l.lanes.map((x) => x + 30)];
/** Half the width of a snake target's face. */
export const DROP_W = 14;
export const SCOOP_R = 17;
export const BOULDER_R = 24;

/** The three H-A-T targets, with a small gap between them. */
export function standups(l: Layout): { ax: number; ay: number; bx: number; by: number }[] {
  const { a, b } = l.stand;
  const at = (t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return [0, 1, 2].map((i) => {
    const [ax, ay] = at(i / 3 + 0.03);
    const [bx, by] = at((i + 1) / 3 - 0.03);
    return { ax, ay, bx, by };
  });
}

/** Bottom of the rails beside the orbit lanes. */
const LANE_END = 610;
/** One-way flaps. A ball comes up through them freely; from above they are
 *  solid: the shooter lane stays shut behind a launched ball, and a ball
 *  leaving an orbit is steered back into play instead of down the outlane. */
export const GATES: { a: Pt; b: Pt }[] = [
  { a: [580, 315], b: [SHOOTER_X, 345] },
  { a: [68, 682], b: [20, 660] },
  { a: [540, 660], b: [492, 682] },
];
export const SPINNER = { y: 420, x0: 20, x1: 62 };
export const ORBIT_L = { y: 360, x0: 20, x1: 62 };
export const ORBIT_R = { y: 400, x0: 498, x1: 540 };

export const ROLLOVERS = {
  outL: { x: 39, y: 880 },
  inL: { x: 79, y: 862 },
  inR: { x: 481, y: 862 },
  outR: { x: 521, y: 880 },
};
/** The kicker sits where the left outlane is still too narrow to miss it. */
export const KICKBACK_Y = 930;

export const SLING_L: [number, number][] = [
  [100, 800],
  [100, 875],
  [155, 912],
];
export const SLING_R: [number, number][] = SLING_L.map(([x, y]) => [560 - x, y]);

export const FLIPPER_L = { x: 190, y: 990 };
export const FLIPPER_R = { x: 370, y: 990 };
export const FLIPPER_LEN = 80;

/** Rails that are the same in every layout. The first is the outer wall. */
export function frameWalls(): Pt[][] {
  const arc: Pt[] = [];
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI + (Math.PI * i) / n;
    arc.push([ARC.cx + Math.cos(a) * ARC.r, ARC.cy + Math.sin(a) * ARC.r]);
  }
  return [
    [[20, 1130], ...arc, [580, 1130]],
    [
      [SHOOTER_X, 1130],
      [SHOOTER_X, 345],
    ],
    // Orbit inner walls.
    [
      [62, 300],
      [62, LANE_END],
    ],
    [
      [498, 300],
      [498, LANE_END],
    ],
    // Inlane / outlane dividers flowing into the flippers.
    [
      [58, 800],
      [58, 905],
      [189, 981],
    ],
    [
      [502, 800],
      [502, 905],
      [371, 981],
    ],
    // Shooter-lane floor (plunger tip).
    [
      [SHOOTER_X, PLUNGER.top],
      [580, PLUNGER.top],
    ],
  ];
}

/** Rails that belong to a layout: the ramp entrance channel and any extras. */
export function layoutWalls(l: Layout): Pt[][] {
  const { mouth, end } = l.ramp;
  return [[mouth[0], end[0], end[1], mouth[1]], ...l.walls];
}

/** Rubber posts: at the ends of the side rails and the ramp mouth, plus extras. */
export const FRAME_POSTS: Pt[] = [[58, 800], [502, 800], [62, LANE_END], [498, LANE_END]];
export const layoutPosts = (l: Layout): Pt[] => [...l.ramp.mouth, ...l.posts];

export interface TableParts {
  layout: Layout;
  world: World;
  flipL: Flipper;
  flipR: Flipper;
  drops: Seg[];
  boulder: Circ;
}

export function buildTable(layout: Layout = LAYOUTS[0]): TableParts {
  const w = new World();
  for (const line of [...frameWalls(), ...layoutWalls(layout)]) {
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, ay] = line[i];
      const [bx, by] = line[i + 1];
      w.segs.push(makeSeg(ax, ay, bx, by, { r: 4, e: 0.4 }));
    }
  }
  for (const { a, b } of GATES) w.segs.push(makeSeg(a[0], a[1], b[0], b[1], { r: 2, e: 0.2, oneWay: true, id: 'gate' }));

  for (const x of laneGuides(layout)) {
    w.segs.push(makeSeg(x, 108, x, 182, { r: 5, e: 0.55 }));
  }

  for (const [x, y] of [...FRAME_POSTS, ...layoutPosts(layout)]) w.circs.push(makeCirc(x, y, 7, { e: 0.7, id: 'post' }));
  layout.bumpers.forEach((b, i) => w.circs.push(makeCirc(b.x, b.y, BUMPER_R, { e: 0.55, kick: 1050, id: `bumper${i}` })));

  for (const [sling, id] of [
    [SLING_L, 'slingL'],
    [SLING_R, 'slingR'],
  ] as const) {
    const [top, bot, tip] = sling;
    w.segs.push(makeSeg(top[0], top[1], bot[0], bot[1], { r: 5, e: 0.5 }));
    w.segs.push(makeSeg(bot[0], bot[1], tip[0], tip[1], { r: 5, e: 0.5 }));
    w.segs.push(makeSeg(top[0], top[1], tip[0], tip[1], { r: 6, e: 0.6, kick: 1100, id }));
    for (const [x, y] of sling) w.circs.push(makeCirc(x, y, 7, { e: 0.6 }));
  }

  const drops = layout.drops.map((d, i) => {
    const dx = Math.cos(d.angle) * DROP_W;
    const dy = Math.sin(d.angle) * DROP_W;
    return makeSeg(d.x - dx, d.y - dy, d.x + dx, d.y + dy, { r: 6, e: 0.3, id: `drop${i}` });
  });
  w.segs.push(...drops);

  w.segs.push(...standups(layout).map((s, i) => makeSeg(s.ax, s.ay, s.bx, s.by, { r: 5, e: 0.35, id: `stand${i}` })));
  // Backing plate so balls cannot slip between the standups.
  const { a, b } = layout.stand;
  w.segs.push(makeSeg(a[0], a[1], b[0], b[1], { r: 4, e: 0.35 }));

  const bo = layout.boulder;
  const boulder = makeCirc((bo.x0 + bo.x1) / 2, bo.y, BOULDER_R, { e: 0.5, id: 'boulder' });
  boulder.enabled = false;
  w.circs.push(boulder);

  const flipL = new Flipper(FLIPPER_L.x, FLIPPER_L.y, FLIPPER_LEN, 13, 7, 0.55, -0.5, 'flipL');
  const flipR = new Flipper(FLIPPER_R.x, FLIPPER_R.y, FLIPPER_LEN, 13, 7, Math.PI - 0.55, Math.PI + 0.5, 'flipR');
  w.flippers.push(flipL, flipR);

  return { layout, world: w, flipL, flipR, drops, boulder };
}
