// Reusable set pieces: cities, road, figures, vehicles, furniture, islands.
import * as THREE from "three";
import { C, col, rng, facadeMaterial, glowTexture } from "./materials.js";

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color: col(color), roughness: 0.62, metalness: 0.08, ...o });
export const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
};
export function sprite(map, size, { additive = false, opacity = 1, depthWrite = false } = {}) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map, transparent: true, opacity, depthWrite,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  }));
  s.scale.set(size, size * (map.image.height / map.image.width), 1);
  return s;
}

// ---------------------------------------------------------------- light carpet
/** Tens of thousands of point lights laid on a street grid: a city from far above. */
export function lightCarpet({ count = 60000, radius = 700, seed = 5, palette = [C.gold, C.gold, C.starlight, C.vermilion, C.cyan, C.ultra, C.gold, C.violet], size = 2.4 }) {
  const r = rng(seed);
  const pos = new Float32Array(count * 3), color = new Float32Array(count * 3), s = new Float32Array(count);
  const cols = palette.map(col);
  for (let i = 0; i < count; i++) {
    // denser toward the middle, snapped to avenues so it reads as architecture
    let x = (r() - 0.5) * 2 * radius, z = -r() * radius * 1.6 + radius * 0.25;
    const pick = r();
    if (pick < 0.3) x = Math.round(x / 17) * 17 + (r() - 0.5) * 1.6;
    else if (pick < 0.55) z = Math.round(z / 23) * 23 + (r() - 0.5) * 1.6;
    pos.set([x, r() * r() * 5, z], i * 3);
    const c = cols[Math.floor(r() * cols.length)];
    color.set([c.r, c.g, c.b], i * 3);
    s[i] = size * (0.35 + r() * r() * 2.2);
  }
  return points(pos, color, s);
}

export function points(pos, color, size) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("tint", new THREE.BufferAttribute(color, 3));
  g.setAttribute("size", new THREE.BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, px: { value: 1 } },
    vertexShader: `attribute vec3 tint; attribute float size; uniform float time, px; varying vec3 c; varying float a;
      void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv;
        float s=size*px*420.0/-mv.z; gl_PointSize=clamp(s,1.0,26.0*px);
        a=clamp(s,0.35,1.0)*(0.82+0.18*sin(time*1.4+position.x*3.1+position.z)); c=tint; }`,
    fragmentShader: `varying vec3 c; varying float a; void main(){ float d=length(gl_PointCoord-0.5);
      float k=smoothstep(0.5,0.12,d); if(k<0.01) discard; gl_FragColor=vec4(c*k*a,k*a); }`,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  return p;
}

// ---------------------------------------------------------------- towers
const BOX = new THREE.BoxGeometry(1, 1, 1);
/** Instanced skyline. `where(r)` returns [x, z, width, depth, height] or null. */
export function skyline({ count, seed = 9, where, fog, fogNear, fogFar, style = 3 }) {
  const r = rng(seed);
  const m = new THREE.InstancedMesh(BOX, facadeMaterial({ style, fog, fogNear, fogFar }), count * 2);
  const q = new THREE.Object3D();
  let n = 0;
  for (let i = 0; i < count; i++) {
    const t = where(r);
    if (!t) continue;
    const [x, z, w, d, h] = t;
    q.position.set(x, h / 2, z); q.scale.set(w, h, d); q.updateMatrix(); m.setMatrixAt(n++, q.matrix);
    if (r() < 0.45) { // setback crown
      const h2 = h * (0.15 + r() * 0.3);
      q.position.set(x, h + h2 / 2, z); q.scale.set(w * 0.6, h2, d * 0.6); q.updateMatrix(); m.setMatrixAt(n++, q.matrix);
    }
  }
  m.count = n;
  m.frustumCulled = false;
  return m;
}

