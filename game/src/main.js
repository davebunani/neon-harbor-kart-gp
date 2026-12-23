// Neon Harbor Kart GP — 3-lap kart race around a neon harbor at night.
// Player + 5 AI rivals, item boxes (turbo / shield / EMP), boost pads,
// minimap, lap counter, live position. Keyboard + mouse, fully offline.
import { PTS, TRACK_LEN, ROAD_HALF, at, nearest, ITEM_SPOTS, BOOST_SPOTS } from './track.js';
import { audioInit, engineSound, toggleMute, sfx } from './audio.js';

const cv = document.getElementById('game'), g = cv.getContext('2d');
const statusEl = document.getElementById('status');
let W = 1280, H = 800;
function resize() { W = cv.width = innerWidth; H = cv.height = innerHeight; }
addEventListener('resize', resize); resize();

const q = new URLSearchParams(location.search);
const SHOT = q.get('shot');
let seed = +(q.get('seed') || 1);
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }

const LAPS = 3;
const RIVALS = [
  { name: 'CAPT. VOLT', color: '#ff5470', skill: 0.985 },
  { name: 'MIRA TIDE', color: '#37e0c8', skill: 0.97 },
  { name: 'JUNIPER', color: '#8be04e', skill: 0.955 },
  { name: 'OLD BRASS', color: '#ffb03a', skill: 0.94 },
  { name: 'PIP', color: '#b78bff', skill: 0.925 },
];
const ITEMS = [
  { id: 'turbo', label: 'TURBO', icon: '»', color: '#ffd23a' },
  { id: 'shield', label: 'SHIELD', icon: '⬡', color: '#37e0c8' },
  { id: 'emp', label: 'EMP', icon: 'ϟ', color: '#ff5470' },
];

let screen = 'title'; // title | grid | race | finish
let karts = [], items = [], particles = [], floaters = [];
let raceT = 0, countT = 0, msg = '', msgT = 0, finished = [], shake = 0;
let cam = { x: 0, y: 0, zoom: 0.62 };
const keys = {};
let mouse = { down: false, x: 0 };

function makeKart(name, color, isPlayer, skill, gridSlot) {
  const row = Math.floor(gridSlot / 2), col = gridSlot % 2;
  const s = -40 - row * 95, lat = col === 0 ? -70 : 70;
  const p = at(s, lat);
  return {
    name, color, isPlayer, skill, x: p.x, y: p.y, ang: p.ang, speed: 0,
    s, lat, idx: 0, lap: 1, prog: s, item: null, boostT: 0, shieldT: 0,
    stunT: 0, done: false, finishT: 0, wob: rnd() * 6.28, drift: 0,
  };
}
function resetRace() {
  seed = +(q.get('seed') || 1);
  karts = [makeKart('YOU', '#ffd23a', true, 1, 5)];
  RIVALS.forEach((r, i) => karts.push(makeKart(r.name, r.color, false, r.skill, i)));
  items = ITEM_SPOTS.map(sp => ({ ...sp, taken: 0 }));
  particles = []; floaters = []; finished = [];
  raceT = 0; countT = 3.6; msg = ''; msgT = 0;
  const p = karts[0]; cam.x = p.x; cam.y = p.y;
}
const player = () => karts[0];
function positionOf(k) {
  const sorted = [...karts].sort((a, b) => (b.done ? 1e9 - b.finishT : b.prog) - (a.done ? 1e9 - a.finishT : a.prog));
  return sorted.indexOf(k) + 1;
}
function say(t) { statusEl.textContent = t; }
function banner(t, dur = 2.2) { msg = t; msgT = dur; say(t); }

function giveItem(k) {
  if (k.item) return;
  k.item = ITEMS[Math.floor(rnd() * 3)];
  if (k.isPlayer) { sfx.item(); banner('ITEM: ' + k.item.label + '  —  SPACE / click to use', 1.6); }
}
function useItem(k) {
  if (!k.item || k.done) return;
  const it = k.item; k.item = null;
  if (it.id === 'turbo') { k.boostT = Math.max(k.boostT, 2.2); if (k.isPlayer) sfx.boost(); }
  if (it.id === 'shield') { k.shieldT = 6; }
  if (it.id === 'emp') {
    if (k.isPlayer) sfx.emp();
    for (const o of karts) {
      if (o === k || o.done) continue;
      const d = Math.hypot(o.x - k.x, o.y - k.y);
      if (d < 620 && o.shieldT <= 0) { o.stunT = Math.max(o.stunT, 1.5); burst(o.x, o.y, '#ff5470', 16); }
      else if (d < 620) burst(o.x, o.y, '#37e0c8', 10);
    }
    if (k.isPlayer) banner('EMP BLAST!', 1.4);
  }
  burst(k.x, k.y, it.color, 14);
}
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.28, v = 60 + rnd() * 240;
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7, color, r: 3 + rnd() * 5 });
  }
}

