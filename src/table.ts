// Table geometry for "Temple of the Golden Idol". Playfield is 600 × 1100
// units; the shooter lane runs up the right edge (x 540–580).
import { Circ, Flipper, Seg, World, makeCirc, makeSeg } from './physics';

export const TABLE_W = 600;
export const TABLE_H = 1100;
export const BALL_R = 12;

export const ARC = { cx: 300, cy: 300, r: 280 };
export const PLUNGER = { x: 560, y: 1048, top: 1060 };
export const SHOOTER_X = 540;

export const BUMPERS = [
  { x: 215, y: 270, r: 26, id: 'bumper0' },
  { x: 325, y: 270, r: 26, id: 'bumper1' },
  { x: 270, y: 352, r: 26, id: 'bumper2' },
];

export const TOP_LANES = [
  { x: 200, y: 150 },
  { x: 260, y: 150 },
  { x: 320, y: 150 },
];
export const LANE_GUIDES = [170, 230, 290, 350];

export const DROPS = [
  { x: 240, y: 560, id: 'drop0' },
  { x: 280, y: 560, id: 'drop1' },
  { x: 320, y: 560, id: 'drop2' },
];

// Three standup targets on a diagonal facing the right flipper.
const STAND_A = { x: 100, y: 720 };
const STAND_B = { x: 152, y: 672 };
export const STANDUPS = [0, 1, 2].map((i) => {
  const t0 = i / 3 + 0.03;
  const t1 = (i + 1) / 3 - 0.03;
  return {
    ax: STAND_A.x + (STAND_B.x - STAND_A.x) * t0,
    ay: STAND_A.y + (STAND_B.y - STAND_A.y) * t0,
    bx: STAND_A.x + (STAND_B.x - STAND_A.x) * t1,
    by: STAND_A.y + (STAND_B.y - STAND_A.y) * t1,
    id: `stand${i}`,
  };
});

export const SCOOP = { x: 120, y: 470, r: 17 };

// Mine-cart ramp: entrance channel, then an elevated path the ball rides.
export const RAMP_MOUTH = { lx: 395, ly: 560, rx: 440, ry: 585 };
export const RAMP_END = { lx: 445, ly: 452, rx: 492, ry: 470 };
export const RAMP_PATH: [number, number][] = [
  [468, 461],
  [492, 360],
  [474, 262],
  [404, 214],
  [300, 202],
  [192, 214],
  [124, 258],
  [94, 350],
  [84, 480],
  [79, 630],
  [76, 776],
];

export const BOULDER_Y = 462;
export const BOULDER_MIN_X = 182;
export const BOULDER_MAX_X = 368;

export const SPINNER = { y: 420, x0: 20, x1: 62 };
export const ORBIT_L = { y: 360, x0: 20, x1: 62 };
export const ORBIT_R = { y: 400, x0: 498, x1: 540 };

export const ROLLOVERS = {
  outL: { x: 39, y: 880 },
  inL: { x: 79, y: 862 },
  inR: { x: 481, y: 862 },
  outR: { x: 521, y: 880 },
};
export const KICKBACK_Y = 1010;

export const SLING_L: [number, number][] = [
  [100, 800],
  [100, 875],
  [155, 912],
];
export const SLING_R: [number, number][] = SLING_L.map(([x, y]) => [560 - x, y]);

export const FLIPPER_L = { x: 190, y: 990 };
export const FLIPPER_R = { x: 370, y: 990 };
export const FLIPPER_LEN = 80;

/** Static wall polylines (rendered as rails/wood). */
export function wallPolylines(): [number, number][][] {
  const arc: [number, number][] = [];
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
    // Orbit inner walls and the deflectors at their exits.
    [
      [62, 300],
      [62, 550],
    ],
    [
      [498, 300],
      [498, 550],
    ],
    [
      [20, 610],
      [68, 628],
    ],
    [
      [540, 610],
      [492, 628],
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
    // Ramp entrance channel.
    [
      [RAMP_MOUTH.lx, RAMP_MOUTH.ly],
      [RAMP_END.lx, RAMP_END.ly],
      [RAMP_END.rx, RAMP_END.ry],
      [RAMP_MOUTH.rx, RAMP_MOUTH.ry],
    ],
    // Roof over the ramp entrance so balls roll off it.
    [
      [498, 432],
      [RAMP_END.lx, RAMP_END.ly],
    ],
    // Shooter-lane floor (plunger tip).
    [
      [SHOOTER_X, PLUNGER.top],
      [580, PLUNGER.top],
    ],
  ];
}

