// Cinderwing renderer: a software-projected chase view on canvas.
// Terrain is a heightfield mesh painted far-to-near, the aircraft is
// drawn as a lit vector amphibian in frame, and the HUD carries the
// instruments a pilot actually scans: compass ribbon, speed and
// altitude tapes, fuel / water / hull gauges, mission banner, map.

import { terrainHeight, RUNWAY, VOLCANO, BOATS, LIGHTHOUSE, compassName } from './world.js';
import { objective, clamp } from './flight.js';

const W = 1280, H = 720, FOCAL = 625;
const SUN = { dir: [-0.55, 0.62, 0.56] };

export function makeCamera(S) {
  const p = S.plane;
  const pitch = p.pitch - 0.035;
  const f = [Math.sin(p.heading) * Math.cos(pitch), Math.cos(p.heading) * Math.cos(pitch), Math.sin(pitch)];
  const r0 = [Math.cos(p.heading), -Math.sin(p.heading), 0];
  const u0 = [r0[1] * f[2] - r0[2] * f[1], r0[2] * f[0] - r0[0] * f[2], r0[0] * f[1] - r0[1] * f[0]];
  const roll = p.roll * 0.58;
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const r = r0.map((v, i) => v * cr - u0[i] * sr);
  const u = r0.map((v, i) => v * sr + u0[i] * cr);
  const pos = [p.x - f[0] * 48 + u0[0] * 9, p.y - f[1] * 48 + u0[1] * 9, p.z - f[2] * 48 + 9];
  return { pos, f, r, u, roll };
}

