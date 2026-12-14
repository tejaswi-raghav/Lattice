// The environments. Each returns { group, sky, pose, update(t), picks, focus }.
import * as THREE from "three";
import {
  C, col, rng, moonMaterial, planetMaterial, cloudTexture, starTexture, glowTexture,
  silhouetteTexture, printTexture, labelTexture,
} from "./materials.js";
import {
  mesh, sprite, lightCarpet, points, skyline, tower, road, vintageCar, floatingFigure, island, makeObject,
} from "./pieces.js";

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const sph = (r, mat, x, y, z) => mesh(new THREE.SphereGeometry(r, 64, 48), mat, x, y, z);

function lights(g, { sky = "#aebcff", ground = "#3a1d3f", sun = "#ffd9b0", hemi = 1.25, dir = 2.0 } = {}) {
  g.add(new THREE.HemisphereLight(col(sky), col(ground), hemi));
  const d = new THREE.DirectionalLight(col(sun), dir);
  d.position.set(-30, 50, 40);
  g.add(d);
}
function star(g, x, y, z, size) {
  const s = sprite(starTexture(true), size, { additive: true });
  s.position.set(x, y, z);
  g.add(s);
  return s;
}
function shootingStar(g, seed) {
  const r = rng(seed);
  const geo = new THREE.BufferGeometry().setFromPoints([v(0, 0, 0), v(14, 4, 0)]);
  geo.setAttribute("color", new THREE.Float32BufferAttribute([1, 0.96, 0.87, 0, 0, 0], 3));
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending }));
  g.add(line);
  return (t) => {
    const cycle = (t + seed) % 11, k = cycle / 1.2;
    line.visible = k < 1;
    if (line.visible) {
      line.position.set(-60 + r.x0 - k * 60, r.y0 - k * 17, -240);
      line.material.opacity = Math.sin(k * Math.PI);
    } else { r.x0 = r() * 180 - 40; r.y0 = 60 + r() * 60; }
  };
}

