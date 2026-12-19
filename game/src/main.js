// Cinderwing — scoop, drop, save the island.
// You fly CW-1, an amphibian waterbomber, over the Emberfall
// archipelago: thread the thermal rings over the ridge, skim the
// lagoon to fill the tank, douse the wildfires before they grow,
// and bring her home to Kestrel Strip. Keyboard and mouse.

import { scatterTrees, scatterClouds, RUNWAY, terrainHeight } from './world.js';
import { newSortie, stepFlight, dropWater, objective, clamp } from './flight.js';
import { renderScene, drawHud } from './render.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const world = { trees: scatterTrees(), clouds: scatterClouds() };
const audio = new FlightAudio();
const params = new URLSearchParams(location.search);

let S = newSortie(1);
const keys = new Set();
const mouse = { x: 0, y: 0, active: false };

function resetSortie(level) {
  S = newSortie(level);
  S.mode = 'fly';
  window.__cinderwing.S = S;
}

function inputState() {
  let pitch = 0, roll = 0, throttle = 0, rudder = 0;
  if (keys.has('arrowdown')) pitch += 1;
  if (keys.has('arrowup')) pitch -= 1;
  if (keys.has('a') || keys.has('arrowleft')) roll -= 1;
  if (keys.has('d') || keys.has('arrowright')) roll += 1;
  if (keys.has('w') || keys.has('shift')) throttle += 1;
  if (keys.has('s') || keys.has('control')) throttle -= 1;
  if (keys.has('q')) rudder -= 1;
  if (keys.has('e')) rudder += 1;
  if (mouse.active && pitch === 0) pitch = clamp(-mouse.y * 1.6, -1, 1);
  if (mouse.active && roll === 0) roll = clamp(mouse.x * 1.7, -1, 1);
  return { pitch, roll, throttle, rudder };
}

addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) ev.preventDefault();
  audio.ensure();
  if (k === 'enter' || (k === ' ' && S.mode === 'title')) {
    if (S.mode === 'title') resetSortie(S.level);
    else if (S.mode === 'debrief' || S.mode === 'landed') resetSortie(S.level + 1);
    else if (S.mode === 'crashed') resetSortie(S.level);
    return;
  }
  if (k === ' ' && S.mode === 'fly') { dropWater(S, audio); return; }
  if (k === 'f' && S.mode === 'fly') S.plane.flaps = !S.plane.flaps;
  if (k === 'p' || k === 'escape') {
    if (S.mode === 'fly') S.mode = 'paused';
    else if (S.mode === 'paused') S.mode = 'fly';
  }
  if (k === 'r' && S.mode !== 'title') resetSortie(S.level);
  if (k === 'm') audio.muted = !audio.muted;
  keys.add(k);
});
addEventListener('keyup', (ev) => keys.delete(ev.key.toLowerCase()));
canvas.addEventListener('pointermove', (ev) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
  mouse.y = ((ev.clientY - r.top) / r.height) * 2 - 1;
  mouse.active = true;
});
canvas.addEventListener('pointerdown', () => {
  audio.ensure();
  if (S.mode === 'title') resetSortie(S.level);
  else if (S.mode === 'debrief' || S.mode === 'landed') resetSortie(S.level + 1);
  else if (S.mode === 'crashed') resetSortie(S.level);
});