function project(cam, x, y, z) {
  const dx = x - cam.pos[0], dy = y - cam.pos[1], dz = z - cam.pos[2];
  const cz = dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2];
  if (cz < 4) return null;
  const cx = dx * cam.r[0] + dy * cam.r[1] + dz * cam.r[2];
  const cy = dx * cam.u[0] + dy * cam.u[1] + dz * cam.u[2];
  return { x: W / 2 + (cx / cz) * FOCAL, y: H / 2 - (cy / cz) * FOCAL, z: cz, s: FOCAL / cz };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach((pt, i) => i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function renderScene(ctx, S, world) {
  const cam = makeCamera(S);
  drawSky(ctx, S, cam);
  drawSea(ctx, cam);
  drawTerrain(ctx, S, cam);
  drawRunway(ctx, S, cam);
  drawTrees(ctx, cam, world.trees);
  drawBoatsAndLight(ctx, S, cam);
  drawParticles(ctx, S, cam, ['smoke', 'steam']);
  drawFires(ctx, S, cam);
  drawRings(ctx, S, cam);
  drawClouds(ctx, S, cam, world.clouds);
  drawPlaneShadow(ctx, S, cam);
  drawPlane(ctx, S, cam);
  drawParticles(ctx, S, cam, ['water', 'spray']);
  return cam;
}

function drawSky(ctx, S, cam) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  const dusk = clamp((S.level - 1) * 0.22, 0, 0.55);
  g.addColorStop(0, dusk > 0.3 ? '#2c3e63' : '#2e6ea8');
  g.addColorStop(0.45, dusk > 0.3 ? '#7d6a8e' : '#7db8d9');
  g.addColorStop(0.72, '#f6c98b');
  g.addColorStop(1, '#f9e3b8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // sun disc with glow, projected from its world direction
  const sp = project(cam, cam.pos[0] + SUN.dir[0] * 9000, cam.pos[1] + SUN.dir[1] * 9000, cam.pos[2] + SUN.dir[2] * 9000);
  if (sp) {
    const glow = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, 260);
    glow.addColorStop(0, 'rgba(255,236,190,0.95)');
    glow.addColorStop(0.18, 'rgba(255,205,130,0.55)');
    glow.addColorStop(1, 'rgba(255,205,130,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sp.x - 270, sp.y - 270, 540, 540);
    ctx.beginPath(); ctx.arc(sp.x, sp.y, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3d0'; ctx.fill();
  }
}

function drawSea(ctx, cam) {
  // sea fills everything below the (rolled) horizon
  const horizonY = H / 2 + Math.tan(Math.asin(clamp(cam.f[2], -0.9, 0.9))) * FOCAL * 0.9;
  ctx.save();
  ctx.translate(W / 2, horizonY);
  ctx.rotate(cam.roll);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#7fb6c4');
  g.addColorStop(0.25, '#2e7d96');
  g.addColorStop(1, '#14586e');
  ctx.fillStyle = g;
  ctx.fillRect(-W, 0, W * 2, H * 1.6);
  ctx.restore();
}

function terrainColor(h, slope, x, y) {
  const n = hash2(Math.round(x / 90), Math.round(y / 90)) * 0.14 - 0.07;
  const shade = clamp(0.82 + slope * 0.5 + n, 0.55, 1.18);
  let base;
  if (h < 3) base = [232, 207, 154];        // sand
  else if (h < 55) base = [104, 168, 82];  // pasture
  else if (h < 170) base = [52, 116, 64];  // forest
  else if (h < 320) base = [96, 110, 66];  // scrub ridge
  else if (h < 480) base = [122, 106, 88]; // rock
  else base = [86, 72, 66];                // basalt summit
  const crater = Math.hypot(x - VOLCANO.x, y - VOLCANO.y);
  if (crater < 300 && h > 430) base = [58, 46, 44];
  return `rgb(${base.map(v => Math.round(clamp(v * shade, 0, 255))).join(',')})`;
}

function drawTerrain(ctx, S, cam) {
  const p = S.plane;
  const step = 82, extent = 3280;
  const cx = Math.round((p.x + Math.sin(p.heading) * 900) / step) * step;
  const cy = Math.round((p.y + Math.cos(p.heading) * 900) / step) * step;
  const quads = [];
  for (let gx = cx - extent; gx < cx + extent; gx += step) {
    for (let gy = cy - extent; gy < cy + extent; gy += step) {
      const corners = [
        [gx, gy], [gx + step, gy], [gx + step, gy + step], [gx, gy + step],
      ].map(([x, y]) => ({ x, y, h: terrainHeight(x, y) }));
      const avgH = corners.reduce((a, c) => a + c.h, 0) / 4;
      if (avgH < -3) continue;
      const pts = corners.map(c => project(cam, c.x, c.y, Math.max(c.h, 0)));
      if (pts.some(q => !q)) continue;
      if (pts.every(q => q.x < -160 || q.x > W + 160 || q.y < -160 || q.y > H + 160)) continue;
      const slopeX = (corners[1].h - corners[0].h + corners[2].h - corners[3].h) / (2 * step);
      const slopeY = (corners[3].h - corners[0].h + corners[2].h - corners[1].h) / (2 * step);
      const slope = slopeX * -0.55 + slopeY * 0.62; // sun from the north-west
      const contour = Math.floor(avgH / 46) % 2 === 0 ? 0.024 : -0.024;
      quads.push({ pts, depth: pts.reduce((a, q) => a + q.z, 0) / 4, color: terrainColor(avgH, slope + contour, gx, gy) });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) poly(ctx, q.pts, q.color);
  // lava glow in the crater
  const lava = project(cam, VOLCANO.x, VOLCANO.y, terrainHeight(VOLCANO.x, VOLCANO.y) + 6);
  if (lava && lava.z < 7000) {
    const r = Math.max(3, 190 * lava.s);
    const g = ctx.createRadialGradient(lava.x, lava.y, 1, lava.x, lava.y, r);
    g.addColorStop(0, 'rgba(255,140,50,0.85)');
    g.addColorStop(0.5, 'rgba(220,70,30,0.35)');
    g.addColorStop(1, 'rgba(220,70,30,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(lava.x, lava.y, r, 0, Math.PI * 2); ctx.fill();
  }
}

function drawRunway(ctx, S, cam) {
  const { x, y, heading, halfLen, halfWid } = RUNWAY;
  const ax = Math.sin(heading), ay = Math.cos(heading);
  const px = Math.cos(heading), py = -Math.sin(heading);
  const corner = (a, b) => project(cam, x + ax * a + px * b, y + ay * a + py * b, 17);
  const pts = [corner(-halfLen, -halfWid), corner(halfLen, -halfWid), corner(halfLen, halfWid), corner(-halfLen, halfWid)];
  if (pts.some(q => !q)) return;
  poly(ctx, pts, '#3c4148');
  // edge lines + centreline dashes
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = clamp(2.4 * pts[0].s * 4, 1, 5);
  for (const side of [-halfWid + 2, halfWid - 2]) {
    const a = corner(-halfLen, side), b = corner(halfLen, side);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.strokeStyle = '#ffd76a';
  for (let a = -halfLen + 60; a < halfLen - 40; a += 90) {
    const p1 = corner(a, 0), p2 = corner(a + 42, 0);
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
  }
  // threshold bars at both ends, projected as quads
  for (const end of [-halfLen + 26, halfLen - 26]) {
    const dir = end < 0 ? 1 : -1;
    for (let i = -3; i <= 3; i++) {
      const bar = [
        corner(end, i * 6.4 - 1.7), corner(end + dir * 36, i * 6.4 - 1.7),
        corner(end + dir * 36, i * 6.4 + 1.7), corner(end, i * 6.4 + 1.7),
      ];
      if (bar.every(q => q)) poly(ctx, bar, '#ffffff');
    }
  }
  // edge lights, amber, brighter on final
  for (let a = -halfLen; a <= halfLen; a += 104) {
    for (const side of [-halfWid - 5, halfWid + 5]) {
      const q = corner(a, side);
      if (!q) continue;
      ctx.beginPath(); ctx.arc(q.x, q.y, clamp(90 * q.s, 1, 4.5), 0, Math.PI * 2);
      ctx.fillStyle = S.phase === 'land' ? '#ffe9a8' : '#e8b45a'; ctx.fill();
    }
  }
  // windsock pole beside the apron
  const sock = project(cam, x - 90, y + 150, 42);
  const sockBase = project(cam, x - 90, y + 150, 16);
  if (sock && sockBase) {
    ctx.strokeStyle = '#e8eef2'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sock.x, sock.y); ctx.stroke();
    ctx.fillStyle = '#ff7a3c';
    ctx.beginPath();
    ctx.moveTo(sock.x, sock.y);
    ctx.lineTo(sock.x + Math.sin(S.wind.dir) * 26 * sock.s * 8, sock.y + 5);
    ctx.lineTo(sock.x, sock.y + 9);
    ctx.closePath(); ctx.fill();
  }
}

function drawTrees(ctx, cam, trees) {
  const visible = [];
  for (const t of trees) {
    const q = project(cam, t.x, t.y, t.z);
    if (q && q.z > 130 && q.z < 3600 && q.x > -40 && q.x < W + 40 && q.y > -40 && q.y < H + 40) visible.push({ t, q });
  }
  visible.sort((a, b) => b.q.z - a.q.z);
  for (const { t, q } of visible.slice(0, 520)) {
    const h = 30 * t.s * q.s;
    if (h < 2) continue;
    ctx.fillStyle = t.tone > 0.8 ? '#7a9a3e' : (t.tone > 0.4 ? '#2c6b3a' : '#1f5630');
    ctx.beginPath();
    ctx.moveTo(q.x, q.y - h);
    ctx.lineTo(q.x - h * 0.34, q.y);
    ctx.lineTo(q.x + h * 0.34, q.y);
    ctx.closePath(); ctx.fill();
  }
}

function drawBoatsAndLight(ctx, S, cam) {
  for (const b of BOATS) {
    const q = project(cam, b.x, b.y, 4);
    if (!q || q.z > 6000) continue;
    const s = clamp(190 * q.s, 2, 27);
    ctx.fillStyle = b.hue;
    ctx.beginPath();
    ctx.moveTo(q.x - s, q.y); ctx.lineTo(q.x + s, q.y); ctx.lineTo(q.x + s * 0.6, q.y + s * 0.34); ctx.lineTo(q.x - s * 0.6, q.y + s * 0.34);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(q.x, q.y - s * 1.5); ctx.lineTo(q.x, q.y); ctx.lineTo(q.x + s * 0.8, q.y);
    ctx.closePath(); ctx.fill();
  }
  const lh = project(cam, LIGHTHOUSE.x, LIGHTHOUSE.y, terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.y));
  const lhTop = project(cam, LIGHTHOUSE.x, LIGHTHOUSE.y, terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.y) + 64);
  if (lh && lhTop && lh.z < 7000) {
    const wdt = clamp(320 * lh.s, 2, 26);
    ctx.fillStyle = '#f4f0e6';
    ctx.fillRect(lh.x - wdt / 2, lhTop.y, wdt, lh.y - lhTop.y);
    ctx.fillStyle = '#d64533';
    ctx.fillRect(lh.x - wdt / 2, lhTop.y + (lh.y - lhTop.y) * 0.3, wdt, (lh.y - lhTop.y) * 0.2);
    ctx.fillRect(lh.x - wdt / 2, lhTop.y + (lh.y - lhTop.y) * 0.68, wdt, (lh.y - lhTop.y) * 0.2);
    const blink = (S.time % 2.4) < 0.35;
    ctx.beginPath(); ctx.arc(lhTop.x, lhTop.y, blink ? 7 : 3.5, 0, Math.PI * 2);
    ctx.fillStyle = blink ? '#fff6c8' : '#ffe9a8'; ctx.fill();
  }
}

function drawFires(ctx, S, cam) {
  for (const f of S.fires) {
    if (f.doused) continue;
    const q = project(cam, f.x, f.y, f.z);
    if (!q || q.z > 9000) continue;
    const s = clamp(q.s, 0.02, 2.4);
    // scorched disc
    ctx.beginPath();
    ctx.ellipse(q.x, q.y, 150 * s, 44 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(38,28,22,0.72)'; ctx.fill();
    // flame tongues, flickering with time
    for (let i = 0; i < 9; i++) {
      const fx = q.x + (hash2(f.id * 17, i) - 0.5) * 190 * s;
      const fh = (62 + hash2(i, f.id * 31) * 92) * s * f.intensity * (0.82 + 0.3 * Math.sin(S.time * 9 + i * 2.1));
      const fw = 26 * s;
      const grad = ctx.createLinearGradient(0, q.y, 0, q.y - fh);
      grad.addColorStop(0, 'rgba(255,120,30,0.92)');
      grad.addColorStop(0.55, 'rgba(255,176,46,0.85)');
      grad.addColorStop(1, 'rgba(255,230,140,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(fx - fw, q.y);
      ctx.quadraticCurveTo(fx - fw * 0.3, q.y - fh * 0.6, fx + Math.sin(S.time * 6 + i) * 8 * s, q.y - fh);
      ctx.quadraticCurveTo(fx + fw * 0.3, q.y - fh * 0.6, fx + fw, q.y);
      ctx.closePath(); ctx.fill();
    }
    // glow
    const g = ctx.createRadialGradient(q.x, q.y - 40 * s, 2, q.x, q.y - 40 * s, 260 * s);
    g.addColorStop(0, 'rgba(255,150,60,0.4)');
    g.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(q.x, q.y - 40 * s, 260 * s, 0, Math.PI * 2); ctx.fill();
  }
}

function drawRings(ctx, S, cam) {
  const next = S.rings.find(r => !r.taken);
  for (const r of S.rings) {
    const isNext = r === next && S.phase === 'rings';
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const lx = Math.cos(a) * r.r, lz = Math.sin(a) * r.r;
      const wx = r.x + Math.cos(r.heading) * lx;
      const wy = r.y - Math.sin(r.heading) * lx;
      const q = project(cam, wx, wy, r.z + lz);
      if (!q) { pts.length = 0; break; }
      pts.push(q);
    }
    if (!pts.length) continue;
    const pulse = isNext ? 0.75 + 0.25 * Math.sin(S.time * 4) : 1;
    ctx.beginPath();
    pts.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
    ctx.strokeStyle = r.taken ? 'rgba(120,230,160,0.35)' : `rgba(255,196,64,${0.95 * pulse})`;
    ctx.lineWidth = clamp(900 * pts[0].s, 2, 13);
    ctx.shadowColor = 'rgba(255,180,60,0.8)';
    ctx.shadowBlur = isNext ? 18 : 6;
    ctx.stroke();
    ctx.shadowBlur = 0;
    if (isNext) {
      // light pillar so the ring reads from kilometres out
      const top = project(cam, r.x, r.y, r.z + 420);
      const c = project(cam, r.x, r.y, r.z);
      if (top && c) {
        ctx.strokeStyle = 'rgba(255,210,110,0.35)';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 14]);
        ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(top.x, top.y); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }
}

function drawClouds(ctx, S, cam, clouds) {
  for (const c of clouds) {
    const x = c.x + ((S.time * c.drift) % 400);
    const q = project(cam, x, c.y, c.z);
    if (!q || q.z < 500 || q.z > 12000) continue;
    const s = c.s * q.s;
    ctx.fillStyle = 'rgba(255,250,242,0.5)';
    for (const [ox, oy, rr] of [[0, 0, 0.5], [-0.42, 0.08, 0.36], [0.44, 0.06, 0.38], [0.1, -0.16, 0.34]]) {
      ctx.beginPath();
      ctx.ellipse(q.x + ox * s, q.y + oy * s * 0.4, rr * s, rr * s * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawParticles(ctx, S, cam, kinds) {
  const sorted = S.particles.filter(q => kinds.includes(q.kind)).sort((a, b) =>
    (Math.hypot(b.x - cam.pos[0], b.y - cam.pos[1])) - (Math.hypot(a.x - cam.pos[0], a.y - cam.pos[1])));
  for (const q of sorted) {
    const pt = project(cam, q.x, q.y, q.z);
    if (!pt || pt.z < 30) continue;
    const r = clamp(q.size * pt.s, 1, 46);
    if (q.kind === 'smoke') ctx.fillStyle = `rgba(96,92,96,${clamp(q.life / 11, 0, 0.22)})`;
    else if (q.kind === 'steam') ctx.fillStyle = `rgba(245,250,250,${clamp(q.life / 6, 0, 0.45)})`;
    else if (q.kind === 'water') ctx.fillStyle = 'rgba(150,215,245,0.75)';
    else ctx.fillStyle = 'rgba(235,250,255,0.85)';
    ctx.beginPath(); ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPlaneShadow(ctx, S, cam) {
  const p = S.plane;
  const ground = Math.max(0, terrainHeight(p.x, p.y));
  const q = project(cam, p.x, p.y, ground + 1);
  if (!q) return;
  const hgt = clamp(1 - (p.z - ground) / 700, 0.12, 0.85);
  ctx.beginPath();
  ctx.ellipse(q.x, q.y, clamp(19 * q.s, 14, 185), clamp(4.5 * q.s, 4, 42), 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(10,26,34,${0.34 * hgt})`;
  ctx.fill();
}

function drawPlane(ctx, S, cam) {
  const p = S.plane;
  const q = project(cam, p.x, p.y, p.z);
  if (!q) return;
  ctx.save();
  ctx.translate(q.x, q.y);
  ctx.rotate(p.roll * 0.42);
  const shake = p.speed < 34 ? Math.sin(S.time * 41) * 1.6 : 0;
  ctx.translate(0, shake);
  const u = 1; // unit: wingspan ~ 356 px
  // floats
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#b8452e';
    ctx.beginPath();
    ctx.ellipse(side * 62 * u, 58 * u, 15 * u, 34 * u, side * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(side * 62 * u - 3, 30 * u, 6, 52 * u);
    ctx.strokeStyle = '#5a3a30'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(side * 58 * u, 34 * u); ctx.lineTo(side * 30 * u, 6 * u); ctx.stroke();
  }
  // main wing, slight dihedral, red tips
  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 16 * u, -16 * u);
    ctx.lineTo(side * 178 * u, -34 * u);
    ctx.lineTo(side * 178 * u, -16 * u);
    ctx.lineTo(side * 20 * u, 8 * u);
    ctx.closePath();
  };
  ctx.fillStyle = '#f3ede0'; wing(-1); ctx.fill(); wing(1); ctx.fill();
  ctx.fillStyle = '#d64533';
  ctx.fillRect(-178 * u, -34 * u, 34 * u, 18 * u);
  ctx.fillRect(144 * u, -34 * u, 34 * u, 18 * u);
  ctx.fillStyle = '#f2a03c';
  ctx.fillRect(-144 * u, -30 * u, 288 * u, 6 * u);
  // navigation lights
  ctx.beginPath(); ctx.arc(-178 * u, -24 * u, 5, 0, Math.PI * 2); ctx.fillStyle = '#ff4b4b'; ctx.fill();
  ctx.beginPath(); ctx.arc(178 * u, -24 * u, 5, 0, Math.PI * 2); ctx.fillStyle = '#3dff7a'; ctx.fill();
  // fuselage from behind-above
  const body = ctx.createLinearGradient(0, -46 * u, 0, 66 * u);
  body.addColorStop(0, '#fffaf0');
  body.addColorStop(0.55, '#f0e4cf');
  body.addColorStop(1, '#c9b18c');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 8 * u, 34 * u, 62 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  // orange cheatline + water tank doors
  ctx.fillStyle = '#e86a2e';
  ctx.fillRect(-34 * u, 18 * u, 68 * u, 9 * u);
  ctx.fillStyle = p.water > 5 ? '#2e7d96' : '#8a7a62';
  ctx.beginPath(); ctx.ellipse(0, 46 * u, 20 * u, 14 * u, 0, 0, Math.PI * 2); ctx.fill();
  // canopy, lit instruments glinting through it
  const canopy = ctx.createLinearGradient(0, -52 * u, 0, -8 * u);
  canopy.addColorStop(0, '#bfe6f2');
  canopy.addColorStop(1, '#2c5a74');
  ctx.fillStyle = canopy;
  ctx.beginPath(); ctx.ellipse(0, -30 * u, 21 * u, 26 * u, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(140,255,190,0.9)';
  for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(i * 9 * u, -18 * u, 2.6, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,214,120,0.95)';
  ctx.beginPath(); ctx.arc(0, -26 * u, 3, 0, Math.PI * 2); ctx.fill();
  // prop blur ahead of the nose
  ctx.beginPath(); ctx.ellipse(0, -58 * u, 52 * u, 9 * u, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(240,240,235,0.28)'; ctx.fill();
  // tailplane + fin
  ctx.fillStyle = '#f3ede0';
  ctx.beginPath();
  ctx.moveTo(-72 * u, 62 * u); ctx.lineTo(72 * u, 62 * u); ctx.lineTo(58 * u, 76 * u); ctx.lineTo(-58 * u, 76 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d64533';
  ctx.beginPath();
  ctx.moveTo(-6 * u, 44 * u); ctx.lineTo(6 * u, 44 * u); ctx.lineTo(4 * u, 84 * u); ctx.lineTo(-4 * u, 84 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff3d0';
  ctx.font = 'bold 15px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('CW-1', 0, 14 * u);
  ctx.restore();
}

// ---------------------------------------------------------------- HUD

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(8,26,38,0.66)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,130,0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

export function drawHud(ctx, S, cam) {
  const p = S.plane;
  drawCompass(ctx, S);
  drawTape(ctx, 58, 'KT', Math.round(p.speed * 1.944), p.speed * 1.944, 40, '#8fe3ff');
  drawTape(ctx, W - 58, 'FT', Math.round(p.z * 3.281), p.z * 3.281, 200, '#ffd76a');
  drawMissionBanner(ctx, S);
  drawGauges(ctx, S);
  drawMinimap(ctx, S);
  drawObjectiveMarker(ctx, S, cam);
  drawArtificialHorizon(ctx, S);
  if (S.warning && S.warnT > 0 && Math.sin(S.time * 10) > -0.4) {
    ctx.font = '800 30px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb03a';
    ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 8;
    ctx.fillText(S.warning, W / 2, 148);
    ctx.shadowBlur = 0;
  }
  if (S.message && S.messageT > 0) {
    ctx.font = '600 21px system-ui';
    ctx.textAlign = 'center';
    const wdt = ctx.measureText(S.message).width + 44;
    panel(ctx, W / 2 - wdt / 2, H - 118, wdt, 42, 21);
    ctx.fillStyle = '#fff3d8';
    ctx.fillText(S.message, W / 2, H - 90);
  }
  // centre reticle
  ctx.strokeStyle = 'rgba(255,243,216,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 26, H / 2); ctx.lineTo(W / 2 - 9, H / 2);
  ctx.moveTo(W / 2 + 9, H / 2); ctx.lineTo(W / 2 + 26, H / 2);
  ctx.moveTo(W / 2, H / 2 - 16); ctx.lineTo(W / 2, H / 2 - 7);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2, H / 2, 3, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd76a'; ctx.fill();
  void p;
}

function drawCompass(ctx, S) {
  const deg = ((S.plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  panel(ctx, W / 2 - 270, 16, 540, 52);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(W / 2 - 262, 20, 524, 44, 10); ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -75; d <= 75; d += 5) {
    const hd = Math.round((deg + d) / 5) * 5;
    const x = W / 2 + (hd - deg) * 3.4;
    const norm = ((hd % 360) + 360) % 360;
    const major = norm % 45 === 0;
    ctx.strokeStyle = major ? '#ffd76a' : 'rgba(255,255,255,0.5)';
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(x, 58); ctx.lineTo(x, major ? 42 : 50); ctx.stroke();
    if (major && Math.abs(hd - deg) < 72) {
      ctx.font = '800 19px system-ui';
      ctx.fillStyle = norm === 0 ? '#ff8a5c' : '#fff3d8';
      ctx.fillText(compassName(norm), x, 38);
    } else if (norm % 30 === 0) {
      ctx.font = '600 12px system-ui';
      ctx.fillStyle = 'rgba(255,243,216,0.75)';
      ctx.fillText(String(norm / 10).padStart(2, '0'), x, 38);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 9, 14); ctx.lineTo(W / 2 + 9, 14); ctx.lineTo(W / 2, 28);
  ctx.closePath(); ctx.fill();
  panel(ctx, W / 2 - 52, 70, 104, 34, 8);
  ctx.font = '800 21px system-ui';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${String(Math.round(deg)).padStart(3, '0')}° ${compassName(deg)}`, W / 2, 94);
}

function drawTape(ctx, x, unit, shown, value, step, accent) {
  panel(ctx, x - 44, 196, 88, 330);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x - 40, 230, 80, 292, 10); ctx.clip();
  ctx.textAlign = 'center';
  const base = Math.round(value / step) * step;
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    if (v < 0) continue;
    const y = 361 - (v - value) * (150 / (step * 2.2));
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x - 30, y); ctx.lineTo(x - 14, y); ctx.stroke();
    ctx.font = '600 15px system-ui';
    ctx.fillStyle = 'rgba(255,243,216,0.85)';
    ctx.fillText(String(v), x + 12, y + 5);
  }
  ctx.restore();
  panel(ctx, x - 46, 338, 92, 48, 9);
  ctx.font = '800 27px system-ui';
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.fillText(String(shown), x, 371);
  ctx.font = '700 13px system-ui';
  ctx.fillStyle = 'rgba(255,243,216,0.8)';
  ctx.fillText(unit, x, 216);
}

function drawMissionBanner(ctx, S) {
  const obj = objective(S);
  panel(ctx, 18, 16, 352, 104);
  ctx.textAlign = 'left';
  ctx.font = '800 15px system-ui';
  ctx.fillStyle = '#ffb03a';
  ctx.fillText(`SORTIE ${S.level} · ${S.phase.toUpperCase()}`, 36, 42);
  ctx.font = '700 20px system-ui';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(obj.label, 36, 70);
  ctx.font = '600 15px system-ui';
  ctx.fillStyle = 'rgba(255,243,216,0.85)';
  const firesLeft = S.fires.filter(f => !f.doused).length;
  ctx.fillText(`Score ${S.score} · Fires ${firesLeft} · Wind ${Math.round(S.wind.speed * 1.944)} kt`, 36, 96);
}

function gauge(ctx, x, y, label, frac, color, text) {
  ctx.font = '700 12px system-ui';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,243,216,0.85)';
  ctx.fillText(label, x, y - 5);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x, y, 132, 13, 6); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(4, 132 * clamp(frac, 0, 1)), 13, 6); ctx.fill();
  ctx.font = '800 13px system-ui';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x + 140, y + 11);
}

function drawGauges(ctx, S) {
  const p = S.plane;
  panel(ctx, 18, H - 176, 318, 158);
  gauge(ctx, 36, H - 138, 'THROTTLE', p.throttle, '#ffb03a', `${Math.round(p.throttle * 100)}%`);
  gauge(ctx, 36, H - 104, 'FUEL', p.fuel / 100, p.fuel < 18 ? '#ff5c4b' : '#ffd76a', `${Math.round(p.fuel)}%`);
  gauge(ctx, 36, H - 70, 'WATER TANK', p.water / 100, '#4fc3e8', p.scooping ? 'SCOOPING' : `${Math.round(p.water)}%`);
  gauge(ctx, 36, H - 36, 'HULL', p.hull / 100, p.hull < 45 ? '#ff5c4b' : '#7fe0a0', `${Math.round(p.hull)}%`);
  ctx.font = '700 13px system-ui';
  ctx.textAlign = 'right';
  ctx.fillStyle = p.flaps ? '#8fe3ff' : 'rgba(255,243,216,0.55)';
  ctx.fillText(p.flaps ? 'FLAPS DOWN' : 'FLAPS UP', 322, H - 150);
}

function drawArtificialHorizon(ctx, S) {
  const p = S.plane;
  const cx = 392, cy = H - 96, r = 56;
  panel(ctx, cx - r - 8, cy - r - 8, (r + 8) * 2, (r + 8) * 2, 16);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-p.roll);
  const pitchPx = clamp(p.pitch, -0.7, 0.7) * 74;
  ctx.fillStyle = '#3d7ca8'; ctx.fillRect(-r - 30, -r - 30 + pitchPx, (r + 30) * 2, r + 30);
  ctx.fillStyle = '#8a6238'; ctx.fillRect(-r - 30, pitchPx, (r + 30) * 2, r + 30);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r - 30, pitchPx); ctx.lineTo(r + 30, pitchPx); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 10, cy); ctx.lineTo(cx, cy + 7); ctx.lineTo(cx + 10, cy); ctx.lineTo(cx + 34, cy);
  ctx.stroke();
  ctx.font = '700 12px system-ui';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,243,216,0.85)';
  ctx.fillText(`VS ${Math.round(p.vs * 197)} fpm`, cx, cy + r + 24);
}