// ================================================================ crossroads
export function crossroads() {
  const g = new THREE.Group();
  const anim = [];
  lights(g);
  g.add(road({ width: 20 }));

  // pavements and the dark ground beneath the city
  const ground = mesh(new THREE.PlaneGeometry(400, 300), new THREE.MeshBasicMaterial({ color: col("#0b0918") }), 0, -0.3, -90);
  ground.rotation.x = -Math.PI / 2;
  g.add(ground);
  const lamps = lightCarpet({ count: 2600, radius: 130, size: 0.5, seed: 31 });
  const lp = lamps.geometry.attributes.position;
  for (let i = 0; i < lp.count; i++) { const x = lp.getX(i); if (Math.abs(x) < 10) lp.setX(i, x < 0 ? x - 10 : x + 10); }
  g.add(lamps);

  // the hero buildings, cut out and leaning like a collage
  const heroes = [
    // style, width, height, depth, x, z, lean, turn
    [1, 12, 54, 12, -29, -24, 0.045, 0.3],
    [0, 17, 23, 13, -20, -70, -0.012, 0.34],
    [2, 16, 70, 14, 31, -26, -0.075, -0.38],
    [3, 13, 36, 12, 20, -62, -0.022, -0.22],
    [3, 14, 52, 13, 19, -112, 0, -0.1],
    [1, 9, 30, 9, -31, -128, 0.02, 0.42],
    [2, 12, 42, 12, 42, -58, -0.05, -0.42],
    [0, 13, 30, 11, -48, -48, 0.03, 0.45],
    [3, 10, 28, 10, -19, -150, 0, 0.15],
    [2, 9, 24, 9, 23, -168, 0, -0.15],
  ];
  for (const [style, w, h, d, x, z, lean, turn] of heroes) {
    const t = tower(style, w, h, d);
    t.position.set(x, 0, z);
    t.rotation.set(0, turn, lean);
    g.add(t);
  }
  // distant night skyline flanking the road, leaving the vanishing point open
  g.add(skyline({
    count: 260, seed: 12, fog: "#140f33", fogNear: 130, fogFar: 520,
    where: (r) => {
      const side = r() < 0.5 ? -1 : 1, x = side * (44 + r() * 190), z = -r() * 300 - 30;
      return [x, z, 6 + r() * 10, 6 + r() * 10, 5 + r() * r() * 46];
    },
  }));

  // the sky: a stippled moon where the road is going
  const moon = sph(66, moonMaterial(), -8, 150, -330);
  g.add(moon);
  anim.push((t) => { moon.rotation.y = -0.12 + Math.sin(t * 0.025) * 0.2; });
  const halo = sprite(glowTexture("rgba(196,197,201,0.28)", "rgba(101,54,201,0)"), 250, { additive: true });
  halo.position.set(-8, 150, -348);
  g.add(halo);

  const bodies = [
    [planetMaterial("#0d1c8a", "#6536c9", "#75d9f2", { scale: 1.8 }), 19, -3, 48, -270],
    [planetMaterial("#0e3b40", "#ff4929", "#75d9f2", { scale: 3.6 }), 13, -74, 62, -240],
    [planetMaterial("#9a5a34", "#e3c59a", "#ffc34d", { bands: 4 }), 17, 110, 106, -250],
    [planetMaterial("#3a1a10", "#c2643c", "#ffc34d", { bands: 6 }), 10, 8, 14, -330],
    [planetMaterial("#c4c5c9", "#8a8c99", "#fff5df", { scale: 5 }), 5.5, -38, 62, -200],
    [planetMaterial("#ff4929", "#ffc34d", "#fff5df", { scale: 4 }), 4, 33, 62, -190],
    [planetMaterial("#6536c9", "#d3a2e8", "#fff5df", { scale: 3 }), 3.2, -27, 25, -95],
  ];
  for (const [mat, r, x, y, z] of bodies) {
    const p = sph(r, mat, x, y, z);
    g.add(p);
    anim.push((t) => { p.rotation.y = t * 0.03; p.position.y = y + Math.sin(t * 0.14 + x) * 1.2; });
  }
  const ring = mesh(new THREE.TorusGeometry(24, 1.1, 2, 96), new THREE.MeshBasicMaterial({ color: col("#d8c3a0"), transparent: true, opacity: 0.6 }), 110, 106, -250);
  ring.rotation.set(1.25, 0.3, 0);
  g.add(ring);

  const tex = [cloudTexture(3), cloudTexture(8, [236, 232, 240]), cloudTexture(21)];
  [[0, -29, 25, -52, 30], [1, 33, 30, -112, 26], [2, -46, 9, -88, 32], [1, 6, 24, -215, 24]].forEach(([i, x, y, z, s], n) => {
    const c = sprite(tex[i], s);
    c.position.set(x, y, z);
    g.add(c);
    anim.push((t) => { c.position.x = x + Math.sin(t * 0.045 + n * 2) * 4; });
  });

  const car = vintageCar();
  car.scale.setScalar(2.6);
  car.position.set(-40, 62, -80);
  g.add(car);
  anim.push((t) => {
    car.position.y = 62 + Math.sin(t * 0.33) * 1.8;
    car.rotation.set(Math.sin(t * 0.21) * 0.1 - 0.12, 0.35 + Math.sin(t * 0.13) * 0.12, -0.22 + Math.sin(t * 0.27) * 0.05);
  });
  anim.push(shootingStar(g, 2));

  return {
    group: g,
    sky: { top: "#050409", mid: "#0c0a24", low: "#050409", stars: 1.5, nebula: 0.1, lift: 0 },
    pose: { pos: v(0, 5.2, 27), look: v(0, 28, -90), fov: 61, portraitFov: 82 },
    update: (t) => anim.forEach((f) => f(t)),
  };
}