function stepKart(k, dt) {
  if (k.done) { k.speed = Math.max(0, k.speed - 200 * dt); }
  const near = nearest(k.x, k.y, k.idx); k.idx = near.idx;
  const offroad = near.dist > ROAD_HALF;
  k.boostT = Math.max(0, k.boostT - dt);
  k.shieldT = Math.max(0, k.shieldT - dt);
  k.stunT = Math.max(0, k.stunT - dt);
  const top = (k.boostT > 0 ? 760 : 520) * (offroad ? 0.45 : 1) * (k.isPlayer ? 1 : k.skill);
  if (k.isPlayer && screen === 'race' && countT <= 0 && !k.done) {
    const up = keys.ArrowUp || keys.KeyW, down = keys.ArrowDown || keys.KeyS;
    if (up || mouse.down) k.speed += 430 * dt;
    else if (down) k.speed -= 560 * dt;
    else k.speed -= 90 * dt;
    let steer = 0;
    if (keys.ArrowLeft || keys.KeyA) steer -= 1;
    if (keys.ArrowRight || keys.KeyD) steer += 1;
    if (mouse.down && mouse.x) steer += Math.max(-1, Math.min(1, (mouse.x - W / 2) / (W / 3)));
    const grip = Math.min(1, Math.abs(k.speed) / 200);
    k.ang += steer * 2.5 * grip * dt * (k.speed < 0 ? -1 : 1);
    k.drift = steer * grip;
  } else if (!k.isPlayer && screen === 'race' && countT <= 0 && !k.done) {
    // AI: chase a point ahead on the racing line, rubber-band gently.
    const gap = player().prog - k.prog;
    const pace = top * (1 + Math.max(-0.04, Math.min(0.07, gap / 9000)));
    k.speed += (pace - k.speed) * Math.min(1, dt * 1.6);
    k.wob += dt * 0.7;
    const targetLat = Math.sin(k.wob + k.prog / 700) * 75;
    const tp = at(k.prog + 260, targetLat);
    const want = Math.atan2(tp.y - k.y, tp.x - k.x);
    let d = want - k.ang;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    k.ang += Math.max(-2.4 * dt, Math.min(2.4 * dt, d * 4 * dt));
    if (k.item && rnd() < dt * 0.25) useItem(k);
  }
  if (k.stunT > 0) k.speed = Math.max(0, k.speed - 700 * dt);
  k.speed = Math.max(-140, Math.min(top + (k.boostT > 0 ? 60 : 0), k.speed));
  if (!k.isPlayer || screen !== 'race') k.speed = Math.max(0, k.speed);
  k.x += Math.cos(k.ang) * k.speed * dt;
  k.y += Math.sin(k.ang) * k.speed * dt;
  // Progress along track (unwrap near start line).
  const sNow = near.s;
  let ds = sNow - (((k.prog % TRACK_LEN) + TRACK_LEN) % TRACK_LEN);
  if (ds > TRACK_LEN / 2) ds -= TRACK_LEN;
  if (ds < -TRACK_LEN / 2) ds += TRACK_LEN;
  if (Math.abs(ds) < 400) k.prog += ds;
  const newLap = Math.floor(k.prog / TRACK_LEN) + 1;
  if (newLap > k.lap && !k.done) {
    k.lap = newLap;
    if (k.lap > LAPS) {
      k.done = true; k.finishT = raceT; finished.push(k);
      if (k.isPlayer) { screen = 'finish'; sfx[positionOf(k) === 1 ? 'win' : 'lose'](); }
      else if (finished.length >= karts.length - 1 && !player().done) { /* keep racing */ }
    } else if (k.isPlayer) {
      sfx.lap();
      banner(k.lap === LAPS ? 'FINAL LAP!' : 'LAP ' + k.lap + ' / ' + LAPS, 2);
    }
  }
  // Pickups.
  if (!k.done && countT <= 0) {
    for (const it of items) {
      if (it.taken > raceT) continue;
      const p = at(it.s, it.lat);
      if (Math.hypot(p.x - k.x, p.y - k.y) < 62) { it.taken = raceT + 6; giveItem(k); }
    }
    for (const b of BOOST_SPOTS) {
      const p = at(b.s, b.lat);
      if (Math.hypot(p.x - k.x, p.y - k.y) < 95 && k.boostT < 0.4) {
        k.boostT = 1.4; if (k.isPlayer) sfx.boost(); burst(k.x, k.y, '#37e0c8', 10);
      }
    }
  }
  if (k.boostT > 0 && rnd() < 0.75)
    particles.push({ x: k.x - Math.cos(k.ang) * 34, y: k.y - Math.sin(k.ang) * 34, vx: -Math.cos(k.ang) * 160, vy: -Math.sin(k.ang) * 160, life: 0.4, color: '#37e0c8', r: 7 });
}
function collisions() {
  for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
    const a = karts[i], b = karts[j];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d > 0 && d < 62) {
      const push = (62 - d) / 2, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
      const avg = (a.speed + b.speed) / 2;
      a.speed = avg * 0.94; b.speed = avg * 0.94;
      if (a.isPlayer || b.isPlayer) { sfx.bump(); shake = Math.min(8, shake + 4); }
    }
  }
}
function step(dt) {
  if (screen === 'race' || screen === 'finish') {
    if (countT > 0) {
      const before = Math.ceil(countT);
      countT -= dt;
      if (Math.ceil(countT) !== before && countT > 0) sfx.count();
      if (countT <= 0) { sfx.go(); banner('GO!', 1.1); }
    } else raceT += dt;
    for (const k of karts) stepKart(k, dt);
    collisions();
    const p = player();
    cam.x += (p.x + Math.cos(p.ang) * 130 - cam.x) * Math.min(1, dt * 4);
    cam.y += (p.y + Math.sin(p.ang) * 130 - cam.y) * Math.min(1, dt * 4);
    engineSound(Math.abs(p.speed) / 760, screen === 'race');
  }
  msgT = Math.max(0, msgT - dt);
  shake = Math.max(0, shake - dt * 26);
  for (const pt of particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt; }
  particles = particles.filter(p => p.life > 0);
}

