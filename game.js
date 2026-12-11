"use strict";

const G = 9.81;
const DT = 1 / 120;
const BOULE_R = 0.0375;
const JACK_R = 0.02;
const HAND_Z = 0.6;
const WIN_SCORE = 13;
const CHARGE_MS = 1300;
const COURT_L = 15;
const COURT_W = 4;
const CIRCLE = { x: 1, y: 2 };
const JACK_ZONE = { xMin: 4.5, xMax: 12, yMin: 0.4, yMax: 3.6 };
const POINTER_CAP = 4.5;
const TIR_SKID_T = 0.45;
const TIR_SKID_K = 8;

const THROW_KINDS = {
  pointer: { minLand: 0.6, addLand: 4.4, airT: 0.8, keep: 1 },
  tirer: { minLand: 3.5, addLand: 8, airT: 0.55, keep: 0.35 }
};

const TEAM_STYLES = [
  { main: "#cfd3da", dark: "#848892", stripe: "#4a4e58" },
  { main: "#4a4038", dark: "#241f1b", stripe: "#d05a2a" }
];
const JACK_STYLE = { main: "#f5c531", dark: "#b8860b" };

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const COURTS = [
  {
    id: "boulodrome",
    name: "Boulodrome municipal",
    desc: "Surface lisse et parfaitement plate. Les boules roulement loin et droit : idéal pour pointer précis.",
    pente: "Nulle",
    surface: "Granulat lisse",
    mu: 1.4,
    rough: 0.06,
    rest: 0.75,
    rollCap: 7,
    slope: { x: 0, y: 0 },
    bumps: [],
    colors: { base: [187, 158, 112], shade: 26, speck: [141, 114, 74], speckCount: 4200 },
    decor: "gravel",
    wood: [96, 66, 40],
    seed: 11
  },
  {
    id: "place",
    name: "Place du village",
    desc: "Dalles de pierre dures, légère pente dans la longueur. Ça roule vite et loin.",
    pente: "Légère, dans la longueur",
    surface: "Dalles de pierre",
    mu: 1.3,
    rough: 0.14,
    rest: 0.8,
    rollCap: 7,
    slope: { x: 0.02, y: 0 },
    bumps: [
      { amp: 0.006, kx: 1.3, ky: 2.6, px: 0.7, py: 1.9 },
      { amp: 0.004, kx: 3.1, ky: 1.2, px: 2.4, py: 0.3 }
    ],
    colors: { base: [186, 180, 168], shade: 22, speck: [150, 143, 130], speckCount: 2600 },
    decor: "tiles",
    wood: [110, 84, 58],
    seed: 23
  },
  {
    id: "camping",
    name: "Terrain de camping",
    desc: "Herbe molle et creusée : ça roule peu, ça dévie souvent et les rebonds sont morts.",
    pente: "Douce, en longueur et en largeur",
    surface: "Herbe irrégulière",
    mu: 3.4,
    rough: 1.15,
    rest: 0.4,
    rollCap: 5,
    slope: { x: 0.012, y: 0.01 },
    bumps: [
      { amp: 0.02, kx: 2.4, ky: 4.2, px: 1.1, py: 0.6 },
      { amp: 0.014, kx: 5.2, ky: 2.8, px: 4.2, py: 2.2 }
    ],
    colors: { base: [126, 150, 82], shade: 32, speck: [98, 122, 62], speckCount: 6500 },
    decor: "grass",
    wood: [96, 66, 40],
    seed: 37
  },
  {
    id: "pins",
    name: "Coin des pins",
    desc: "Sol rapide tapissé d'aiguilles, avec une forte pente latérale : gardez vos lignes !",
    pente: "Forte, en travers",
    surface: "Aiguilles de pin",
    mu: 1.7,
    rough: 0.55,
    rest: 0.6,
    rollCap: 6,
    slope: { x: 0, y: 0.035 },
    bumps: [{ amp: 0.012, kx: 3.4, ky: 1.8, px: 2.9, py: 1.3 }],
    colors: { base: [156, 130, 88], shade: 26, speck: [122, 100, 64], speckCount: 3800 },
    decor: "needles",
    wood: [88, 70, 44],
    seed: 53
  }
];