// ================================================================ inverted city
export function inverted() {
  const g = new THREE.Group();
  const anim = [];
  lights(g, { sky: "#8fb4ff", ground: "#20105a", sun: "#fff0d0" });

  const city = new THREE.Group();
  city.add(skyline({
    count: 1100, seed: 77, fog: "#0a0820", fogNear: 420, fogFar: 900, style: 3,
    where: (r) => {
      const z = -215 - r() * r() * 260, x = (r() - 0.5) * (620 - z * 0.4);
      return [x, z, 4 + r() * 8, 4 + r() * 8, 4 + r() * r() * r() * 34];
    },
  }));
  city.add(lightCarpet({ count: 30000, radius: 560, seed: 13, size: 2.1 }));
  // hero towers hanging lowest, rimmed in vermilion
  [[-105, -225, 17, 52], [-62, -238, 13, 40], [-18, -214, 12, 66], [22, -228, 19, 54], [66, -232, 14, 44], [112, -250, 15, 35], [-156, -260, 16, 34]].forEach(([x, z, w, h], i) => {
    const t = tower(i % 2 ? 3 : 2, w, h, w, { day: 0 });
    t.position.set(x, 0, z);
    city.add(t);
    const glow = sprite(glowTexture(i % 3 ? "rgba(255,73,41,0.75)" : "rgba(255,195,77,0.75)", "rgba(255,73,41,0)"), w * 2, { additive: true });
    glow.position.set(x, h + 1, z + w / 2);
    city.add(glow);
  });
  city.scale.y = -1; // gravity, reversed
  city.position.y = 62;
  g.add(city);

  const figure = floatingFigure();
  figure.scale.setScalar(2.5);
  figure.position.set(5, -10, -42);
  g.add(figure);
  anim.push((t) => {
    figure.position.y = -10 + Math.sin(t * 0.32) * 1.3;
    figure.rotation.set(-0.12, Math.sin(t * 0.17) * 0.25, 0.55 + Math.sin(t * 0.23) * 0.12);
  });
  const cloud = sprite(cloudTexture(41, [178, 204, 250]), 78, { opacity: 0.6 });
  cloud.scale.y *= 0.4;
  cloud.position.set(14, -15, -56);
  g.add(cloud);
  anim.push((t) => { cloud.position.x = 14 + Math.sin(t * 0.03) * 7; });
  star(g, -6, 122, -190, 36);

  return {
    group: g,
    sky: { top: "#030207", mid: "#1a55c9", low: "#0d2f8f", stars: 0.8, nebula: 0.0, lift: 0.17, band: 0.075 },
    pose: { pos: v(0, 8, 34), look: v(0, 17, -80), fov: 58, portraitFov: 82 },
    update: (t) => anim.forEach((f) => f(t)),
  };
}

// ================================================================ the unknown
export function unknown() {
  const g = new THREE.Group();
  const anim = [];
  lights(g);
  g.add(lightCarpet({ count: 120000, radius: 760, seed: 4, size: 2.6 }));
  const roofs = lightCarpet({ count: 9000, radius: 330, seed: 44, size: 1.7, palette: [C.vermilion, C.vermilion, C.gold, C.cyan, C.starlight] });
  roofs.position.y = 14;
  g.add(roofs);
  g.add(skyline({
    count: 1100, seed: 8, fog: "#2a1550", fogNear: 240, fogFar: 900,
    where: (r) => {
      const z = -r() * 520 + 10, x = (r() - 0.5) * (240 - z * 1.3);
      if (Math.abs(x) < 14 && z > -90) return null;
      return [x, z, 4 + r() * 9, 4 + r() * 9, 3 + r() * r() * r() * 58];
    },
  }));
  const corona = sprite(glowTexture("rgba(255,245,223,0.62)", "rgba(255,73,41,0)"), 30, { additive: true });
  corona.position.set(0, 53, -3);
  g.add(corona);
  const figure = sprite(silhouetteTexture(), 9.4);
  figure.material.depthTest = false;
  figure.renderOrder = 5;
  figure.position.set(0, 56, 4);
  g.add(figure);
  anim.push((t) => { figure.position.y = 56 + Math.sin(t * 0.3) * 0.7; });
  const s = star(g, 0, 130, -330, 92);
  anim.push((t) => { const k = 92 * (1 + Math.sin(t * 0.8) * 0.03); s.scale.set(k, k, 1); });

  return {
    group: g,
    sky: { top: "#0d0724", mid: "#3a1a78", low: "#160b30", stars: 0.45, nebula: 0.2, lift: 0.02 },
    pose: { pos: v(0, 82, 56), look: v(0, 54, -62), fov: 56, portraitFov: 70 },
    update: (t) => anim.forEach((f) => f(t)),
  };
}