// --- screenshot staging: real game state, posed for the camera
function stageShot(name) {
  S = newSortie(1);
  S.mode = 'fly';
  const p = S.plane;
  if (name === 'cover') {
    Object.assign(p, { x: -210, y: -300, z: 462, heading: 0.5, pitch: 0.02, roll: -0.2, speed: 66, throttle: 0.78, water: 38, fuel: 88 });
    S.message = 'Thread the thermal rings over the ridge'; S.messageT = 9;
  } else if (name === 'scoop') {
    S.rings.forEach(r => r.taken = true); S.ringsHit = 3; S.phase = 'scoop'; S.score = 600;
    Object.assign(p, { x: -1950, y: -2080, z: 11, heading: 1.28, pitch: 0.01, roll: 0.08, speed: 59, throttle: 0.86, water: 64, fuel: 79, vs: 0 });
    p.scooping = true;
    S.message = 'Scooping — hold her flat on the step'; S.messageT = 9;
    for (let i = 0; i < 90; i++) stepFlight(S, { pitch: 0, roll: 0, throttle: 0.4, rudder: 0 }, 1 / 60, null);
    S.phase = 'scoop'; S.score = 600;
    p.z = 11; p.water = 71; p.scooping = true; p.speed = 59; p.throttle = 0.86;
    S.message = 'Scooping — hold her flat on the step'; S.messageT = 9;
  } else if (name === 'drop') {
    S.rings.forEach(r => r.taken = true); S.ringsHit = 3; S.phase = 'douse'; S.score = 750;
    const f = S.fires[0];
    Object.assign(p, { x: f.x - 690, y: f.y - 850, z: f.z + 230, heading: 0.68, pitch: -0.04, roll: 0.14, speed: 64, throttle: 0.7, water: 100, fuel: 72, vs: 0 });
    S.message = 'Doors open — six tonnes on the Pinefall slope'; S.messageT = 9;
    dropWater(S, null);
    for (let i = 0; i < 20; i++) stepFlight(S, { pitch: 0.1, roll: 0, throttle: 0.2, rudder: 0 }, 1 / 60, null);
    S.phase = 'douse';
    S.message = 'Doors open — six tonnes on the Pinefall slope'; S.messageT = 9;
  } else if (name === 'landing') {
    S.rings.forEach(r => r.taken = true); S.ringsHit = 3;
    S.fires.forEach(f => f.doused = true);
    S.phase = 'land'; S.score = 2650; S.drops = 4; S.dropsHit = 4;
    Object.assign(p, { x: RUNWAY.x - 880, y: RUNWAY.y + 18, z: 96, heading: Math.PI / 2, pitch: -0.03, roll: -0.05, speed: 47, throttle: 0.34, water: 0, fuel: 41, flaps: true, vs: -3 });
    S.message = 'Finals for Kestrel Strip — flaps down, 91 knots'; S.messageT = 9;
  }
  // settle fire smoke so the frame reads alive
  for (let i = 0; i < 64; i++) {
    for (const f of S.fires) {
      if (f.doused) continue;
      S.particles.push({
        kind: 'smoke', x: f.x + (Math.random() - 0.5) * 90, y: f.y + (Math.random() - 0.5) * 90,
        z: f.z + 60 + Math.random() * 260, vx: 7, vy: 5, vz: 15,
        life: 4 + Math.random() * 4, size: 34 + Math.random() * 44,
      });
    }
  }
  window.__cinderwing.S = S;
}

window.__cinderwing = { S, resetSortie, dropWater, objective, terrainHeight };
if (params.get('shot')) stageShot(params.get('shot'));

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (S.mode === 'fly') {
    stepFlight(S, inputState(), dt, audio);
  } else if (S.mode === 'title') {
    // lazy orbit behind the title card
    const p = S.plane;
    S.time += dt;
    p.heading += dt * 0.045;
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.y += Math.cos(p.heading) * p.speed * dt;
    p.roll = -0.3;
    for (const f of S.fires) {
      if (Math.random() < dt * 18) S.particles.push({
        kind: 'smoke', x: f.x, y: f.y, z: f.z + 50, vx: 7, vy: 5, vz: 16,
        life: 6, size: 36,
      });
    }
    S.particles = S.particles.filter(q => (q.life -= dt) > 0);
    for (const q of S.particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.size += dt * 12; }
  }
  audio.update(S.plane.throttle, S.plane.speed, S.mode === 'fly');
  const cam = renderScene(ctx, S, world);
  if (S.mode !== 'title') drawHud(ctx, S, cam);
  drawOverlay(ctx, S);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- screens

