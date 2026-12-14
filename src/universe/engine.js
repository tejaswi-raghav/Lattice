// One renderer, one camera, one film stock. Navigation is camera choreography.
import * as THREE from "three";
import { makeSky } from "./materials.js";
import * as builders from "./places.js";

const QUAD_VS = `varying vec2 uv_; void main(){ uv_=uv; gl_Position=vec4(position.xy,0.0,1.0); }`;

const BRIGHT = `uniform sampler2D t; uniform vec2 px; varying vec2 uv_;
void main(){ vec3 c=vec3(0.0);
  for(int x=-1;x<=1;x+=2) for(int y=-1;y<=1;y+=2) c+=texture2D(t,uv_+px*vec2(x,y)).rgb;
  c*=0.25; if(!(c.r+c.g+c.b<60.0)) c=vec3(0.0); float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(0.62,1.05,l),1.0); }`;

const BLUR = `uniform sampler2D t; uniform vec2 dir; varying vec2 uv_;
void main(){ vec3 c=texture2D(t,uv_).rgb*0.227;
  c+=(texture2D(t,uv_+dir*1.385).rgb+texture2D(t,uv_-dir*1.385).rgb)*0.316;
  c+=(texture2D(t,uv_+dir*3.23).rgb+texture2D(t,uv_-dir*3.23).rgb)*0.070;
  gl_FragColor=vec4(c,1.0); }`;

// four-point optical starburst from the brightest light sources
const STREAK = `uniform sampler2D t; uniform vec2 px; varying vec2 uv_;
void main(){ vec3 c=vec3(0.0);
  for(int i=1;i<14;i++){ float k=float(i), w=exp(-k*0.24);
    vec2 h=vec2(px.x*k*1.6,0.0), v=vec2(0.0,px.y*k*1.6);
    c+=w*(max(texture2D(t,uv_+h).rgb-0.45,0.0)+max(texture2D(t,uv_-h).rgb-0.45,0.0)
         +max(texture2D(t,uv_+v).rgb-0.45,0.0)+max(texture2D(t,uv_-v).rgb-0.45,0.0));
  }
  gl_FragColor=vec4(c*0.3,1.0); }`;

const FILM = `uniform sampler2D tScene, tBloom, tStreak; uniform float time, film, travel, expose; uniform vec2 res;
varying vec2 uv_;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec2 d=uv_-0.5; float r2=dot(d,d);
  vec2 uv=0.5+d*(1.0+film*0.028*(r2-0.18));          // gentle lens distortion
  vec2 ca=d*(film*0.0042*(0.25+r2*3.0)+travel*0.02);  // colour separation
  vec3 c=vec3(texture2D(tScene,uv+ca).r, texture2D(tScene,uv).g, texture2D(tScene,uv-ca).b);
  if(travel>0.001){ vec3 z=vec3(0.0); for(int i=1;i<=8;i++) z+=texture2D(tScene,uv-d*travel*0.032*float(i)).rgb; c=mix(c,z/8.0,clamp(travel*1.3,0.0,0.85)); }
  vec3 bloom=texture2D(tBloom,uv).rgb;
  vec3 streak=texture2D(tStreak,uv).rgb;
  c += bloom*(0.35+0.45*film);
  c += vec3(1.0,0.3,0.12)*dot(bloom,vec3(0.5,0.3,0.2))*film*0.55;   // halation
  c += streak*(0.3+0.5*film);
  // film curve: lifted indigo shadows, warm shoulders
  vec3 f=c/(1.0+max(c-0.72,0.0)*0.72);
  f=mix(f, f*f*(3.0-2.0*f), 0.28*film);
  f+=vec3(0.028,0.012,0.062)*film*(1.0-f);
  vec2 cell=floor(uv_*res/1.6);
  float g=h(cell+fract(time*7.3)*91.0)-0.5;
  float lum=dot(f,vec3(0.3,0.59,0.11));
  f+=g*film*0.17*(1.0-lum*0.65);
  f*=1.0-film*0.62*smoothstep(0.18,0.72,r2);
  gl_FragColor=vec4(f*expose,1.0);
}`;

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const DEFAULT_SKY = { top: "#050409", mid: "#191342", low: "#050409", stars: 1, nebula: 0.3, lift: 0 };