// ================================================================ museum of time
export function museum({ memories = [] } = {}) {
  const g = new THREE.Group();
  const anim = [];
  const picks = [];
  lights(g, { sky: "#b9a8ff", ground: "#2a1040" });
  const curve = new THREE.CatmullRomCurve3(
    Array.from({ length: 14 }, (_, i) => v(Math.sin(i * 0.95) * 11, Math.sin(i * 0.6) * 3.5 + 1, 10 - i * 19)),
  );
  const tube = mesh(new THREE.TubeGeometry(curve, 320, 0.09, 6), new THREE.MeshBasicMaterial({ color: col(C.gold) }), 0, -6, 0);
  g.add(tube);
  // stars flowing along the river of time
  const n = 2400, pos = new Float32Array(n * 3), tint = new Float32Array(n * 3), size = new Float32Array(n);
  const r = rng(19), cols = [C.starlight, C.gold, C.cyan, C.violet].map(col);
  for (let i = 0; i < n; i++) {
    const p = curve.getPoint(r());
    pos.set([p.x + (r() - 0.5) * 9, p.y - 6 + (r() - 0.5) * 2.5, p.z + (r() - 0.5) * 9], i * 3);
    const c = cols[Math.floor(r() * 4)]; tint.set([c.r, c.g, c.b], i * 3); size[i] = 0.12 + r() * 0.3;
  }
  g.add(points(pos, tint, size));

  let year = null;
  const list = memories.slice(0, 60);
  list.forEach((m, i) => {
    const t = Math.min(0.97, 0.06 + i * Math.min(0.11, 0.9 / Math.max(list.length, 1)));
    const p = curve.getPoint(t);
    const side = i % 2 ? 1 : -1;
    const card = new THREE.Group();
    const face = mesh(new THREE.PlaneGeometry(5.6, 7), new THREE.MeshBasicMaterial({ map: m.texture, color: col('#c9c4ba'), side: THREE.DoubleSide }));
    card.add(face);
    card.position.set(p.x + side * 5.2, p.y + 0.4, p.z);
    card.rotation.y = -side * 0.36;
    g.add(card);
    face.userData.id = m.id;
    picks.push(face);
    anim.push((time) => { card.position.y = p.y + 0.4 + Math.sin(time * 0.35 + i) * 0.22; card.rotation.z = Math.sin(time * 0.2 + i * 1.7) * 0.025; });
    if (m.year && m.year !== year) {
      year = m.year;
      const label = sprite(labelTexture(String(year), { color: C.gold }), 9);
      label.position.set(p.x - side * 4, p.y + 4.6, p.z - 1);
      g.add(label);
    }
  });
  [[-46, 18, -120, 20, "#191342", "#6536c9"], [52, -10, -190, 30, "#3a1408", "#ff4929"]].forEach(([x, y, z, rad, a, b]) =>
    g.add(sph(rad, planetMaterial(a, b, "#ffc34d", { scale: 1.6 }), x, y, z)));
  star(g, 6, 16, -290, 46);

  const travelTo = (k) => {
    const last = Math.min(0.97, 0.06 + Math.max(list.length - 1, 0) * Math.min(0.11, 0.9 / Math.max(list.length, 1)));
    const z = curve.getPoint(0.06 + (last - 0.06) * k).z;
    return { pos: v(0, 2.6, z + 17), look: v(0, 1, z - 12), fov: 56, portraitFov: 84 };
  };
  return {
    group: g,
    sky: { top: "#08050f", mid: "#22114a", low: "#0a0614", stars: 1, nebula: 0.55, lift: 0 },
    pose: travelTo(0), travelTo, picks,
    update: (t) => anim.forEach((f) => f(t)),
  };
}