function makeHeight(def) {
  const slope = def.slope;
  const bumps = def.bumps;
  def.grad = (x, y) => {
    let gx = slope.x;
    let gy = slope.y;
    for (const b of bumps) {
      const sx = Math.sin(x * b.kx + b.px);
      const cx = Math.cos(x * b.kx + b.px);
      const sy = Math.sin(y * b.ky + b.py);
      const cy = Math.cos(y * b.ky + b.py);
      gx += b.amp * b.kx * cx * sy;
      gy += b.amp * sx * b.ky * cy;
    }
    return [gx, gy];
  };
  def.h = (x, y) => {
    let v = slope.x * x + slope.y * y;
    for (const b of bumps) v += b.amp * Math.sin(x * b.kx + b.px) * Math.sin(y * b.ky + b.py);
    return v;
  };
  return def;
}

function throwParams(kind, power) {
  const t = THROW_KINDS[kind];
  return { land: t.minLand + t.addLand * power, airT: t.airT, keep: t.keep };
}

function landingSpeed(kind, power, def) {
  const p = throwParams(kind, power);
  let v = (p.land / p.airT) * p.keep;
  if (kind === "pointer") v = Math.min(v, POINTER_CAP);
  if (v > def.rollCap) v = def.rollCap;
  return { p, v };
}

function previewStop(kind, power, def) {
  const { p, v } = landingSpeed(kind, power, def);
  return { land: p.land, airT: p.airT, roll: (v * v) / (2 * def.mu) };
}

function solvePower(kind, total, def) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const pv = previewStop(kind, mid, def);
    if (pv.land + pv.roll < total) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

function makeBody(kind, power, dir, def) {
  const p = throwParams(kind, power);
  const sp = p.land / p.airT;
  const capV = kind === "pointer" ? POINTER_CAP : Infinity;
  const keep = p.keep * Math.min(1, capV / sp);
  return {
    x: CIRCLE.x + dir.x * 0.12,
    y: CIRCLE.y + dir.y * 0.12,
    z: HAND_Z,
    vx: dir.x * sp,
    vy: dir.y * sp,
    vz: 0.5 * G * p.airT - HAND_Z / p.airT,
    air: true,
    rest: false,
    dead: false,
    out: false,
    keep,
    cap: def.rollCap,
    kind,
    skidT: 0,
    skidPending: kind === "tirer",
    bounces: 0
  };
}

function collide(a, b, rest) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  const rSum = a.r + b.r;
  if (d2 >= rSum * rSum) return 0;
  const d = Math.sqrt(d2) || 1e-9;
  const nx = dx / d;
  const ny = dy / d;
  const invA = 1 / a.mass;
  const invB = 1 / b.mass;
  const invSum = invA + invB;
  const overlap = rSum - d;
  a.x -= nx * overlap * (invA / invSum);
  a.y -= ny * overlap * (invA / invSum);
  b.x += nx * overlap * (invB / invSum);
  b.y += ny * overlap * (invB / invSum);
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return 0;
  const imp = (-(1 + rest) * vn) / invSum;
  a.vx -= imp * nx * invA;
  a.vy -= imp * ny * invA;
  b.vx += imp * nx * invB;
  b.vy += imp * ny * invB;
  return -vn;
}

