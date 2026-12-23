// Neon Harbor circuit: a closed spline loop around the docks.
// Control points trace a harbor ring — long quay straight, lighthouse hairpin,
// container chicane, and a bridge sweep back to the start gantry.
export const CTRL = [
  [0, -900], [520, -880], [900, -640], [980, -260], [760, 40], [880, 380],
  [640, 700], [240, 820], [-220, 760], [-560, 900], [-920, 640], [-980, 220],
  [-760, -60], [-900, -420], [-620, -780], [-260, -860],
];
export const ROAD_HALF = 150;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Dense sampled centerline with cumulative arc length.
export const PTS = [];
{
  const n = CTRL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CTRL[(i - 1 + n) % n], p1 = CTRL[i], p2 = CTRL[(i + 1) % n], p3 = CTRL[(i + 2) % n];
    for (let j = 0; j < 40; j++) PTS.push(catmull(p0, p1, p2, p3, j / 40));
  }
}
export const SEG = [], CUM = [0];
let total = 0;
for (let i = 0; i < PTS.length; i++) {
  const a = PTS[i], b = PTS[(i + 1) % PTS.length];
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  SEG.push(d); total += d; CUM.push(total);
}
export const TRACK_LEN = total;

// Point + heading at arc distance s (wraps), offset sideways by lat.
export function at(s, lat = 0) {
  s = ((s % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
  let lo = 0, hi = PTS.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (CUM[m + 1] < s) lo = m + 1; else hi = m; }
  const i = lo % PTS.length, a = PTS[i], b = PTS[(i + 1) % PTS.length];
  const t = SEG[i] ? (s - CUM[i]) / SEG[i] : 0;
  const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return { x: x - Math.sin(ang) * lat, y: y + Math.cos(ang) * lat, ang };
}

// Nearest centerline distance for a world point near a hint index.
export function nearest(x, y, hint) {
  let best = 1e18, bi = hint;
  for (let k = -60; k <= 60; k++) {
    const i = ((hint + k) % PTS.length + PTS.length) % PTS.length;
    const dx = PTS[i][0] - x, dy = PTS[i][1] - y, d = dx * dx + dy * dy;
    if (d < best) { best = d; bi = i; }
  }
  return { idx: bi, dist: Math.sqrt(best), s: CUM[bi] };
}

// Item boxes and boost pads placed along the lap.
export const ITEM_SPOTS = [];
for (const f of [0.08, 0.24, 0.42, 0.58, 0.74, 0.9])
  for (const lat of [-80, 0, 80]) ITEM_SPOTS.push({ s: f * TRACK_LEN, lat });
export const BOOST_SPOTS = [0.16, 0.5, 0.82].map(f => ({ s: f * TRACK_LEN, lat: 0 }));