/** A single large collage building, lit like a daytime photograph pasted on night. */
export function tower(style, w, h, d, { day = 1 } = {}) {
  const g = new THREE.Group();
  const mat = facadeMaterial({ style, day, fogNear: 400, fogFar: 1200 });
  const box = (bw, bh, bd, y) => { const m = mesh(BOX, mat, 0, y + bh / 2, 0); m.scale.set(bw, bh, bd); g.add(m); return m; };
  const stone = std(style === 0 ? "#c9a878" : style === 1 ? "#e8ebee" : style === 2 ? "#3c5872" : "#cfc0a6", { emissive: col("#2a2430") });
  const ledge = (lw, ld, y, lh = 0.8) => g.add(mesh(new THREE.BoxGeometry(lw, lh, ld), stone, 0, y, 0));
  if (style === 3) {
    box(w, h * 0.62, d, 0); ledge(w + 0.8, d + 0.8, h * 0.62);
    box(w * 0.74, h * 0.24, d * 0.74, h * 0.62); ledge(w * 0.74 + 0.6, d * 0.74 + 0.6, h * 0.86);
    box(w * 0.46, h * 0.14, d * 0.46, h * 0.86);
    g.add(mesh(new THREE.ConeGeometry(w * 0.16, h * 0.09, 8), stone, 0, h * 1.045, 0));
  } else if (style === 2) {
    box(w, h, d, 0);
    const cap = mesh(BOX, mat, -w * 0.1, h + h * 0.06, 0); cap.scale.set(w * 0.8, h * 0.12, d); cap.rotation.z = 0.12; g.add(cap);
  } else if (style === 1) {
    for (let i = 0; i < 6; i++) { // twisting floors
      const b = box(w, h / 6 - 0.5, d, (i * h) / 6); b.rotation.y = i * 0.09;
      ledge(w + 0.5, d + 0.5, ((i + 1) * h) / 6 - 0.3, 0.45);
    }
    g.add(mesh(new THREE.CylinderGeometry(w * 0.3, w * 0.3, 2.4, 20), stone, 0, h + 1.2, 0));
  } else {
    box(w, h, d, 0); ledge(w + 1.6, d + 1.6, h, 1.4); ledge(w + 0.7, d + 0.7, h * 0.2, 0.7);
    for (let x = -w / 2 + 1.3; x < w / 2; x += 2.6) g.add(mesh(new THREE.BoxGeometry(0.5, 1.3, 0.7), stone, x, h - 1.4, d / 2 + 0.2));
  }
  g.userData.facade = mat;
  return g;
}

// ---------------------------------------------------------------- road
export function road({ length = 520, width = 17, rise = 0.0011, from = 90 } = {}) {
  const geo = new THREE.PlaneGeometry(width, length, 10, 220);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -length / 2 + 40);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const d = Math.max(0, -p.getZ(i) - from);
    p.setY(i, d * d * rise);
  }
  const mat = new THREE.ShaderMaterial({
    uniforms: { width: { value: width } },
    vertexShader: `varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float width; varying vec3 p;
      float h(vec2 v){ return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 v){ vec2 i=floor(v), f=fract(v); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+1.),f.x), f.y); }
      void main(){
        float x=p.x, z=p.z;
        float grit = h(floor(vec2(x,z)*14.0))*0.11 + n(vec2(x,z)*2.2)*0.06 + n(vec2(x*1.6,z*0.07))*0.09;
        vec3 c = vec3(0.075,0.07,0.085)+grit;
        c -= 0.035*smoothstep(1.3,0.0,abs(abs(x)-3.6));
        float worn = 0.72+0.28*n(vec2(x*9.0,z*1.7));
        float dash = step(abs(x),0.19)*step(fract(z/9.0),0.56) + step(abs(x-0.55),0.09);
        c = mix(c, vec3(0.98,0.68,0.14)*worn, clamp(dash,0.0,1.0));
        c = mix(c, vec3(0.8,0.78,0.72)*worn, step(abs(abs(x)-width*0.45),0.14));
        float far = smoothstep(150.0,430.0,-z);
        c = mix(c, vec3(0.12,0.08,0.28), far);
        gl_FragColor=vec4(c,1.0);
      }`,
  });
  return new THREE.Mesh(geo, mat);
}