function stepBodies(bodies, def, rng, onImpact) {
  rng = rng || Math.random;
  for (const b of bodies) {
    if (b.dead) continue;
    if (b.air) {
      b.x += b.vx * DT;
      b.y += b.vy * DT;
      b.z += b.vz * DT;
      b.vz -= G * DT;
      if (b.z <= 0) {
        b.z = 0;
        const sp = Math.hypot(b.vx, b.vy);
        let capped = sp * b.keep;
        if (capped > b.cap) capped = b.cap;
        if (sp > 1e-6) {
          const k = capped / sp;
          b.vx *= k;
          b.vy *= k;
        }
        if (b.vz < -5 && b.bounces < 2) {
          b.vz = -b.vz * 0.35;
          b.bounces++;
          if (onImpact) onImpact(Math.abs(b.vz));
        } else {
          b.air = false;
          b.vz = 0;
          if (b.skidPending) {
            b.skidT = TIR_SKID_T;
            b.skidPending = false;
          }
          if (onImpact) onImpact(1.5);
        }
      }
    } else {
      let sp = Math.hypot(b.vx, b.vy);
      if (sp < 0.05) {
        b.vx = 0;
        b.vy = 0;
        b.rest = true;
        continue;
      }
      b.rest = false;
      const gr = def.grad(b.x, b.y);
      b.vx += -G * gr[0] * DT;
      b.vy += -G * gr[1] * DT;
      sp = Math.hypot(b.vx, b.vy);
      if (b.skidT > 0) b.skidT -= DT;
      const skid = b.skidT > 0 ? TIR_SKID_K : 1;
      const dec = (b.isJack ? def.mu * 0.9 : def.mu) * skid * DT;
      const k = Math.max(0, sp - dec) / (sp || 1);
      b.vx *= k;
      b.vy *= k;
      const rough = def.rough * (b.isJack ? 0.7 : 1);
      if (rough > 0) {
        sp = Math.hypot(b.vx, b.vy);
        const jit = (rng() * 2 - 1) * rough * sp * DT * 2.2;
        if (sp > 1e-6) {
          const px = -b.vy / sp;
          const py = b.vx / sp;
          b.vx += px * jit;
          b.vy += py * jit;
        }
      }
      b.x += b.vx * DT;
      b.y += b.vy * DT;
    }
    if (b.x < 0 || b.x > COURT_L || b.y < 0 || b.y > COURT_W) {
      b.dead = true;
      b.rest = true;
      if (b.isJack) b.out = true;
    }
  }
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (a.dead) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (b.dead) continue;
      const imp = collide(a, b, def.rest);
      if (imp > 0.3 && onImpact) onImpact(imp);
    }
  }
}

function computeMeneResult(boules, jack) {
  if (jack.out || jack.dead) return { nulle: true, winner: null, points: [0, 0] };
  const dists = [[], []];
  for (const b of boules) {
    if (b.dead) continue;
    if (b.x < 0 || b.x > COURT_L || b.y < 0 || b.y > COURT_W) continue;
    dists[b.team].push(Math.hypot(b.x - jack.x, b.y - jack.y));
  }
  dists[0].sort((a, b) => a - b);
  dists[1].sort((a, b) => a - b);
  if (!dists[0].length && !dists[1].length) return { nulle: true, winner: null, points: [0, 0] };
  if (!dists[1].length) return { nulle: false, winner: 0, points: [dists[0].length, 0] };
  if (!dists[0].length) return { nulle: false, winner: 1, points: [0, dists[1].length] };
  if (dists[0][0] <= dists[1][0]) {
    let n = 0;
    for (const d of dists[0]) {
      if (d < dists[1][0]) n++;
      else break;
    }
    return { nulle: false, winner: 0, points: [n, 0] };
  }
  let n = 0;
  for (const d of dists[1]) {
    if (d < dists[0][0]) n++;
    else break;
  }
  return { nulle: false, winner: 1, points: [0, n] };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    G, DT, BOULE_R, JACK_R, HAND_Z, WIN_SCORE, CHARGE_MS,
    COURT_L, COURT_W, CIRCLE, JACK_ZONE, THROW_KINDS, TEAM_STYLES, JACK_STYLE,
    COURTS, mulberry32, makeHeight, throwParams, previewStop, solvePower, POINTER_CAP, makeBody,
    collide, stepBodies, computeMeneResult
  };
}