function card(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  ctx.fillStyle = 'rgba(7,24,36,0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,130,0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawOverlay(ctx, S) {
  ctx.textAlign = 'left';
  if (S.mode === 'title') {
    card(ctx, 56, 64, 560, 592);
    ctx.fillStyle = '#ffb03a';
    ctx.font = '800 17px system-ui';
    ctx.fillText('EMBERFALL ARCHIPELAGO · FIRE SEASON', 92, 116);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 76px system-ui';
    ctx.fillText('CINDERWING', 88, 190);
    ctx.font = '600 23px system-ui';
    ctx.fillStyle = '#ffe9c4';
    ctx.fillText('Scoop the lagoon. Drown the fires.', 92, 230);
    ctx.fillText('Bring her home.', 92, 262);
    ctx.font = '500 18px system-ui';
    ctx.fillStyle = 'rgba(255,243,216,0.92)';
    const lines = [
      '1 · Thread 3 thermal rings over the ridge',
      '2 · Skim the sea flat and slow to fill the tank',
      '3 · Lead each fire — dropped water keeps your speed',
      '4 · Land on Kestrel Strip before fuel or hull runs out',
    ];
    lines.forEach((l, i) => ctx.fillText(l, 92, 316 + i * 32));
    ctx.font = '600 16.5px system-ui';
    ctx.fillStyle = 'rgba(190,225,240,0.95)';
    const controls = [
      'Mouse or ← → roll · ↑ ↓ pitch (stick sense)',
      'W / S throttle · Q / E rudder · F flaps',
      'SPACE drop water · P pause · R restart · M mute',
    ];
    controls.forEach((l, i) => ctx.fillText(l, 92, 472 + i * 28));
    ctx.fillStyle = '#ffc440';
    ctx.beginPath(); ctx.roundRect(92, 566, 300, 54, 27); ctx.fill();
    ctx.fillStyle = '#23160a';
    ctx.font = '800 21px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('▶  FLY THE SORTIE', 242, 601);
    ctx.textAlign = 'left';
  } else if (S.mode === 'paused') {
    card(ctx, 440, 250, 400, 210);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 44px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('PAUSED', 640, 330);
    ctx.font = '600 19px system-ui'; ctx.fillStyle = '#ffe9c4';
    ctx.fillText('P to resume · R to restart the sortie', 640, 380);
    ctx.textAlign = 'left';
  } else if (S.mode === 'crashed') {
    card(ctx, 330, 210, 620, 300);
    ctx.fillStyle = '#ff8a5c'; ctx.font = '900 52px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('CW-1 IS DOWN', 640, 292);
    ctx.font = '600 21px system-ui'; ctx.fillStyle = '#fff3d8';
    wrapText(ctx, S.crashReason, 640, 344, 520, 30);
    ctx.font = '700 20px system-ui'; ctx.fillStyle = '#ffc440';
    ctx.fillText(`Score ${S.score} · ENTER to fly it again`, 640, 462);
    ctx.textAlign = 'left';
  } else if (S.mode === 'debrief' || S.mode === 'landed') {
    card(ctx, 350, 150, 580, 420);
    ctx.fillStyle = '#7fe0a0'; ctx.font = '900 48px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(S.mode === 'debrief' ? 'ISLAND SAVED' : 'DOWN SAFE', 640, 226);
    ctx.font = '600 21px system-ui'; ctx.fillStyle = '#fff3d8';
    const rows = [
      `Rings threaded        ${S.ringsHit} / ${S.rings.length}`,
      `Fires doused          ${S.fires.filter(f => f.doused).length} / ${S.fires.length}`,
      `Drops on target       ${S.dropsHit} / ${S.drops}`,
      `Landing grade         ${S.landing ? Math.round(S.landing.grade * 100) + '%' : '—'}`,
      `Fuel / hull left      ${Math.round(S.plane.fuel)}% / ${Math.round(S.plane.hull)}%`,
      `Sortie time           ${Math.floor(S.time / 60)}:${String(Math.floor(S.time % 60)).padStart(2, '0')}`,
    ];
    ctx.textAlign = 'left';
    rows.forEach((r, i) => ctx.fillText(r, 440, 286 + i * 36));
    ctx.textAlign = 'center';
    ctx.font = '900 34px system-ui'; ctx.fillStyle = '#ffc440';
    ctx.fillText(`SCORE ${S.score}`, 640, 522);
    ctx.font = '700 18px system-ui'; ctx.fillStyle = '#ffe9c4';
    ctx.fillText('ENTER — next sortie, more fires, stronger wind', 640, 552);
    ctx.textAlign = 'left';
  }
}

function wrapText(ctx, text, cx, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW) {
      ctx.fillText(line.trim(), cx, y);
      y += lineH; line = '';
    }
    line += w + ' ';
  }
  ctx.fillText(line.trim(), cx, y);
}