export interface TableParts {
  world: World;
  flipL: Flipper;
  flipR: Flipper;
  drops: Seg[];
  standups: Seg[];
  boulder: Circ;
  gate: Seg;
}

export function buildTable(): TableParts {
  const w = new World();
  for (const line of wallPolylines()) {
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, ay] = line[i];
      const [bx, by] = line[i + 1];
      w.segs.push(makeSeg(ax, ay, bx, by, { r: 4, e: 0.4 }));
    }
  }
  // One-way gate at the top of the shooter lane; solid from above.
  const gate = makeSeg(580, 315, SHOOTER_X, 345, { r: 2, e: 0.2, oneWay: true, id: 'gate' });
  w.segs.push(gate);

  for (const x of LANE_GUIDES) {
    w.segs.push(makeSeg(x, 108, x, 182, { r: 5, e: 0.55 }));
  }

  // Rubber posts.
  const posts: [number, number][] = [
    [58, 800],
    [502, 800],
    [62, 550],
    [498, 550],
    [RAMP_MOUTH.lx, RAMP_MOUTH.ly],
    [RAMP_MOUTH.rx, RAMP_MOUTH.ry],
  ];
  for (const [x, y] of posts) w.circs.push(makeCirc(x, y, 7, { e: 0.7, id: 'post' }));

  for (const b of BUMPERS) w.circs.push(makeCirc(b.x, b.y, b.r, { e: 0.55, kick: 1050, id: b.id }));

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

  const drops = DROPS.map((d) => makeSeg(d.x - 14, d.y, d.x + 14, d.y, { r: 6, e: 0.3, id: d.id }));
  w.segs.push(...drops);

  const standups = STANDUPS.map((s) => makeSeg(s.ax, s.ay, s.bx, s.by, { r: 5, e: 0.35, id: s.id }));
  w.segs.push(...standups);
  // Backing plate so balls cannot slip between the standups.
  w.segs.push(makeSeg(STAND_A.x, STAND_A.y, STAND_B.x, STAND_B.y, { r: 4, e: 0.35 }));

  const boulder = makeCirc((BOULDER_MIN_X + BOULDER_MAX_X) / 2, BOULDER_Y, 24, { e: 0.5, id: 'boulder' });
  boulder.enabled = false;
  w.circs.push(boulder);

  const flipL = new Flipper(FLIPPER_L.x, FLIPPER_L.y, FLIPPER_LEN, 13, 7, 0.55, -0.5, 'flipL');
  const flipR = new Flipper(FLIPPER_R.x, FLIPPER_R.y, FLIPPER_LEN, 13, 7, Math.PI - 0.55, Math.PI + 0.5, 'flipR');
  w.flippers.push(flipL, flipR);

  return { world: w, flipL, flipR, drops, standups, boulder, gate };
}

/** Ramp entrance channel axis, for the climb force and capture test. */
export const RAMP_AXIS = (() => {
  const mx = (RAMP_MOUTH.lx + RAMP_MOUTH.rx) / 2;
  const my = (RAMP_MOUTH.ly + RAMP_MOUTH.ry) / 2;
  const ex = (RAMP_END.lx + RAMP_END.rx) / 2;
  const ey = (RAMP_END.ly + RAMP_END.ry) / 2;
  const len = Math.hypot(ex - mx, ey - my);
  return { mx, my, dx: (ex - mx) / len, dy: (ey - my) / len, len };
})();

/** Sample the elevated ramp path (Catmull-Rom) into evenly spaced points. */
export function sampleRamp(step = 4): { pts: [number, number][]; length: number } {
  const p = RAMP_PATH;
  const raw: [number, number][] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[Math.max(0, i - 1)];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[Math.min(p.length - 1, i + 2)];
    for (let k = 0; k < 20; k++) {
      const t = k / 20;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y =
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      raw.push([x, y]);
    }
  }
  raw.push(p[p.length - 1]);
  const pts: [number, number][] = [raw[0]];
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