// ---------------------------------------------------------------- objects
export function vintageCar(color = C.vermilion) {
  const g = new THREE.Group();
  const paint = std(color, { roughness: 0.22, metalness: 0.45, emissive: col(color).multiplyScalar(0.16) });
  const chrome = std("#dfe4ee", { roughness: 0.18, metalness: 0.9, emissive: col("#30343c") });
  const glass = std("#1b2b52", { roughness: 0.08, metalness: 0.6 });
  const rubber = std("#0c0b0f", { roughness: 0.9 });
  const extrude = (pts, depth, mat, bevel = 0.14) => {
    const s = new THREE.Shape();
    s.moveTo(...pts[0]);
    for (const p of pts.slice(1)) p.length === 4 ? s.quadraticCurveTo(...p) : s.lineTo(...p);
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 20 });
    geo.translate(0, 0, -depth / 2);
    return new THREE.Mesh(geo, mat);
  };
  g.add(extrude([[-2.6, 0.35], [-2.7, 0.9, -2.3, 1.02], [-1.0, 1.12], [1.1, 1.14], [2.5, 1.02, 2.65, 0.66], [2.6, 0.35]], 1.7, paint, 0.2));
  g.add(extrude([[-0.9, 1.1], [-0.55, 1.75], [0.1, 1.84, 0.75, 1.72], [1.35, 1.12]], 1.45, paint, 0.08));
  g.add(extrude([[-0.66, 1.18], [-0.42, 1.64], [0.1, 1.7, 0.66, 1.6], [1.08, 1.18]], 1.66, glass, 0.02));
  g.add(mesh(new THREE.BoxGeometry(0.08, 0.52, 1.7), paint, 0.15, 1.45, 0));
  for (const x of [-1.65, 1.65]) for (const z of [-0.98, 0.98]) {
    g.add(mesh(new THREE.TorusGeometry(0.34, 0.15, 12, 28), rubber, x, 0.36, z));
    const hub = mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.16, 24), chrome, x, 0.36, z); hub.rotation.x = Math.PI / 2; g.add(hub);
  }
  for (const x of [-2.78, 2.78]) g.add(mesh(new THREE.BoxGeometry(0.16, 0.16, 1.9), chrome, x, 0.5, 0));
  for (const z of [-0.6, 0.6]) {
    g.add(mesh(new THREE.SphereGeometry(0.17, 16, 12), new THREE.MeshBasicMaterial({ color: col(C.starlight) }), -2.72, 0.82, z));
    g.add(mesh(new THREE.BoxGeometry(0.1, 0.2, 0.22), new THREE.MeshBasicMaterial({ color: col("#ff2a18") }), 2.75, 0.82, z));
  }
  return g;
}

/** A dreaming figure in a dark suit, arms open, falling upward. */
export function floatingFigure() {
  const g = new THREE.Group();
  const suit = std("#14111f", { roughness: 0.75, emissive: col("#05040a") });
  const skin = std("#c98d6b"), shirt = std("#f4efe4", { emissive: col("#3a3830") });
  const limb = (a, b, r, mat) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va);
    const m = mesh(new THREE.CapsuleGeometry(r, d.length(), 6, 12), mat);
    m.position.copy(va).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.add(m);
  };
  limb([0, 0, 0], [0, 1.05, 0], 0.34, suit);
  limb([0, 0.62, 0.3], [0, 1.02, 0.3], 0.07, shirt);
  g.add(mesh(new THREE.SphereGeometry(0.27, 20, 16), skin, 0, 1.72, 0.03));
  g.add(mesh(new THREE.SphereGeometry(0.285, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), std("#1c1210"), 0, 1.76, 0));
  for (const s of [-1, 1]) {
    limb([s * 0.34, 1.05, 0], [s * 0.98, 0.86, 0.05], 0.13, suit);
    limb([s * 0.98, 0.86, 0.05], [s * 1.5, 1.04, 0.18], 0.11, suit);
    g.add(mesh(new THREE.SphereGeometry(0.11, 10, 8), skin, s * 1.66, 1.09, 0.2));
    limb([s * 0.17, -0.1, 0], [s * 0.42, -1.0, 0.12], 0.17, suit);
    limb([s * 0.42, -1.0, 0.12], [s * 0.5, -1.86, -0.05], 0.13, suit);
    limb([s * 0.5, -1.98, -0.05], [s * 0.54, -2.0, 0.25], 0.12, suit);
  }
  return g;
}

export function island(radius = 14, top = "#2c2350", rock = "#221a3a", seed = 3) {
  const g = new THREE.Group();
  const r = rng(seed);
  const geo = new THREE.CylinderGeometry(radius, radius * 0.08, radius * 1.1, 48, 12);
  const p = geo.attributes.position;
  const jit = Array.from({ length: 97 }, () => r());
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y > radius * 0.54) continue;
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const k = 1 + (jit[Math.abs(Math.floor(a * 13 + y * 1.7)) % 97] - 0.5) * 0.42;
    p.setXYZ(i, p.getX(i) * k, y + (jit[Math.abs(Math.floor(a * 7)) % 97] - 0.5) * 1.6, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  g.add(mesh(geo, std(rock, { flatShading: true, roughness: 0.95 }), 0, -radius * 0.55 - 0.12, 0));
  g.add(mesh(new THREE.CylinderGeometry(radius * 1.01, radius * 1.01, 0.4, 64), std(top, { roughness: 0.85 }), 0, -0.2, 0));
  return g;
}