// ---------- drawing ----------
function rr(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function text(t, x, y, size, color, align = 'center', weight = 800) {
  g.font = weight + ' ' + size + 'px system-ui, sans-serif';
  g.textAlign = align; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(2,8,20,.75)'; g.fillText(t, x + 3, y + 3);
  g.fillStyle = color; g.fillText(t, x, y);
}
function worldToScreen(x, y) {
  return [W / 2 + (x - cam.x) * cam.zoom, H / 2 + (y - cam.y) * cam.zoom];
}
function drawWater() {
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0a1e3d'); grad.addColorStop(1, '#061426');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  // moonlit water sparkles (deterministic grid)
  g.fillStyle = 'rgba(90,200,230,.16)';
  const stepPx = 90;
  const ox = ((-cam.x * cam.zoom) % stepPx + stepPx) % stepPx;
  const oy = ((-cam.y * cam.zoom) % stepPx + stepPx) % stepPx;
  for (let x = ox; x < W; x += stepPx) for (let y = oy; y < H; y += stepPx)
    g.fillRect(x + ((x * 7 + y * 13) % 40), y, 26, 3);
}
function pathTrack(width, style) {
  g.beginPath();
  PTS.forEach((p, i) => {
    const [x, y] = worldToScreen(p[0], p[1]);
    i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  });
  g.closePath();
  g.lineWidth = width * cam.zoom; g.strokeStyle = style;
  g.lineJoin = 'round'; g.stroke();
}
function drawHarbor() {
  // container stacks + cranes + lighthouse as harbor dressing inside/outside loop
  const boxes = [[-420, -300, '#c94f6d'], [-300, -180, '#2e8b9a'], [300, 240, '#c98a2e'], [430, 120, '#3f7fbf'],
    [-80, 380, '#7a5fb0'], [120, -420, '#2e9a6b'], [-1400, 300, '#c94f6d'], [1400, -500, '#2e8b9a'], [200, 1350, '#c98a2e']];
  for (const [bx, by, c] of boxes) {
    const [x, y] = worldToScreen(bx, by), s = cam.zoom;
    g.save(); g.translate(x, y); g.rotate(0.4);
    g.fillStyle = c; g.fillRect(-90 * s, -34 * s, 180 * s, 68 * s);
    g.fillStyle = 'rgba(255,255,255,.18)';
    for (let i = -3; i <= 3; i++) g.fillRect(i * 24 * s - 3 * s, -34 * s, 6 * s, 68 * s);
    g.restore();
  }
  // lighthouse with sweeping beam
  const [lx, ly] = worldToScreen(0, -80), s = cam.zoom, t = performance.now() / 1400;
  g.save(); g.translate(lx, ly);
  const beam = g.createLinearGradient(0, 0, Math.cos(t) * 700 * s, Math.sin(t) * 700 * s);
  beam.addColorStop(0, 'rgba(255,240,170,.35)'); beam.addColorStop(1, 'rgba(255,240,170,0)');
  g.fillStyle = beam; g.beginPath(); g.moveTo(0, 0);
  g.lineTo(Math.cos(t - 0.16) * 700 * s, Math.sin(t - 0.16) * 700 * s);
  g.lineTo(Math.cos(t + 0.16) * 700 * s, Math.sin(t + 0.16) * 700 * s); g.closePath(); g.fill();
  g.fillStyle = '#e8eef7'; g.beginPath(); g.arc(0, 0, 46 * s, 0, 7); g.fill();
  g.fillStyle = '#ff5470'; g.beginPath(); g.arc(0, 0, 46 * s, 0.4, 2.2); g.lineTo(0, 0); g.fill();
  g.fillStyle = '#ffe9a3'; g.beginPath(); g.arc(0, 0, 17 * s, 0, 7); g.fill();
  g.restore();
}
function drawTrack() {
  pathTrack(ROAD_HALF * 2 + 46, '#0d2c4a');           // quay edge
  pathTrack(ROAD_HALF * 2 + 26, '#37e0c8');           // neon kerb glow
  pathTrack(ROAD_HALF * 2, '#22314d');                // asphalt
  pathTrack(ROAD_HALF * 2 - 90, '#27395a');
  // dashed center line
  g.save(); g.setLineDash([26 * cam.zoom, 34 * cam.zoom]);
  pathTrack(7, 'rgba(255,233,163,.85)'); g.restore();
  // start/finish checker strip + gantry
  const a = at(0, -ROAD_HALF), b = at(0, ROAD_HALF);
  const [ax, ay] = worldToScreen(a.x, a.y), [bx, by] = worldToScreen(b.x, b.y);
  const cells = 10;
  for (let i = 0; i < cells; i++) for (let j = 0; j < 2; j++) {
    const t0 = i / cells, x = ax + (bx - ax) * t0, y = ay + (by - ay) * t0;
    g.fillStyle = (i + j) % 2 ? '#f4f7fb' : '#101826';
    g.save(); g.translate(x, y); g.rotate(Math.atan2(by - ay, bx - ax));
    g.fillRect(0, j * 22 * cam.zoom - 22 * cam.zoom, Math.hypot(bx - ax, by - ay) / cells, 22 * cam.zoom);
    g.restore();
  }
  text('🏁 START / FINISH', (ax + bx) / 2, (ay + by) / 2 - 120 * cam.zoom, Math.max(15, 30 * cam.zoom), '#ffe9a3');
  // boost pads
  for (const bsp of BOOST_SPOTS) {
    const p = at(bsp.s, bsp.lat), [x, y] = worldToScreen(p.x, p.y);
    g.save(); g.translate(x, y); g.rotate(p.ang); g.scale(cam.zoom, cam.zoom);
    g.fillStyle = 'rgba(55,224,200,.85)';
    for (let i = 0; i < 3; i++) {
      g.beginPath(); g.moveTo(-40 + i * 36, -52); g.lineTo(6 + i * 36, 0); g.lineTo(-40 + i * 36, 52);
      g.lineTo(-18 + i * 36, 0); g.closePath(); g.fill();
    }
    g.restore();
  }
  // item boxes
  const bob = Math.sin(performance.now() / 300) * 6;
  for (const it of items) {
    if (it.taken > raceT) continue;
    const p = at(it.s, it.lat), [x, y] = worldToScreen(p.x, p.y);
    const s = 30 * cam.zoom;
    g.save(); g.translate(x, y + bob * cam.zoom); g.rotate(performance.now() / 900);
    g.fillStyle = '#ffd23a'; rr(-s, -s, s * 2, s * 2, 8 * cam.zoom); g.fill();
    g.fillStyle = '#ff8a3a'; rr(-s * 0.62, -s * 0.62, s * 1.24, s * 1.24, 6 * cam.zoom); g.fill();
    g.restore();
    text('?', x, y + bob * cam.zoom, 40 * cam.zoom, '#fff7dd');
  }
}
function drawKart(k) {
  const [x, y] = worldToScreen(k.x, k.y), s = cam.zoom;
  g.save(); g.translate(x, y); g.rotate(k.ang); g.scale(s, s);
  g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(4, 10, 46, 30, 0, 0, 7); g.fill();
  // wheels
  g.fillStyle = '#0c1220';
  for (const [wx, wy] of [[26, -30], [26, 30], [-28, -32], [-28, 32]]) { rr(wx - 13, wy - 9, 26, 18, 6); g.fill(); }
  // body
  g.fillStyle = k.color; rr(-42, -27, 88, 54, 18); g.fill();
  g.fillStyle = 'rgba(255,255,255,.35)'; rr(8, -27, 38, 54, 16); g.fill();
  g.fillStyle = '#12233f'; rr(-16, -19, 34, 38, 12); g.fill();       // cockpit
  g.fillStyle = '#ffe0bd'; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill(); // helmet
  g.fillStyle = k.color; g.beginPath(); g.arc(0, 0, 13, Math.PI * 0.6, Math.PI * 1.7); g.fill();
  g.fillStyle = '#0c1220'; rr(-52, -34, 12, 68, 5); g.fill();        // spoiler
  g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(46, -16, 6, 0, 7); g.arc(46, 16, 6, 0, 7); g.fill();
  if (k.shieldT > 0) {
    g.strokeStyle = 'rgba(55,224,200,.9)'; g.lineWidth = 5;
    g.beginPath(); g.arc(0, 0, 62, 0, 7); g.stroke();
  }
  if (k.stunT > 0) text('ϟ', 0, -58, 44, '#ff5470');
  g.restore();
  // name tag
  text(k.isPlayer ? '▼ YOU' : k.name, x, y - 58 * s, Math.max(13, 21 * s), k.isPlayer ? '#ffd23a' : '#dbeafe');
}
function drawMinimap() {
  const mw = 230, mh = 200, mx = W - mw - 22, my = 22;
  g.fillStyle = 'rgba(4,14,30,.78)'; rr(mx, my, mw, mh, 16); g.fill();
  g.strokeStyle = 'rgba(55,224,200,.6)'; g.lineWidth = 2; rr(mx, my, mw, mh, 16); g.stroke();
  const px = x => mx + mw / 2 + x * 0.085, py = y => my + mh / 2 + y * 0.085;
  g.beginPath();
  PTS.forEach((p, i) => i === 0 ? g.moveTo(px(p[0]), py(p[1])) : g.lineTo(px(p[0]), py(p[1])));
  g.closePath(); g.lineWidth = 9; g.strokeStyle = '#33507e'; g.stroke();
  g.lineWidth = 2; g.strokeStyle = '#37e0c8'; g.stroke();
  for (const k of karts) {
    g.fillStyle = k.color; g.beginPath();
    g.arc(px(k.x), py(k.y), k.isPlayer ? 7 : 5, 0, 7); g.fill();
    if (k.isPlayer) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
  }
  text('HARBOR MAP', mx + mw / 2, my + 16, 15, '#9fd8ef');
}
function fmtTime(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + s.toFixed(1).padStart(4, '0');
}
function drawHUD() {
  const p = player(), pos = positionOf(p);
  const ord = ['1st', '2nd', '3rd', '4th', '5th', '6th'][pos - 1];
  // position + lap, top-left, huge
  g.fillStyle = 'rgba(4,14,30,.78)'; rr(22, 22, 330, 132, 18); g.fill();
  g.strokeStyle = '#ffd23a'; g.lineWidth = 3; rr(22, 22, 330, 132, 18); g.stroke();
  text(ord, 112, 78, 74, pos === 1 ? '#ffd23a' : '#ffffff');
  text('LAP ' + Math.min(p.lap, LAPS) + ' / ' + LAPS, 252, 56, 40, '#37e0c8');
  text('⏱ ' + fmtTime(raceT), 252, 108, 32, '#dbeafe');
  // speed, bottom-right
  const kmh = Math.round(Math.abs(p.speed) * 0.36);
  g.fillStyle = 'rgba(4,14,30,.78)'; rr(W - 252, H - 128, 230, 106, 18); g.fill();
  text(kmh + '', W - 168, H - 82, 62, p.boostT > 0 ? '#37e0c8' : '#ffffff');
  text('km/h', W - 78, H - 62, 24, '#9fd8ef');
  if (p.boostT > 0) text('BOOST!', W - 137, H - 140, 28, '#37e0c8');
  // item slot, bottom-left
  g.fillStyle = 'rgba(4,14,30,.82)'; rr(22, H - 140, 118, 118, 18); g.fill();
  g.strokeStyle = p.item ? p.item.color : 'rgba(160,190,220,.4)'; g.lineWidth = 4;
  rr(22, H - 140, 118, 118, 18); g.stroke();
  if (p.item) {
    text(p.item.icon, 81, H - 98, 58, p.item.color);
    text(p.item.label, 81, H - 48, 22, '#ffffff');
  } else text('ITEM', 81, H - 82, 24, '#7d97b5');
  drawMinimap();
  if (countT > 0 && screen === 'race') {
    text(Math.ceil(countT) + '', W / 2, H / 2 - 90, 170, '#ffd23a');
    text('GET READY…', W / 2, H / 2 + 40, 44, '#ffffff');
  } else if (msgT > 0) text(msg, W / 2, 196, 52, '#ffe9a3');
}
function drawScene() {
  g.save();
  if (shake) g.translate((rnd() - 0.5) * shake, (rnd() - 0.5) * shake);
  drawWater(); drawHarbor(); drawTrack();
  for (const pt of particles) {
    const [x, y] = worldToScreen(pt.x, pt.y);
    g.globalAlpha = Math.max(0, pt.life); g.fillStyle = pt.color;
    g.beginPath(); g.arc(x, y, pt.r * cam.zoom, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
  [...karts].sort((a, b) => a.y - b.y).forEach(drawKart);
  g.restore();
}
function panel(w, h) {
  g.fillStyle = 'rgba(3,10,24,.72)'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(7,24,48,.94)'; rr(W / 2 - w / 2, H / 2 - h / 2, w, h, 26); g.fill();
  g.strokeStyle = '#37e0c8'; g.lineWidth = 3; rr(W / 2 - w / 2, H / 2 - h / 2, w, h, 26); g.stroke();
}
function drawTitle() {
  drawScene();
  g.fillStyle = 'rgba(3,10,24,.45)'; g.fillRect(0, 0, W, H);
  text('⚓ NEON HARBOR', W / 2, H / 2 - 190, 96, '#37e0c8');
  text('KART GP 🏎', W / 2, H / 2 - 92, 110, '#ffd23a');
  text('3 laps · 6 karts · item boxes · boost pads · one harbor champion', W / 2, H / 2 - 8, 30, '#dbeafe');
  const bw = 430, bh = 78, bx = W / 2 - bw / 2, by = H / 2 + 42;
  g.fillStyle = '#ffd23a'; rr(bx, by, bw, bh, 20); g.fill();
  text('▶  START RACE', W / 2, by + bh / 2, 40, '#12233f');
  text('WASD / arrows drive · SPACE use item · mouse hold = gas + steer · M mute', W / 2, by + bh + 46, 25, '#9fd8ef');
  text('Grab ? boxes for TURBO, SHIELD or an EMP blast. Cross the finish first!', W / 2, by + bh + 86, 25, '#9fd8ef');
}
function drawFinish() {
  drawScene(); drawHUD();
  panel(640, 560);
  const p = player(), pos = positionOf(p);
  const ord = ['1st', '2nd', '3rd', '4th', '5th', '6th'][pos - 1];
  text(pos === 1 ? '🏆 YOU WIN!' : '🏁 FINISH ' + ord, W / 2, H / 2 - 196, 72, pos === 1 ? '#ffd23a' : '#ffffff');
  text('Your time  ' + fmtTime(p.finishT || raceT), W / 2, H / 2 - 128, 34, '#37e0c8');
  const order = [...karts].sort((a, b) => positionOf(a) - positionOf(b));
  order.forEach((k, i) => {
    const y = H / 2 - 66 + i * 52;
    g.fillStyle = k.color; g.beginPath(); g.arc(W / 2 - 220, y, 15, 0, 7); g.fill();
    text((i + 1) + '.  ' + k.name, W / 2 - 188, y, 34, k.isPlayer ? '#ffd23a' : '#dbeafe', 'left');
    text(k.done ? fmtTime(k.finishT) : 'racing…', W / 2 + 238, y, 30, '#9fd8ef', 'right');
  });
  text('ENTER / click — race again', W / 2, H / 2 + 240, 30, '#ffe9a3');
}
function draw() {
  if (screen === 'title') drawTitle();
  else if (screen === 'finish') drawFinish();
  else { drawScene(); drawHUD(); }
}

// ---------- flow / input ----------
function startRace() { audioInit(); resetRace(); screen = 'race'; say('Race started. Three laps.'); }
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  audioInit();
  if (e.code === 'KeyM') banner(toggleMute() ? 'MUTED' : 'SOUND ON', 1);
  if (screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) startRace();
  else if (screen === 'finish' && e.code === 'Enter') startRace();
  else if (screen === 'race' && e.code === 'Space') useItem(player());
});
addEventListener('keyup', e => keys[e.code] = false);
cv.addEventListener('pointerdown', e => {
  audioInit(); mouse.down = true; mouse.x = e.clientX;
  if (screen === 'title' || screen === 'finish') startRace();
});
addEventListener('pointermove', e => mouse.x = e.clientX);
addEventListener('pointerup', () => { mouse.down = false; mouse.x = 0; });
cv.addEventListener('dblclick', () => { if (screen === 'race') useItem(player()); });

// ---------- staged screenshot scenes (real renders of the game) ----------
resetRace();
if (SHOT === 'title') {
  screen = 'title';
  // stage karts mid-harbor behind the title
  karts.forEach((k, i) => { const p = at(300 + i * 130, (i % 3 - 1) * 80); k.x = p.x; k.y = p.y; k.ang = p.ang; });
  cam.x = at(520, 0).x; cam.y = at(520, 0).y;
} else if (SHOT === 'grid') {
  screen = 'race'; countT = 2.4;
  const p = at(60, 0); cam.x = p.x; cam.y = p.y; cam.zoom = 0.58;
} else if (SHOT === 'race') {
  screen = 'race'; countT = 0; raceT = 64.2;
  const base = TRACK_LEN * 1.32;
  const spots = [[260, -40, 'turbo'], [430, 70, null], [60, 60, null], [-160, -80, null], [-380, -60, null], [-600, 30, null]];
  karts.forEach((k, i) => {
    const [ds, lat, item] = spots[i];
    const p = at(base + ds, lat);
    k.x = p.x; k.y = p.y; k.ang = p.ang; k.prog = base + ds; k.lap = 2; k.speed = 480;
    k.idx = nearest(k.x, k.y, 0).idx;
    if (item) k.item = ITEMS[0];
    if (i === 1) k.shieldT = 5;
  });
  player().boostT = 1.6;
  const p = player(); cam.x = p.x + Math.cos(p.ang) * 130; cam.y = p.y + Math.sin(p.ang) * 130;
  banner('LAP 2 — chase the pack!', 9);
} else if (SHOT === 'finish') {
  screen = 'finish'; countT = 0; raceT = 178.4;
  karts.forEach((k, i) => {
    const p = at(-i * 160, (i % 2 ? 70 : -70));
    k.x = p.x; k.y = p.y; k.ang = p.ang; k.lap = 4;
    k.prog = TRACK_LEN * 3 - i * 160; k.done = i < 4; k.finishT = 172.6 + i * 3.1;
  });
  finished = karts.slice(0, 4);
  const p = at(80, 0); cam.x = p.x; cam.y = p.y;
}

let last = performance.now(), acc = 0;
if (SHOT) setTimeout(() => window.__shotReady = true, 350);
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (SHOT) { draw(); return; }
  acc += dt;
  while (acc >= 1 / 60) { step(1 / 60); acc -= 1 / 60; }
  draw();
}
requestAnimationFrame(frame);
