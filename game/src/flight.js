// Cinderwing flight model and sortie logic.
// A forgiving-but-honest amphibian waterbomber: throttle discipline
// buys speed, bank buys turn, the stall bites if you haul the nose
// up slow, and a full water tank makes her heavy. Fuel and hull turn
// every sortie into decisions, not just steering.

import { RINGS, FIRE_SEATS, RUNWAY, terrainHeight, isSea } from './world.js';

export const LIMITS = {
  stallSpeed: 30,      // m/s, flaps down lowers it
  cruiseSpeed: 74,
  maxSpeed: 118,
  ceiling: 1600,
};

export function newSortie(level = 1) {
  const fires = FIRE_SEATS.slice(0, Math.min(2 + level, FIRE_SEATS.length)).map((f, i) => ({
    ...f, z: terrainHeight(f.x, f.y), intensity: 1, doused: false, id: i,
  }));
  return {
    level,
    mode: 'title', // title | fly | paused | landed | crashed | debrief
    time: 0,
    plane: {
      x: -1500, y: -1750, z: 260,
      heading: 0.62, pitch: 0.02, roll: 0,
      speed: 66, throttle: 0.72, vs: 0,
      fuel: 100, water: 0, hull: 100, flaps: false,
      scooping: false, gLoad: 1,
    },
    wind: { dir: 0.9 + level * 0.35, speed: 3 + level * 2.2, gust: 0 },
    rings: RINGS.map(r => ({ ...r, taken: false })),
    fires,
    phase: 'rings', // rings -> scoop -> douse -> land -> done
    score: 0, drops: 0, dropsHit: 0, ringsHit: 0,
    message: '', messageT: 0,
    warning: '', warnT: 0,
    landing: null, crashReason: '',
    particles: [],
    log: [],
  };
}

export function objective(S) {
  if (S.phase === 'rings') {
    const r = S.rings.find(r => !r.taken);
    if (r) return { x: r.x, y: r.y, z: r.z, label: `Thermal ring ${S.ringsHit + 1} of ${S.rings.length}` };
  }
  if (S.phase === 'scoop') return { x: S.plane.x, y: S.plane.y, z: 0, label: 'Skim the sea to scoop water', sea: true };
  if (S.phase === 'douse') {
    const f = S.fires.find(f => !f.doused);
    if (f) return { x: f.x, y: f.y, z: f.z + 40, label: `Douse the fire — ${f.name}` };
  }
  if (S.phase === 'land') return { x: RUNWAY.x, y: RUNWAY.y, z: 30, label: 'Land at Kestrel Strip' };
  return { x: RUNWAY.x, y: RUNWAY.y, z: 30, label: 'Sortie complete' };
}

function say(S, text) { S.message = text; S.messageT = 4.2; S.log.push(text); }

export function stepFlight(S, input, dt, audio) {
  const p = S.plane;
  S.time += dt;
  S.messageT = Math.max(0, S.messageT - dt);
  S.warnT = Math.max(0, S.warnT - dt);

  // --- controls: keys and mouse blend into pitch/roll targets
  const pitchIn = clamp(input.pitch, -1, 1);
  const rollIn = clamp(input.roll, -1, 1);
  p.throttle = clamp(p.throttle + input.throttle * dt * 0.55, 0, 1);
  const stall = LIMITS.stallSpeed - (p.flaps ? 6 : 0) + p.water * 0.05;
  const authority = clamp(p.speed / 55, 0.25, 1.15);
  p.roll += ((rollIn * 1.05) - p.roll) * Math.min(1, dt * 3.2);
  p.pitch += ((pitchIn * 0.52) - p.pitch) * Math.min(1, dt * 2.4 * authority);
  if (p.speed < stall) p.pitch -= dt * 0.55; // nose drops in the stall

  // --- energy: thrust, drag, gravity along the flight path
  const thrust = p.throttle * 15.5 * (p.fuel > 0 ? 1 : 0);
  const drag = 0.00165 * p.speed * p.speed * (p.flaps ? 1.5 : 1) * (1 + Math.abs(p.roll) * 0.35);
  p.speed = clamp(p.speed + (thrust - drag - Math.sin(p.pitch) * 9.81 * 0.92) * dt, 8, 150);
  p.gLoad = 1 / Math.max(0.35, Math.cos(p.roll)) + Math.abs(pitchIn) * 0.4;

  // --- kinematics with wind and gusts
  S.wind.gust = Math.sin(S.time * 0.7) * S.level * 1.4;
  const turnRate = (9.81 * Math.tan(clamp(p.roll, -1.15, 1.15))) / Math.max(24, p.speed);
  p.heading += turnRate * dt + input.rudder * dt * 0.22;
  const climb = Math.sin(p.pitch) * p.speed - Math.max(0, stall - p.speed) * 0.55;
  p.vs += (climb - p.vs) * Math.min(1, dt * 2.6);
  const wx = Math.sin(S.wind.dir) * (S.wind.speed + S.wind.gust);
  const wy = Math.cos(S.wind.dir) * (S.wind.speed + S.wind.gust);
  p.x += (Math.sin(p.heading) * p.speed * Math.cos(p.pitch) + wx) * dt;
  p.y += (Math.cos(p.heading) * p.speed * Math.cos(p.pitch) + wy) * dt;
  p.z = Math.min(LIMITS.ceiling, p.z + p.vs * dt);

  // --- consumables
  p.fuel = Math.max(0, p.fuel - dt * (0.16 + p.throttle * 0.5));
  if (p.speed > LIMITS.maxSpeed) {
    p.hull = Math.max(0, p.hull - dt * 2.4);
    warn(S, 'OVERSPEED — airframe complaining', audio);
  }
  if (p.speed < stall + 3 && p.z > terrainHeight(p.x, p.y) + 60) warn(S, 'STALL — nose down, add power', audio);
  if (p.fuel < 18 && p.fuel > 0) warn(S, 'LOW FUEL — Kestrel Strip is home', audio);
  if (p.fuel <= 0) warn(S, 'ENGINE OUT — glide her home', audio);

  updateScoop(S, dt, audio);
  updateRings(S, audio);
  updateFires(S, dt);
  updateParticles(S, dt);
  checkGround(S, audio);
}