/** Catalogue of things that can live in a personal world. */
export const OBJECTS = {
  armchair: "Armchair", lamp: "Lamp", books: "Bookshelf", frame: "Photograph", plant: "Plant",
  records: "Record player", telescope: "Telescope", arch: "Portal", car: "Old car", moon: "Small moon", table: "Table", stairs: "Staircase",
};

export function makeObject(type, color, extra = {}) {
  const g = new THREE.Group();
  const main = std(color), dark = std("#1c1626", { roughness: 0.5 }), brass = std("#d9a85a", { metalness: 0.75, roughness: 0.28, emissive: col("#2a1c08") });
  const add = (geo, mat, x, y, z) => { const m = mesh(geo, mat, x, y, z); g.add(m); return m; };
  const box = (w, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  const cyl = (a, b, h, mat, x, y, z) => add(new THREE.CylinderGeometry(a, b, h, 24), mat, x, y, z);
  if (type === "armchair") {
    box(2.4, 0.6, 2, main, 0, 0.75, 0); box(2.4, 1.8, 0.5, main, 0, 1.7, -0.9);
    for (const x of [-1.35, 1.35]) { box(0.45, 1.1, 2.1, main, x, 1.0, 0); const t = cyl(0.25, 0.25, 2.1, main, x, 1.55, 0); t.rotation.x = Math.PI / 2; }
    for (const x of [-1.2, 1.2]) for (const z of [-0.8, 0.8]) cyl(0.09, 0.05, 0.5, brass, x, 0.25, z);
  } else if (type === "lamp") {
    cyl(0.6, 0.7, 0.14, brass, 0, 0.07, 0); cyl(0.05, 0.05, 3.6, brass, 0, 1.9, 0);
    const shade = add(new THREE.CylinderGeometry(0.5, 0.95, 0.95, 28, 1, true), std(color, { side: THREE.DoubleSide, emissive: col(color).multiplyScalar(0.55) }), 0, 3.9, 0);
    shade.castShadow = false;
    const glow = sprite(glowTexture("rgba(255,224,160,0.6)"), 2.4, { additive: true }); glow.position.y = 3.6; g.add(glow);
    const light = new THREE.PointLight(col("#ffc98a"), 11, 14, 1.6); light.position.y = 3.7; g.add(light);
  } else if (type === "books") {
    const r = rng(extra.seed || 4);
    for (const x of [-1.6, 1.6]) box(0.14, 4.2, 0.8, main, x, 2.1, 0);
    for (let y = 0.1; y < 4.2; y += 1.02) {
      box(3.3, 0.1, 0.8, main, 0, y, 0);
      if (y > 3.5) continue;
      for (let x = -1.45; x < 1.35;) {
        const w = 0.1 + r() * 0.16, h = 0.55 + r() * 0.33;
        const b = box(w, h, 0.6, std([C.vermilion, C.gold, C.ultra, C.violet, C.cyan, C.starlight, "#3b6b4f"][Math.floor(r() * 7)]), x + w / 2, y + 0.05 + h / 2, 0.02);
        if (r() < 0.08) b.rotation.z = 0.18;
        x += w + 0.02;
      }
    }
  } else if (type === "frame") {
    const tex = extra.texture;
    box(2.3, 2.85, 0.16, brass, 0, 2.6, 0);
    add(new THREE.PlaneGeometry(2.1, 2.62), new THREE.MeshBasicMaterial({ map: tex || null, color: tex ? 0xffffff : col(color) }), 0, 2.6, 0.09);
    for (const x of [-0.8, 0.8]) { const leg = cyl(0.05, 0.05, 1.4, dark, x, 0.65, 0); leg.rotation.z = x * 0.08; }
  } else if (type === "plant") {
    cyl(0.6, 0.42, 0.9, main, 0, 0.45, 0);
    const leaf = std("#2f7a62", { side: THREE.DoubleSide, emissive: col("#06150f") }), r = rng(11);
    for (let i = 0; i < 46; i++) {
      const l = add(new THREE.SphereGeometry(0.36, 8, 6), leaf, 0, 0, 0), a = i * 2.39, h = 0.9 + r() * 1.9;
      l.position.set(Math.cos(a) * r() * 0.9, h, Math.sin(a) * r() * 0.9);
      l.scale.set(1, 0.12, 0.5); l.rotation.set(r() - 0.5, a, r() - 0.5);
    }
    cyl(0.05, 0.08, 2, dark, 0, 1.5, 0);
  } else if (type === "records") {
    box(2.2, 0.9, 1.7, main, 0, 1.15, 0);
    for (const x of [-0.95, 0.95]) for (const z of [-0.7, 0.7]) cyl(0.07, 0.04, 0.7, brass, x, 0.35, z);
    const disc = cyl(0.68, 0.68, 0.05, dark, -0.25, 1.64, 0); disc.name = "spin";
    const label = cyl(0.22, 0.22, 0.06, std(C.vermilion), -0.25, 1.65, 0); label.name = "spin";
    const arm = box(0.05, 0.05, 1.0, brass, 0.72, 1.74, -0.1); arm.rotation.y = 0.5;
  } else if (type === "telescope") {
    const tube = cyl(0.34, 0.22, 2.8, main, 0, 2.5, 0); tube.rotation.z = -0.85;
    cyl(0.4, 0.4, 0.25, brass, 0.98, 3.37, 0).rotation.z = -0.85;
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3, leg = cyl(0.05, 0.05, 2.6, brass, Math.cos(a) * 0.55, 1.15, Math.sin(a) * 0.55);
      leg.rotation.set(Math.sin(a) * 0.44, 0, -Math.cos(a) * 0.44);
    }
  } else if (type === "arch") {
    for (const x of [-1.5, 1.5]) box(0.55, 3.2, 0.7, main, x, 1.6, 0);
    add(new THREE.TorusGeometry(1.5, 0.29, 12, 40, Math.PI), main, 0, 3.2, 0);
    const veil = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: { value: 0 } },
      vertexShader: `varying vec2 v; void main(){ v=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float time; varying vec2 v; void main(){ float r=length(v*vec2(0.8,0.5));
        float s=0.5+0.5*sin(r*11.0-time*1.6+atan(v.y,v.x)*3.0);
        vec3 c=mix(vec3(0.09,0.29,0.77), vec3(1.0,0.29,0.16), s); c=mix(c,vec3(1.0,0.96,0.87),smoothstep(0.55,0.0,r));
        gl_FragColor=vec4(c,0.88); }`,
    });
    const s = new THREE.Shape();
    s.moveTo(-1.25, -1.6); s.lineTo(1.25, -1.6); s.lineTo(1.25, 1.6); s.absarc(0, 1.6, 1.25, 0, Math.PI); s.lineTo(-1.25, -1.6);
    const v = add(new THREE.ShapeGeometry(s, 32), veil, 0, 1.6, 0); v.name = "veil";
  } else if (type === "car") {
    const car = vintageCar(color); car.scale.setScalar(0.9); g.add(car);
  } else if (type === "moon") {
    const m = add(new THREE.SphereGeometry(1.1, 40, 28), std(color, { emissive: col(color).multiplyScalar(0.42), roughness: 1 }), 0, 4.2, 0);
    m.name = "bob";
    const glow = sprite(glowTexture("rgba(255,245,223,0.55)"), 5.2, { additive: true }); glow.position.y = 4.2; glow.name = "bob"; g.add(glow);
  } else if (type === "table") {
    cyl(1.3, 1.3, 0.16, main, 0, 1.5, 0); cyl(0.12, 0.12, 1.5, brass, 0, 0.75, 0); cyl(0.7, 0.8, 0.1, brass, 0, 0.05, 0);
    cyl(0.18, 0.14, 0.34, std(C.starlight), 0.4, 1.75, 0.2);
  } else if (type === "stairs") {
    for (let i = 0; i < 14; i++) { const s = box(2.2, 0.18, 0.7, main, Math.sin(i * 0.28) * 1.4, 0.3 + i * 0.52, -i * 0.55); s.rotation.y = i * 0.12; }
  }
  return g;
}