function drawMinimap(ctx, S) {
  const x0 = W - 216, y0 = H - 216, size = 198;
  panel(ctx, x0 - 8, y0 - 8, size + 16, size + 16, 14);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x0, y0, size, size, 10); ctx.clip();
  ctx.fillStyle = '#175d75'; ctx.fillRect(x0, y0, size, size);
  const map = (x, y) => [x0 + size / 2 + x * 0.021, y0 + size / 2 - (y - 700) * 0.021];
  // island blobs from the heightfield, coarse
  for (let gx = -4600; gx <= 4600; gx += 260) {
    for (let gy = -3800; gy <= 5200; gy += 260) {
      const h = terrainHeight(gx, gy);
      if (h < 2) continue;
      const [mx, my] = map(gx, gy);
      ctx.fillStyle = h > 330 ? '#9a8a76' : h > 120 ? '#3f7d4a' : '#69a854';
      ctx.beginPath(); ctx.arc(mx, my, 4.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  const [rx, ry] = map(RUNWAY.x, RUNWAY.y);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(rx - 11, ry); ctx.lineTo(rx + 11, ry); ctx.stroke();
  for (const r of S.rings) {
    if (r.taken) continue;
    const [mx, my] = map(r.x, r.y);
    ctx.strokeStyle = '#ffc440'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(mx, my, 6, 0, Math.PI * 2); ctx.stroke();
  }
  for (const f of S.fires) {
    if (f.doused) continue;
    const [mx, my] = map(f.x, f.y);
    ctx.fillStyle = '#ff6a2e';
    ctx.beginPath(); ctx.arc(mx, my, 5.5 + Math.sin(S.time * 6) * 1.2, 0, Math.PI * 2); ctx.fill();
  }
  const [px, py] = map(S.plane.x, S.plane.y);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(S.plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(6, 8); ctx.lineTo(0, 4); ctx.lineTo(-6, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.font = '800 13px system-ui';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff3d8';
  ctx.fillText('N ↑', x0 + 6, y0 + 18);
}

function drawObjectiveMarker(ctx, S, cam) {
  if (S.mode !== 'fly') return;
  const obj = objective(S);
  if (obj.sea) return;
  const q = project(cam, obj.x, obj.y, obj.z);
  const dist = Math.hypot(S.plane.x - obj.x, S.plane.y - obj.y);
  let mx, my, off = false;
  if (q && q.x > 70 && q.x < W - 70 && q.y > 90 && q.y < H - 90) { mx = q.x; my = q.y; }
  else {
    off = true;
    const bearing = Math.atan2(obj.x - S.plane.x, obj.y - S.plane.y);
    let rel = bearing - S.plane.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    mx = clamp(W / 2 + Math.sin(rel) * 470, 90, W - 90);
    my = clamp(H / 2 - Math.cos(rel) * 190 + 60, 130, H - 170);
  }
  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = '#ffc440'; ctx.lineWidth = 3;
  ctx.strokeRect(-13, -13, 26, 26);
  ctx.restore();
  ctx.font = '800 16px system-ui';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 6;
  ctx.fillText(`${(dist / 1000).toFixed(1)} km${off ? ' ▸' : ''}`, mx, my - 26);
  ctx.shadowBlur = 0;
}