function warn(S, text, audio) {
  if (S.warning !== text || S.warnT <= 0) { S.warning = text; S.warnT = 1.6; audio?.warn(); }
}

function updateScoop(S, dt, audio) {
  const p = S.plane;
  const skimming = isSea(p.x, p.y) && p.z < 16 && p.speed > 42 && p.speed < 92 && Math.abs(p.roll) < 0.35;
  p.scooping = skimming && p.water < 100;
  if (p.scooping) {
    p.water = Math.min(100, p.water + dt * 34);
    p.speed -= dt * 3.2; // the scoop drags
    spawnSpray(S, 3);
    if (p.water >= 100 && S.phase === 'scoop') {
      S.phase = 'douse'; S.score += 150;
      say(S, 'Tank full — 6,000 litres aboard. Now the fires.');
      audio?.scoop();
    }
  }
}

function updateRings(S, audio) {
  const p = S.plane;
  for (const r of S.rings) {
    if (r.taken) continue;
    const d = Math.hypot(p.x - r.x, p.y - r.y, p.z - r.z);
    if (d < r.r) {
      r.taken = true; S.ringsHit++; S.score += 200;
      say(S, `Ring threaded (${S.ringsHit}/${S.rings.length}) — thermal lift, +200`);
      p.z += 6; audio?.ring();
      if (S.phase === 'rings' && S.rings.every(q => q.taken)) {
        S.phase = 'scoop';
        say(S, 'Ridge cleared. Skim the lagoon low and slow to scoop.');
      }
    }
  }
}

function updateFires(S, dt) {
  for (const f of S.fires) {
    if (f.doused) continue;
    f.intensity = Math.min(1.25, f.intensity + dt * 0.004); // fires grow
    if (Math.random() < dt * 22) {
      S.particles.push({
        kind: 'smoke', x: f.x + (Math.random() - 0.5) * 60, y: f.y + (Math.random() - 0.5) * 60,
        z: f.z + 30 + Math.random() * 40, vx: Math.sin(S.wind.dir) * 9, vy: Math.cos(S.wind.dir) * 9,
        vz: 16 + Math.random() * 10, life: 5 + Math.random() * 3, size: 26 + Math.random() * 30,
      });
    }
  }
}

export function dropWater(S, audio) {
  const p = S.plane;
  if (p.water < 20 || S.mode !== 'fly') return false;
  p.water = 0; S.drops++;
  for (let i = 0; i < 130; i++) {
    S.particles.push({
      kind: 'water',
      x: p.x + (Math.random() - 0.5) * 14, y: p.y + (Math.random() - 0.5) * 14, z: p.z - 4,
      vx: Math.sin(p.heading) * p.speed * 0.92 + (Math.random() - 0.5) * 7,
      vy: Math.cos(p.heading) * p.speed * 0.92 + (Math.random() - 0.5) * 7,
      vz: p.vs - 2 - Math.random() * 4, life: 9, size: 4.5 + Math.random() * 5,
    });
  }
  audio?.drop();
  // judge the drop where the water lands: lead the target by fall time
  const fall = Math.sqrt(Math.max(1, 2 * Math.max(10, p.z - terrainHeight(p.x, p.y))) / 9.81);
  const lx = p.x + Math.sin(p.heading) * p.speed * fall * 0.8;
  const ly = p.y + Math.cos(p.heading) * p.speed * fall * 0.8;
  let best = null, bestD = 1e9;
  for (const f of S.fires) {
    if (f.doused) continue;
    const d = Math.hypot(lx - f.x, ly - f.y);
    if (d < bestD) { bestD = d; best = f; }
  }
  if (best && bestD < 240) {
    const power = clamp(1.25 - bestD / 240, 0.25, 1.2);
    best.intensity -= power;
    S.dropsHit++;
    if (best.intensity <= 0.12) {
      best.doused = true; S.score += 500;
      say(S, `${best.name} is OUT. Steam and silence. +500`);
      audio?.doused();
      for (let i = 0; i < 40; i++) S.particles.push({
        kind: 'steam', x: best.x + (Math.random() - 0.5) * 130, y: best.y + (Math.random() - 0.5) * 130,
        z: best.z + 26, vx: 0, vy: 0, vz: 22 + Math.random() * 14, life: 4, size: 30 + Math.random() * 26,
      });
      if (S.fires.every(f => f.doused)) {
        S.phase = 'land';
        say(S, 'All fires out. Bring her home to Kestrel Strip.');
      } else if (S.phase === 'douse') {
        S.phase = 'scoop';
        say(S, 'Tank empty — back to the lagoon for another scoop.');
      }
    } else {
      S.score += 180;
      say(S, `Good hit on ${best.name} — it is weakening. Scoop again.`);
      if (S.phase === 'douse') S.phase = 'scoop';
    }
  } else {
    say(S, 'The drop fell wide. Lead the fire — water keeps your speed.');
    if (S.phase === 'douse') S.phase = 'scoop';
  }
  return true;
}