// ================================================================ constellations
export function constellations({ circles = [], meId } = {}) {
  const g = new THREE.Group();
  const anim = [];
  const picks = [];
  lights(g, { hemi: 0.9, dir: 2.4 });
  const palettes = [["#164bc4", "#0d1b55", "#75d9f2"], ["#ff4929", "#5a1430", "#ffc34d"], ["#6536c9", "#1c0f45", "#d3a2e8"], ["#c98c3a", "#54301a", "#fff5df"], ["#1f8a7a", "#06302e", "#75d9f2"]];
  // you, at the centre of your own sky
  star(g, 0, 0, 0, 9);
  const lineMat = new THREE.LineBasicMaterial({ color: col(C.gold), transparent: true, opacity: 0.55 });
  const thin = new THREE.LineBasicMaterial({ color: col(C.silver), transparent: true, opacity: 0.3 });
  const link = (a, b, mat) => g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), mat));
  circles.forEach((c, i) => {
    const a = (i / Math.max(circles.length, 1)) * Math.PI * 2 + 0.45;
    const at = v(Math.cos(a) * 17, Math.sin(i * 2.1) * 3, Math.sin(a) * 13);
    const [p, q, rim] = palettes[i % palettes.length];
    const world = new THREE.Group();
    world.position.copy(at);
    const body = sph(3.4, planetMaterial(q, p, rim, { scale: 2 + i * 0.4 }), 0, 0, 0);
    body.userData.id = c.id;
    picks.push(body);
    world.add(body);
    // a tiny city living on each shared world
    const r = rng(100 + i);
    for (let k = 0; k < 24; k++) {
      const dir = v(r() - 0.5, r() * 0.8 + 0.1, r() - 0.5).normalize();
      const h = 0.25 + r() * 1.1;
      const t = mesh(new THREE.BoxGeometry(0.22, h, 0.22), new THREE.MeshBasicMaterial({ color: col(r() < 0.5 ? C.gold : rim) }));
      t.position.copy(dir).multiplyScalar(3.35 + h / 2);
      t.quaternion.setFromUnitVectors(v(0, 1, 0), dir);
      body.add(t);
    }
    const label = sprite(labelTexture(c.name.toUpperCase(), { size: 78 }), 11);
    label.position.y = -5.2;
    world.add(label);
    g.add(world);
    link(v(0, 0, 0), at, lineMat);
    const others = (c.members || []).filter((m) => m.id !== meId);
    others.forEach((m, j) => {
      const b = (j / others.length) * Math.PI * 2 + i;
      const mp = at.clone().add(v(Math.cos(b) * 6, Math.sin(b * 1.7) * 2 + 2, Math.sin(b) * 3.4));
      const dot = sprite(starTexture(false), 3.4, { additive: true });
      dot.position.copy(mp);
      g.add(dot);
      link(at, mp, thin);
      const nm = sprite(labelTexture(m.name, { size: 62, color: C.silver, font: "'Instrument Sans Variable', sans-serif" }), 6.5);
      nm.position.copy(mp).add(v(0, -1.6, 0));
      g.add(nm);
    });
    anim.push((t) => { body.rotation.y = t * 0.07 + i; });
  });
  return {
    group: g,
    sky: { top: "#04040c", mid: "#101044", low: "#07061a", stars: 1.2, nebula: 0.65, lift: -0.05 },
    pose: { pos: v(0, 24, 34), look: v(0, -2, 0), fov: 52, portraitFov: 86 },
    picks,
    update: (t) => anim.forEach((f) => f(t)),
  };
}