export function createUniverse(canvas, { reducedMotion = false, still = false, onPick, onDrag } = {}) {
  THREE.ColorManagement.enabled = false; // colours are authored for the screen
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: still });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.5, 2000);
  const sky = makeSky();
  scene.add(sky);

  const opts = { type: THREE.HalfFloatType, depthBuffer: false };
  const sceneRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const [a, b, streakRT] = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(4, 4, opts));
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const bright = pass(BRIGHT, { t: { value: null }, px: { value: new THREE.Vector2() } });
  const blur = pass(BLUR, { t: { value: null }, dir: { value: new THREE.Vector2() } });
  const streak = pass(STREAK, { t: { value: null }, px: { value: new THREE.Vector2() } });
  const film = pass(FILM, {
    tScene: { value: sceneRT.texture }, tBloom: { value: null }, tStreak: { value: null },
    time: { value: 0 }, film: { value: 0.75 }, travel: { value: 0 }, expose: { value: 1 }, res: { value: new THREE.Vector2() },
  });
  const draw = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quad, quadCam); };

  let place = null, name = null, flight = null, data = {}, quality = 1, raf = 0, last = 0, W = 1, H = 1;
  const pointer = new THREE.Vector2(), eased = new THREE.Vector2();
  const cur = { pos: new THREE.Vector3(0, 10, 40), look: new THREE.Vector3(0, 20, -50), fov: 55 };
  let goal = null, roll = 0;
  // part of the screen covered by words, so the subject is framed beside or above them
  const inset = { x: 0, y: 0 }, want = { x: 0, y: 0 };

  function resize() {
    W = canvas.clientWidth || window.innerWidth; H = canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, W < 800 ? 1.25 : 1.5) * quality;
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    const w = Math.round(W * dpr), h = Math.round(H * dpr);
    sceneRT.setSize(w, h);
    a.setSize(w >> 2, h >> 2); b.setSize(w >> 2, h >> 2); streakRT.setSize(w >> 2, h >> 2);
    film.uniforms.res.value.set(w, h);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    scene.traverse((o) => { if (o.isPoints) o.material.uniforms.px.value = dpr * (H / 900); });
    render(last);
  }

  function applySky(s) {
    const u = sky.material.uniforms;
    u.top.value.set(s.top); u.mid.value.set(s.mid); u.low.value.set(s.low);
    u.stars.value = s.stars; u.nebula.value = s.nebula; u.lift.value = s.lift; u.band.value = s.band || 0.55;
  }

  function disposePlace(p) {
    scene.remove(p.group);
    const seen = new Set();
    p.group.traverse((o) => {
      if (o.geometry && !o.isSprite) seen.add(o.geometry);
      for (const m of [].concat(o.material || [])) {
        seen.add(m);
        if (m.map && !m.map.userData.shared) seen.add(m.map);
      }
      if (o.isInstancedMesh) seen.add(o);
    });
    seen.forEach((x) => x.dispose?.());
  }

  function mount(n) {
    if (place) disposePlace(place);
    name = n;
    place = (builders[n] || builders.crossroads)(data);
    scene.add(place.group);
    applySky(place.sky || DEFAULT_SKY);
    goal = place.pose;
    const dpr = renderer.getPixelRatio();
    scene.traverse((o) => { if (o.isPoints) o.material.uniforms.px.value = dpr * (H / 900); });
  }

  const fovFor = (p) => (W / H < 0.85 ? p.portraitFov || p.fov + 24 : p.fov);

  function snap() {
    cur.pos.copy(goal.pos); cur.look.copy(goal.look); cur.fov = fovFor(goal);
  }

  /** Travel to a place. Calling again mid-flight simply redirects the flight. */
  function go(n, newData, { instant = false } = {}) {
    if (newData) data = newData;
    if (!place || instant || reducedMotion || still) {
      mount(n); snap(); flight = null; roll = 0;
      film.uniforms.travel.value = 0;
      render(last);
      return;
    }
    if (n === name && !flight) return refresh(newData);
    flight = {
      to: n, t: 0, swapped: false, dur: 1.7,
      from: { pos: cur.pos.clone(), look: cur.look.clone(), fov: cur.fov },
      spin: n === "inverted" || name === "inverted" ? Math.PI : 0.35,
    };
    wake();
  }

  /** Rebuild the current place with new data, without moving the camera. */
  function refresh(newData) {
    if (newData) data = newData;
    if (!name) return;
    const g = goal;
    mount(name);
    if (name === "museum" && g) goal = g;
    render(last);
  }

  function step(dt, time) {
    eased.lerp(pointer, Math.min(1, dt * 3));
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.dur);
      const t = flight.t;
      if (t >= 0.5 && !flight.swapped) { mount(flight.to); flight.swapped = true; }
      const bell = Math.sin(Math.PI * t);
      const dir = flight.from.look.clone().sub(flight.from.pos).normalize();
      if (!flight.swapped) {
        const k = ease(t * 2);
        cur.pos.copy(flight.from.pos).addScaledVector(dir, k * 46);
        cur.look.copy(flight.from.look).addScaledVector(dir, k * 46);
        roll = k * flight.spin * 0.5;
        cur.fov = flight.from.fov + k * 18;
      } else {
        const k = ease((t - 0.5) * 2);
        const back = goal.pos.clone().sub(goal.look).normalize();
        cur.pos.copy(goal.pos).addScaledVector(back, (1 - k) * 60);
        cur.pos.y += (1 - k) * 14;
        cur.look.copy(goal.look);
        roll = -(1 - k) * flight.spin * 0.5;
        cur.fov = fovFor(goal) + (1 - k) * 18;
      }
      film.uniforms.travel.value = bell ** 2;
      if (t >= 1) { flight = null; roll = 0; film.uniforms.travel.value = 0; }
    } else if (goal) {
      const k = Math.min(1, dt * 2.6);
      cur.pos.lerp(goal.pos, k); cur.look.lerp(goal.look, k);
      cur.fov += (fovFor(goal) - cur.fov) * k;
    }
    render(time);
  }

  function render(time) {
    if (!place) return;
    const t = reducedMotion ? 0 : time;
    place.update?.(t);
    sky.material.uniforms.time.value = t;
    scene.traverse((o) => { if (o.isPoints) o.material.uniforms.time.value = t; });
    camera.position.copy(cur.pos);
    if (!reducedMotion) {
      const d = cur.pos.distanceTo(cur.look) * 0.018;
      camera.position.x += eased.x * d;
      camera.position.y -= eased.y * d * 0.6;
    }
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    camera.lookAt(cur.look);
    if (still || reducedMotion) Object.assign(inset, want);
    else { inset.x += (want.x - inset.x) * 0.12; inset.y += (want.y - inset.y) * 0.12; }
    camera.fov = cur.fov;
    camera.setViewOffset(W, H, -inset.x, inset.y, W, H); // also rebuilds the projection
    sky.position.copy(camera.position);

    renderer.setRenderTarget(sceneRT);
    renderer.render(scene, camera);
    bright.uniforms.t.value = sceneRT.texture;
    bright.uniforms.px.value.set(1 / sceneRT.width, 1 / sceneRT.height);
    draw(bright, a);
    streak.uniforms.t.value = a.texture;
    streak.uniforms.px.value.set(1 / a.width, 1 / a.height);
    draw(streak, streakRT);
    for (const spread of [1, 2.4]) {
      blur.uniforms.t.value = a.texture; blur.uniforms.dir.value.set(spread / a.width, 0); draw(blur, b);
      blur.uniforms.t.value = b.texture; blur.uniforms.dir.value.set(0, spread / a.height); draw(blur, a);
    }
    film.uniforms.tBloom.value = a.texture;
    film.uniforms.tStreak.value = streakRT.texture;
    film.uniforms.time.value = t;
    draw(film, null);
  }

  // Slow devices get a smaller picture instead of a stuttering one.
  let slow = 0;
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const time = now / 1000;
    const interval = flight ? 0 : 1 / 32; // ambient drift needs no more than ~30fps
    if (time - last < interval) return;
    const dt = Math.min(0.05, last ? time - last : 0.016);
    if (last && time - last > 0.085) slow++; else slow = Math.max(0, slow - 1);
    last = time;
    if (slow > 40 && quality > 0.55) { quality -= 0.2; slow = 0; resize(); }
    step(dt, time);
  }
  function wake() { if (!raf && !still && !reducedMotion && !document.hidden) raf = requestAnimationFrame(loop); }
  function sleep() { cancelAnimationFrame(raf); raf = 0; }
  const onVis = () => (document.hidden ? sleep() : wake());

  // ---- pointer: parallax, picking and dragging objects -------------------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let down = null;
  const toNdc = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  };
  function hit(e) {
    if (!place?.picks?.length) return null;
    toNdc(e);
    let o = ray.intersectObjects(place.picks, true)[0]?.object;
    while (o && o.userData.id === undefined) o = o.parent;
    return o || null;
  }
  const onMove = (e) => {
    pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    if (down?.drag) {
      toNdc(e);
      const p = ray.ray.intersectPlane(floor, new THREE.Vector3());
      if (p) {
        const len = Math.hypot(p.x, p.z), k = len > 12.5 ? 12.5 / len : 1;
        down.drag.position.x = p.x * k; down.drag.position.z = p.z * k;
        down.moved = true;
        render(last);
      }
    }
  };
  const onDown = (e) => {
    const o = hit(e);
    down = { x: e.clientX, y: e.clientY, o, drag: name === "personalWorld" && onDrag && o ? o : null };
  };
  const onUp = (e) => {
    if (!down) return;
    if (down.drag && down.moved) onDrag(down.drag.userData.id, down.drag.position.x, down.drag.position.z);
    else if (down.o && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) onPick?.(name, down.o.userData.id);
    down = null;
  };

  window.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerdown", onDown);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", onVis);
  resize();
  wake();

  return {
    go, refresh,
    setInset(x, y) { want.x = x; want.y = y; render(last); },
    /** Fly the camera along the current place's path (the museum timeline). */
    travel(k) { if (place?.travelTo) { goal = place.travelTo(k); if (reducedMotion || still) { snap(); render(last); } else wake(); } },
    setFilm(v) { film.uniforms.film.value = v; render(last); },
    setExpose(v) { film.uniforms.expose.value = v; },
    /** Direct camera control, used by the arrival sequence. */
    direct(n, pose, r = 0, travel = 0) {
      if (n !== name) mount(n);
      flight = null;
      goal = { pos: pose.pos.clone(), look: pose.look.clone(), fov: pose.fov, portraitFov: pose.portraitFov };
      snap(); roll = r; film.uniforms.travel.value = travel;
      if (still) render(last);
    },
    settle() { roll = 0; film.uniforms.travel.value = 0; film.uniforms.expose.value = 1; goal = place.pose; },
    pose: () => place?.pose,
    renderAt(t) { last = t; render(t); },
    info: () => ({ place: name, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, quality }),
    dispose() {
      sleep();
      window.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
      if (place) disposePlace(place);
      [sceneRT, a, b, streakRT].forEach((x) => x.dispose());
      renderer.dispose();
    },
  };
}