function spawnSpray(S, n) {
  const p = S.plane;
  for (let i = 0; i < n; i++) S.particles.push({
    kind: 'spray', x: p.x - Math.sin(p.heading) * 16, y: p.y - Math.cos(p.heading) * 16, z: 3,
    vx: -Math.sin(p.heading) * 12 + (Math.random() - 0.5) * 16,
    vy: -Math.cos(p.heading) * 12 + (Math.random() - 0.5) * 16,
    vz: 9 + Math.random() * 11, life: 1.1, size: 3 + Math.random() * 4,
  });
}

function updateParticles(S, dt) {
  for (const q of S.particles) {
    q.life -= dt;
    if (q.kind === 'water') q.vz -= 9.81 * dt;
    q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    if (q.kind === 'smoke' || q.kind === 'steam') q.size += dt * 13;
  }
  S.particles = S.particles.filter(q => q.life > 0 && q.z > -5);
  if (S.particles.length > 1400) S.particles.splice(0, S.particles.length - 1400);
}

function checkGround(S, audio) {
  const p = S.plane;
  const ground = Math.max(0, terrainHeight(p.x, p.y));
  if (p.z > ground + 7) return;
  // runway geometry
  const dx = p.x - RUNWAY.x, dy = p.y - RUNWAY.y;
  const along = dx * Math.sin(RUNWAY.heading) + dy * Math.cos(RUNWAY.heading);
  const across = dx * Math.cos(RUNWAY.heading) - dy * Math.sin(RUNWAY.heading);
  const onStrip = Math.abs(along) < RUNWAY.halfLen && Math.abs(across) < RUNWAY.halfWid + 8;
  const headingErr = Math.abs(angleDiff(p.heading, RUNWAY.heading));
  const headingErrRev = Math.abs(angleDiff(p.heading, RUNWAY.heading + Math.PI));
  const aligned = Math.min(headingErr, headingErrRev) < 0.32;

  if (isSea(p.x, p.y) && p.z <= 9) {
    // water contact: a scoop skim, or a ditching
    if (p.speed > 42 && p.speed < 95 && Math.abs(p.roll) < 0.4 && p.vs > -10) {
      p.z = Math.max(p.z, 8);
      return;
    }
    return crash(S, 'She ditched hard and broke a float. Skim flatter, slower.', audio);
  }
  if (onStrip && aligned && p.speed < 62 && p.vs > -6.5 && Math.abs(p.roll) < 0.3) {
    const smoothness = clamp(1 - Math.abs(p.vs) / 6.5, 0, 1);
    const centreline = clamp(1 - Math.abs(across) / RUNWAY.halfWid, 0, 1);
    const grade = smoothness * 0.6 + centreline * 0.4;
    S.landing = { grade, vs: p.vs, across };
    S.score += Math.round(300 + grade * 500 + p.hull * 2 + p.fuel);
    S.mode = S.phase === 'land' || S.phase === 'done' ? 'debrief' : 'landed';
    p.z = ground + 7; p.speed = 0; p.throttle = 0;
    audio?.thud(); audio?.fanfare();
    say(S, grade > 0.8 ? 'Butter. The strip crew applauds.' : 'Down safe. She will fly again.');
    return;
  }
  if (onStrip && !aligned) return crash(S, 'Across the strip, not along it. Line up on the numbers.', audio);
  if (p.speed >= 62 && onStrip) return crash(S, 'Too fast — she floated, porpoised, and dug in. Flaps, slower.', audio);
  crash(S, ground > 60 ? 'Terrain. The ridge always wins that argument.' : 'A rough arrival in the scrub. The strip is marked and lit.', audio);
}

function crash(S, reason, audio) {
  S.mode = 'crashed';
  S.crashReason = reason;
  audio?.thud();
}

export function angleDiff(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