// ================================================================ impossible gallery
export function gallery({ works = [] } = {}) {
  const g = new THREE.Group();
  const anim = [];
  const picks = [];
  lights(g, { sky: "#ffd9c0", ground: "#30154a", sun: "#ffc34d" });
  const stone = new THREE.MeshStandardMaterial({ color: col("#d9cbb8"), roughness: 0.75 });
  const dark = new THREE.MeshStandardMaterial({ color: col("#241845"), roughness: 0.6 });
  // a colonnade that climbs out of the world, each arch turning a little further
  for (let i = 0; i < 26; i++) {
    const arch = new THREE.Group();
    for (const x of [-11, 11]) {
      arch.add(mesh(new THREE.BoxGeometry(1.1, 12, 1.1), stone, x, 6, 0));
      arch.add(mesh(new THREE.BoxGeometry(1.9, 0.6, 1.9), dark, x, 0.3, 0));
      arch.add(mesh(new THREE.BoxGeometry(1.7, 0.5, 1.7), dark, x, 12, 0));
    }
    arch.add(mesh(new THREE.TorusGeometry(11, 0.55, 10, 64, Math.PI), stone, 0, 12, 0));
    arch.position.set(0, i * i * 0.055, -i * 9);
    arch.rotation.z = i * i * 0.0009;
    g.add(arch);
  }
  // floating stair treads
  for (let i = 0; i < 130; i++) {
    const z = 16 - i * 1.8, y = Math.max(0, (-z / 9) ** 2 * 0.055) - 0.4;
    const tread = mesh(new THREE.BoxGeometry(9, 0.28, 1.45), i % 2 ? stone : dark, 0, y, z);
    tread.rotation.z = (-z / 9) ** 2 * 0.0009;
    g.add(tread);
  }
  works.slice(0, 24).forEach((w, i) => {
    const side = i % 2 ? 1 : -1, z = -6 - Math.floor(i / 2) * 15 - (i % 2) * 5;
    const y = (-z / 9) ** 2 * 0.055 + 6.2;
    const frame = new THREE.Group();
    frame.add(mesh(new THREE.BoxGeometry(5.7, 7.1, 0.22), new THREE.MeshStandardMaterial({ color: col("#d9a85a"), metalness: 0.7, roughness: 0.3 })));
    const face = mesh(new THREE.PlaneGeometry(5.3, 6.62), new THREE.MeshBasicMaterial({ map: w.texture, color: col('#c9c4ba') }), 0, 0, 0.13);
    face.userData.id = w.id;
    picks.push(face);
    frame.add(face);
    frame.position.set(side * 6.2, y, z);
    frame.rotation.y = -side * 0.42;
    g.add(frame);
    anim.push((t) => { frame.position.y = y + Math.sin(t * 0.3 + i * 1.3) * 0.25; });
  });
  const sun = sph(26, planetMaterial("#ff4929", "#ffc34d", "#fff5df", { bands: 9 }), 0, 46, -340);
  g.add(sun);
  const cl = [cloudTexture(51, [255, 214, 196]), cloudTexture(62, [224, 196, 240])];
  [[-34, -5, -40, 40], [36, -9, -90, 52], [-44, 12, -150, 60], [30, 24, -200, 46]].forEach(([x, y, z, s], i) => {
    const c = sprite(cl[i % 2], s, { opacity: 0.9 });
    c.position.set(x, y, z);
    g.add(c);
    anim.push((t) => { c.position.x = x + Math.sin(t * 0.04 + i) * 5; });
  });
  return {
    group: g,
    sky: { top: "#0b0724", mid: "#b4372f", low: "#2b1060", stars: 0.55, nebula: 0.15, lift: 0.05 },
    pose: { pos: v(0, 6, 25), look: v(0, 8.5, -30), fov: 58, portraitFov: 86 },
    picks,
    update: (t) => anim.forEach((f) => f(t)),
  };
}

// ================================================================ personal world
export const WORLDS = {
  cosmic: { label: "Cosmic City", sky: { top: "#05040c", mid: "#191342", low: "#0a0720", stars: 1.2, nebula: 0.55, lift: -0.05 }, floor: "#2b2160", rock: "#1c1340", wall: "#3a2b80", light: { sky: "#aebcff", ground: "#3a1d3f", sun: "#ffd9b0" } },
  inverted: { label: "Inverted Earth", lum: 1.6, sky: { top: "#030207", mid: "#1a55c9", low: "#0d2f8f", stars: 0.6, nebula: 0, lift: 0.1 }, floor: "#8d877f", rock: "#8a7a9c", wall: "#164bc4", light: { sky: "#cfe0ff", ground: "#203a80", sun: "#fff5df" } },
  heaven: { label: "Analog Heaven", lum: 1.35, sky: { top: "#4a78c8", mid: "#f2c9a8", low: "#8a6fb8", stars: 0.1, nebula: 0, lift: -0.02 }, floor: "#8f7f73", rock: "#8d6a66", wall: "#a88f84", light: { sky: "#fff0e0", ground: "#c98fa8", sun: "#ffd28a" } },
  highway: { label: "Endless Highway", sky: { top: "#050410", mid: "#7a2a6a", low: "#120a1e", stars: 0.8, nebula: 0.1, lift: -0.04 }, floor: "#2a272e", rock: "#1a161f", wall: "#a87a28", light: { sky: "#ffb0c8", ground: "#241830", sun: "#ff9a5a" } },
  lunar: { label: "Lunar Garden", lum: 1.6, sky: { top: "#020207", mid: "#0c1426", low: "#020207", stars: 1.6, nebula: 0.12, lift: -0.1 }, floor: "#51545f", rock: "#3a3c46", wall: "#73757f", light: { sky: "#dfe8ff", ground: "#2a2c3a", sun: "#f4f7ff" } },
  sunset: { label: "The Last Sunset", sky: { top: "#191342", mid: "#ff4929", low: "#3a0f3c", stars: 0.25, nebula: 0.1, lift: -0.03 }, floor: "#5a2448", rock: "#34122e", wall: "#b04a2e", light: { sky: "#ffc9a0", ground: "#4a1040", sun: "#ffb050" } },
};

