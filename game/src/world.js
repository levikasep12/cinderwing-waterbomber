// Cinderwing world: the Emberfall archipelago as data.
// One volcanic main island, two satellite islets, a lagoon, a runway
// strip on the south shore, thermal rings over the ridge, and the
// wildfires a sortie must douse. Everything is seeded so every pilot
// flies the same island.

export function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Island lobes: centre (m), radii (m), peak height (m), rotation.
export const ISLANDS = [
  { x: 0, y: 900, rx: 2600, ry: 2100, h: 340, rot: 0.35 },     // main island body
  { x: -650, y: 1750, rx: 1250, ry: 1050, h: 620, rot: 0.1 }, // volcano cone
  { x: 1350, y: 1500, rx: 1050, ry: 820, h: 300, rot: -0.4 },  // east ridge
  { x: 420, y: -350, rx: 1500, ry: 780, h: 130, rot: 0.08 },   // south shore / strip
  { x: -3300, y: -900, rx: 900, ry: 700, h: 190, rot: 0.5 },   // west islet
  { x: 3600, y: 300, rx: 800, ry: 980, h: 230, rot: -0.2 },    // east islet
  { x: 900, y: 3600, rx: 1100, ry: 760, h: 260, rot: 0.25 },   // north islet
];

export const VOLCANO = { x: -650, y: 1750, craterR: 260, rimH: 618 };

// Kestrel Strip: runway centre, heading (rad, 0 = north), half-length.
export const RUNWAY = { x: 420, y: -420, heading: Math.PI / 2, halfLen: 520, halfWid: 26 };

export function terrainHeight(x, y) {
  let h = -14; // sea floor
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dy = y - isl.y;
    const c = Math.cos(-isl.rot), s = Math.sin(-isl.rot);
    const u = (dx * c - dy * s) / isl.rx;
    const v = (dx * s + dy * c) / isl.ry;
    const d2 = u * u + v * v;
    if (d2 < 2.6) {
      const lobe = isl.h * Math.exp(-d2 * 1.55);
      // ridged detail so slopes read as terrain, not pudding
      const ridge = 1 + 0.16 * Math.sin(x * 0.004 + y * 0.0031) * Math.sin(y * 0.0052 - x * 0.0017);
      h = Math.max(h, lobe * ridge - 10);
    }
  }
  // crater bowl
  const cd = Math.hypot(x - VOLCANO.x, y - VOLCANO.y);
  if (cd < VOLCANO.craterR * 1.7) {
    const bowl = VOLCANO.rimH - 150 * Math.exp(-(cd * cd) / (VOLCANO.craterR * VOLCANO.craterR * 0.55));
    h = Math.min(h, Math.max(bowl, h - 170 * Math.exp(-(cd * cd) / (VOLCANO.craterR ** 2))));
  }
  // flatten the strip and its apron
  const rdx = x - RUNWAY.x, rdy = y - RUNWAY.y;
  const along = rdx * Math.sin(RUNWAY.heading) + rdy * Math.cos(RUNWAY.heading);
  const across = rdx * Math.cos(RUNWAY.heading) - rdy * Math.sin(RUNWAY.heading);
  const flat = Math.exp(-((along / (RUNWAY.halfLen * 1.25)) ** 2) - ((across / 190) ** 2));
  h = h * (1 - flat) + 16 * flat;
  // approach corridor: cap terrain under both finals so a sane
  // glidepath exists, rising gently away from the threshold
  if (Math.abs(across) < 300 && Math.abs(along) < 3000) {
    const cap = 20 + Math.max(0, Math.abs(along) - 650) * 0.022 + Math.abs(across) * 0.12;
    h = Math.min(h, cap);
  }
  // the south lagoon: open scoop water in the bay
  const bay = Math.exp(-(((x + 1350) / 1550) ** 2) - (((y + 2050) / 820) ** 2));
  h = h * (1 - bay * 0.94) - 9 * bay;
  return h;
}

export function isSea(x, y) { return terrainHeight(x, y) < 1.5; }

// Thermal rings the sortie threads first, over the ridge and lagoon.
export const RINGS = [
  { x: 150, y: 350, z: 455, r: 58, heading: 0.15 },
  { x: 1050, y: 1150, z: 420, r: 58, heading: 0.65 },
  { x: 350, y: 2150, z: 520, r: 62, heading: -0.7 },
];

// Wildfire seats on the forested slopes (z filled from terrain).
export const FIRE_SEATS = [
  { x: 780, y: 980, name: 'Pinefall slope' },
  { x: -150, y: 1250, name: 'Crater road' },
  { x: 1500, y: 1750, name: 'East ridge' },
  { x: -1150, y: 850, name: 'West terraces' },
  { x: 350, y: 2900, name: 'North pinewood' },
];

export function scatterTrees(count = 900, seed = 41) {
  const rnd = makeRng(seed);
  const trees = [];
  let guard = 0;
  while (trees.length < count && guard++ < count * 30) {
    const x = (rnd() - 0.5) * 8200;
    const y = (rnd() - 0.5) * 8200 + 900;
    const h = terrainHeight(x, y);
    if (h > 26 && h < 330) trees.push({ x, y, z: h, s: 0.75 + rnd() * 0.9, tone: rnd() });
  }
  return trees;
}

export function scatterClouds(count = 46, seed = 97) {
  const rnd = makeRng(seed);
  return Array.from({ length: count }, () => ({
    x: (rnd() - 0.5) * 14000,
    y: (rnd() - 0.5) * 14000 + 800,
    z: 780 + rnd() * 520,
    s: 260 + rnd() * 520,
    drift: 2 + rnd() * 3,
  }));
}

export const BOATS = [
  { x: -1900, y: -1500, heading: 0.7, hue: '#e8f2f4' },
  { x: 2400, y: -1100, heading: -1.2, hue: '#f4d8a8' },
  { x: 1750, y: 2900, heading: 2.4, hue: '#e8f2f4' },
  { x: -2600, y: 1900, heading: 1.9, hue: '#f2b8a0' },
];

export const LIGHTHOUSE = { x: -2050, y: -350 };

export function compassName(deg) {
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return names[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}