export function personalWorld({ world, frameTexture } = {}) {
  const theme = WORLDS[world.theme] || WORLDS.cosmic;
  const g = new THREE.Group();
  const anim = [];
  lights(g, { ...theme.light, hemi: theme.lum || 2.1, dir: (theme.lum || 2.1) * 1.1 });
  const home = new THREE.Group();
  home.add(island(14, theme.floor, theme.rock));
  // a woven rug of concentric orbits, and a lit edge to the floating floor
  [[7.2, "#ff4929"], [6.5, "#191342"], [5.2, "#ffc34d"], [4.9, "#164bc4"], [2.6, "#fff5df"], [2.35, "#6536c9"]].forEach(([rad, c], i) => {
    const disc = mesh(new THREE.CircleGeometry(rad, 72), new THREE.MeshStandardMaterial({ color: col(c), roughness: 0.95 }), 0.6, 0.03 + i * 0.008, -0.8);
    disc.rotation.x = -Math.PI / 2;
    home.add(disc);
  });
  const edge = mesh(new THREE.TorusGeometry(14.15, 0.07, 8, 160), new THREE.MeshBasicMaterial({ color: col(C.gold) }), 0, 0, 0);
  edge.rotation.x = Math.PI / 2;
  home.add(edge);
  // one celestial companion, always above the room
  const companion = sph(3.6, world.theme === "lunar" ? planetMaterial("#164bc4", "#75d9f2", "#fff5df", { scale: 2 }) : moonMaterial(), -15, 13, -18);
  g.add(companion);
  anim.push((t) => { companion.rotation.y = t * 0.05; });
  // two walls with a tall window: a room that forgot the rest of its house
  const wall = new THREE.MeshStandardMaterial({ color: col(theme.wall), roughness: 0.9 });
  const trim = new THREE.MeshStandardMaterial({ color: col("#d9a85a"), metalness: 0.7, roughness: 0.3 });
  const panel = (w, h, x, y, z, ry) => { const m = mesh(new THREE.BoxGeometry(w, h, 0.4), wall, x, y, z); m.rotation.y = ry; home.add(m); };
  panel(5, 9, -6.5, 4.5, -9, 0); panel(5, 9, 3.5, 4.5, -9, 0); panel(5.2, 2.4, -1.5, 7.8, -9, 0);
  for (const x of [-4.1, 1.1]) home.add(mesh(new THREE.BoxGeometry(0.16, 6.6, 0.5), trim, x, 3.3, -9));
  home.add(mesh(new THREE.BoxGeometry(5.3, 0.16, 0.5), trim, -1.5, 6.6, -9));
  panel(12, 9, -9, 4.5, -3, Math.PI / 2);

  const objects = new THREE.Group();
  for (const o of world.objects || []) {
    const item = makeObject(o.type, o.color, { texture: o.type === "frame" ? frameTexture : undefined });
    item.position.set(o.x, 0, o.z);
    item.rotation.y = o.r;
    item.scale.setScalar(o.s);
    item.userData.id = o.id;
    objects.add(item);
  }
  home.add(objects);
  g.add(home);

  // each world has its own horizon, not only its own colour
  const far = new THREE.Group();
  g.add(far);
  const r = rng(world.theme.length * 7 + 3);
  if (world.theme === "cosmic") {
    far.add(sph(22, planetMaterial("#0d1c8a", "#6536c9", "#75d9f2", { scale: 1.8 }), 56, 30, -130));
    const c = lightCarpet({ count: 22000, radius: 300, seed: 2, size: 2 }); c.position.y = -55; far.add(c);
  } else if (world.theme === "inverted") {
    const city = skyline({ count: 380, seed: 6, fog: "#1a55c9", fogNear: 190, fogFar: 520, where: (rr) => [(rr() - 0.5) * 420, -rr() * 260 - 30, 5 + rr() * 8, 5 + rr() * 8, 5 + rr() * rr() * 34] });
    city.scale.y = -1; city.position.y = 66; far.add(city);
  } else if (world.theme === "heaven") {
    const t = [cloudTexture(71, [255, 244, 232]), cloudTexture(72, [252, 224, 228])];
    for (let i = 0; i < 26; i++) { const s = sprite(t[i % 2], 30 + r() * 40); s.position.set((r() - 0.5) * 240, -30 + r() * 34 - (i < 16 ? 0 : -30), -40 - r() * 120); far.add(s); }
    for (let i = 0; i < 4; i++) { const t2 = tower(1, 5, 30, 5); t2.position.set(-70 + i * 46, -28, -150); far.add(t2); }
  } else if (world.theme === "highway") {
    const rd = road({ width: 14, rise: 0.0017, from: 60 }); rd.position.set(0, -16, 30); far.add(rd);
    const car = vintageCar(); car.position.set(3.5, -15.9, -42); car.rotation.y = -Math.PI / 2; car.scale.setScalar(1.7); far.add(car);
    far.add(sph(30, moonMaterial(), -40, 46, -240));
  } else if (world.theme === "lunar") {
    far.add(sph(44, moonMaterial(), 40, 28, -190));
    for (let i = 0; i < 6; i++) { const isl = island(3 + r() * 4, "#4d6b5e", "#3a3d4a", i + 9); isl.position.set((r() - 0.5) * 110, -10 + r() * 26, -30 - r() * 70); far.add(isl); }
  } else {
    far.add(sph(34, planetMaterial("#ff4929", "#ffc34d", "#fff5df", { bands: 11 }), 0, 4, -260));
    far.add(skyline({ count: 240, seed: 15, fog: "#c23a34", fogNear: 160, fogFar: 420, where: (rr) => [(rr() - 0.5) * 420, -150 - rr() * 70, 5 + rr() * 9, 6, 4 + rr() * rr() * 30] }));
    far.children[1].position.y = -34;
  }

  const inverted = world.gravity === "inverted";
  if (inverted) {
    // reversed gravity: a second, smaller room hangs overhead
    const twin = island(5, theme.wall, theme.rock, 23);
    twin.rotation.z = Math.PI; twin.position.set(11, 15, -24); g.add(twin);
    const a = makeObject("armchair", C.vermilion); a.rotation.z = Math.PI; a.position.set(11, 15, -24); g.add(a);
  }

  const spin = [], veil = [], bob = [];
  g.traverse((o) => { if (o.name === "spin") spin.push(o); if (o.name === "veil") veil.push(o); if (o.name === "bob") bob.push([o, o.position.y]); });
  anim.push((t) => {
    spin.forEach((o) => { o.rotation.y = t * 1.6; });
    veil.forEach((o) => { o.material.uniforms.time.value = t; });
    bob.forEach(([o, y]) => { o.position.y = y + Math.sin(t * 0.6) * 0.25; });
    home.position.y = Math.sin(t * 0.22) * 0.25;
  });

  return {
    group: g,
    sky: theme.sky,
    pose: { pos: v(12, 10, 20), look: v(-1.2, 3.4, -3), fov: 48, portraitFov: 80 },
    picks: objects.children,
    objects,
    update: (t) => anim.forEach((f) => f(t)),
  };
}

export function plate(opts) { return printTexture(opts); }
