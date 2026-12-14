// Every surface in the universe is generated here. No downloaded imagery.
import * as THREE from "three";

export const C = {
  black: "#08080c", indigo: "#191342", ultra: "#164bc4", violet: "#6536c9",
  vermilion: "#ff4929", gold: "#ffc34d", cyan: "#75d9f2", silver: "#c4c5c9", starlight: "#fff5df",
};
export const col = (h) => new THREE.Color(h);

/** Seeded random so a world looks the same every time it is visited. */
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const NOISE = /* glsl */ `
float h31(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*vn(p); p*=2.03; a*=0.5; } return s; }
`;

// ---------------------------------------------------------------- sky
export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {
      top: { value: col(C.black) }, mid: { value: col(C.indigo) }, low: { value: col(C.black) },
      stars: { value: 1 }, band: { value: 0.55 }, nebula: { value: 0.35 }, lift: { value: 0 }, time: { value: 0 },
    },
    vertexShader: `varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position=p.xyww; }`,
    fragmentShader: NOISE + `
      uniform vec3 top, mid, low; uniform float stars, nebula, lift, band, time; varying vec3 d;
      float starLayer(vec3 v, float scale, float density){
        vec3 p=v*scale; vec3 i=floor(p); float r=h31(i);
        if(r<density) return 0.0;
        vec3 o=vec3(h31(i+1.3),h31(i+2.7),h31(i+4.1))*0.6+0.2;
        float dd=length(fract(p)-o);
        float tw=0.75+0.25*sin(time*(0.6+r*2.0)+r*40.0);
        return smoothstep(0.22,0.0,dd)*tw*(0.4+0.6*h31(i+9.0));
      }
      void main(){
        vec3 v=normalize(d); float y=v.y-lift;
        vec3 c = y>0.0 ? mix(mid, top, smoothstep(0.0,band,y)) : mix(mid, low, smoothstep(0.0,0.4,-y));
        float n=fbm(v*2.6+3.0);
        c += nebula*smoothstep(0.52,0.9,n)*mix(vec3(0.35,0.12,0.62), vec3(0.05,0.3,0.75), fbm(v*4.0));
        float s = starLayer(v,110.0,0.90)*0.8 + starLayer(v,55.0,0.965) + starLayer(v,240.0,0.93)*0.45;
        c += vec3(1.0,0.96,0.9)*s*stars;
        gl_FragColor=vec4(c,1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

// ---------------------------------------------------------------- facades
// Windows are computed from object-space size, so one material serves a whole city.
export function facadeMaterial({ style = 0, day = 0, fog = C.indigo, fogNear = 200, fogFar = 700 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      style: { value: style }, day: { value: day }, fogColor: { value: col(fog) },
      fogNear: { value: fogNear }, fogFar: { value: fogFar }, time: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vP; varying vec3 vN; varying float vSeed; varying float vDist; varying vec3 vS;
      void main(){
        vec3 p=position; mat4 m=modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix*instanceMatrix;
        #endif
        vec3 s=vec3(length(m[0].xyz), length(m[1].xyz), length(m[2].xyz));
        vS=s; vP=(p+vec3(0.0,0.5,0.0))*s; vN=normal; vSeed=fract(sin(dot(m[3].xz,vec2(12.9,78.2)))*43758.5);
        vec4 mv=viewMatrix*m*vec4(p,1.0); vDist=-mv.z;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: NOISE + /* glsl */ `
      uniform int style; uniform float day, fogNear, fogFar, time; uniform vec3 fogColor;
      varying vec3 vP; varying vec3 vN; varying float vSeed; varying float vDist; varying vec3 vS;
      void main(){
        bool roof = abs(vN.y)>0.5;
        float u = abs(vN.x)>0.5 ? vP.z : vP.x;
        float w = abs(vN.x)>0.5 ? vS.z : vS.x;
        float face = abs(vN.x)>0.5 ? 0.72 : 1.0;
        float H = vS.y;
        vec3 c; float emit=0.0;
        vec2 cell = style==0 ? vec2(2.6,3.6) : style==1 ? vec2(1.5,2.6) : style==2 ? vec2(1.8,2.4) : vec2(2.0,3.0);
        vec2 q = vec2(u + w*0.5, vP.y)/cell;
        vec2 id=floor(q), f=fract(q);
        float lit = step(0.62 - 0.2*vSeed, h21(id+vSeed*91.0));
        float win;
        if(style==0){ // brick with arched windows
          float arch = max(abs(f.x-0.5)-0.24, 0.0);
          float body = step(abs(f.x-0.5),0.24)*step(0.18,f.y)*step(f.y,0.66);
          float cap  = step(length(vec2(f.x-0.5,(f.y-0.66)*(cell.y/cell.x))),0.24)*step(0.66,f.y);
          win=max(body,cap);
          vec3 brick = mix(vec3(0.62,0.3,0.17), vec3(0.74,0.45,0.24), h21(floor(vec2(u*3.0,vP.y*7.0))));
          float cornice = step(0.9,f.y)*step(mod(id.y,2.0),0.5);
          c = mix(brick, vec3(0.86,0.74,0.56), cornice);
          c = mix(c, vec3(0.82,0.7,0.52), step(abs(f.x-0.5),0.3)*step(0.66,f.y)*step(f.y,0.88)*(1.0-cap));
        } else if(style==1){ // white banded tower with ribbon windows
          win = step(0.28,f.y)*step(f.y,0.74)*step(0.08,f.x);
          c = vec3(0.86,0.88,0.9) - 0.1*step(0.9,fract(u/5.4));
        } else if(style==2){ // glass curtain wall reflecting a sky
          win = step(0.05,f.x)*step(0.06,f.y);
          c = vec3(0.14,0.2,0.27);
        } else { // art deco stone
          win = step(0.22,f.x)*step(f.x,0.72)*step(0.2,f.y)*step(f.y,0.82);
          c = vec3(0.77,0.71,0.62) + 0.08*step(0.86,f.x) - 0.04*h21(id);
        }
        vec3 night = vec3(0.028,0.024,0.07) + 0.035*vSeed*vec3(0.5,0.4,1.0);
        vec3 wall = mix(night, c*face*(0.42+0.58*smoothstep(0.0,H,vP.y+H*0.35)), day);
        vec3 lamp = h21(id*1.7+vSeed)<0.68 ? vec3(1.0,0.76,0.36) : h21(id+4.0)<0.5 ? vec3(0.62,0.86,1.0) : vec3(1.0,0.96,0.88);
        vec3 glassDay = style==2 ? mix(vec3(0.12,0.24,0.42), vec3(0.6,0.8,0.92), smoothstep(0.2,0.75,fbm(vec3(u*0.07,vP.y*0.045,vSeed*9.0))))*face
                                 : mix(vec3(0.07,0.09,0.13), vec3(0.3,0.42,0.55), f.y*h21(id))*face;
        vec3 glassNight = mix(vec3(0.02,0.02,0.05), lamp*(0.7+0.5*h21(id+2.0)), lit);
        vec3 glass = mix(glassNight, glassDay + lamp*0.5*lit*step(0.86,h21(id+8.0)), day);
        vec3 o = mix(wall, glass, win);
        emit = win*lit*(1.0-day);
        if(roof) o = mix(vec3(0.03,0.025,0.06), c*0.55, day);
        // crown lights, the red and gold rims of a film-shot skyline
        float crown = (1.0-day)*step(H-1.6, vP.y)*step(0.55,vSeed);
        if(!roof) o += crown*(vSeed>0.8 ? vec3(1.0,0.24,0.14) : vec3(1.0,0.72,0.28));
        float fg = smoothstep(fogNear,fogFar,vDist);
        gl_FragColor = vec4(mix(o, fogColor + emit*lamp*0.35, fg), 1.0);
      }`,
  });
}

// ---------------------------------------------------------------- celestial bodies
export function moonMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { sun: { value: new THREE.Vector3(-0.5, 0.45, 0.75).normalize() } },
    vertexShader: `varying vec3 p; varying vec3 n; void main(){ p=normalize(position); n=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: NOISE + `
      uniform vec3 sun; varying vec3 p; varying vec3 n;
      float craters(vec3 q, float k){
        vec3 i=floor(q*k), f=fract(q*k); float h=0.0;
        for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){
          vec3 g=vec3(x,y,z), o=vec3(h31(i+g+1.1),h31(i+g+2.2),h31(i+g+3.3));
          float r=0.12+0.38*pow(h31(i+g+7.0),2.0); float d=length(g+o-f)/r;
          if(d<1.3) h += smoothstep(1.3,1.0,d)*smoothstep(0.7,1.0,d)*0.55 - smoothstep(1.0,0.2,d)*0.28;
        }
        return h;
      }
      void main(){
        float maria = smoothstep(0.42,0.66,fbm(p*1.7+11.0));
        float a = 0.80 - 0.42*maria + (fbm(p*9.0)-0.5)*0.28;
        a += craters(p,3.0)*0.55 + craters(p,8.0)*0.4 + craters(p,21.0)*0.22;
        vec3 ray=p-normalize(vec3(-0.15,-0.45,0.85));
        float ang=atan(ray.y,ray.x);
        a += 0.3*smoothstep(0.55,0.95,vn(vec3(ang*14.0,0.0,0.0)))*smoothstep(1.1,0.05,length(ray));
        float light = 0.34 + 0.76*smoothstep(-0.35,0.9,dot(n,sun));
        float stip = step(h21(floor(gl_FragCoord.xy/2.0)), clamp(a*light*1.15,0.0,1.0));
        float v = mix(a*light, stip, 0.32);
        vec3 c = mix(vec3(0.05,0.055,0.1), vec3(0.97,0.96,0.92), clamp(v,0.0,1.0));
        gl_FragColor=vec4(c,1.0);
      }`,
  });
}

export function planetMaterial(a, b, c, { bands = 0, scale = 2.2 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { a: { value: col(a) }, b: { value: col(b) }, c: { value: col(c) }, bands: { value: bands }, scale: { value: scale }, time: { value: 0 } },
    vertexShader: `varying vec3 p; varying vec3 n; varying vec3 e; void main(){ p=normalize(position); vec4 mv=modelViewMatrix*vec4(position,1.0); n=normalize(normalMatrix*normal); e=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: NOISE + `
      uniform vec3 a,b,c; uniform float bands, scale, time; varying vec3 p; varying vec3 n; varying vec3 e;
      void main(){
        vec3 q=p*scale + vec3(time*0.015,0.0,0.0);
        float warp=fbm(q*1.4);
        float m=fbm(q + warp*1.8);
        float t = bands>0.0 ? fract(p.y*bands + warp*1.3) : smoothstep(0.3,0.72,m);
        vec3 o=mix(a,b,t);
        o=mix(o,c,smoothstep(0.55,0.75,fbm(q*2.3+warp*2.0+5.0)));
        float l=0.14+0.95*smoothstep(-0.25,0.85,dot(n,normalize(vec3(-0.6,0.5,0.65))));
        float rim=pow(clamp(1.0-dot(n,normalize(e)),0.0,1.0),2.5);
        gl_FragColor=vec4(o*l + c*rim*0.55, 1.0);
      }`,
  });
}

// ---------------------------------------------------------------- painted textures
function canvas(w, h, draw) {
  const el = document.createElement("canvas");
  el.width = w; el.height = h;
  draw(el.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(el);
  t.anisotropy = 4;
  return t;
}

/** A collage cloud: photographic billows with a scissor-cut edge. */
export function cloudTexture(seed, tint = [244, 236, 214]) {
  const r = rng(seed);
  return canvas(512, 256, (g, w, h) => {
    const puffs = [];
    for (let i = 0; i < 90; i++) {
      const x = w * (0.14 + 0.72 * r()), bell = Math.sin(((x / w - 0.1) / 0.8) * Math.PI);
      puffs.push([x, h * (0.72 - r() * 0.42 * bell), 14 + 46 * r() * bell]);
    }
    for (const [x, y, rad] of puffs) {
      const gr = g.createRadialGradient(x - rad * 0.3, y - rad * 0.45, rad * 0.1, x, y, rad);
      gr.addColorStop(0, `rgba(${tint[0]},${tint[1]},${tint[2]},1)`);
      gr.addColorStop(0.7, `rgba(${tint[0] * 0.82},${tint[1] * 0.8},${tint[2] * 0.82},0.96)`);
      gr.addColorStop(1, `rgba(${tint[0] * 0.6},${tint[1] * 0.6},${tint[2] * 0.7},0)`);
      g.fillStyle = gr;
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
    const img = g.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (r() - 0.5) * 34;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
  });
}

/** The Lattice star: a four-point optical flare inside a warm ring. */
export function starTexture(ring = true) {
  return canvas(512, 512, (g, w) => {
    const m = w / 2;
    g.globalCompositeOperation = "lighter";
    const glow = g.createRadialGradient(m, m, 0, m, m, m * 0.55);
    glow.addColorStop(0, "rgba(255,245,223,0.95)");
    glow.addColorStop(0.12, "rgba(255,195,77,0.4)");
    glow.addColorStop(0.45, "rgba(101,54,201,0.14)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = glow; g.fillRect(0, 0, w, w);
    const ray = (angle, len, wid, color) => {
      g.save(); g.translate(m, m); g.rotate(angle);
      const gr = g.createLinearGradient(0, 0, len, 0);
      gr.addColorStop(0, color); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, -wid); g.lineTo(len, 0); g.lineTo(0, wid); g.closePath(); g.fill();
      g.restore();
    };
    for (let i = 0; i < 4; i++) {
      ray((i * Math.PI) / 2, m * 0.96, 13, "rgba(255,245,223,1)");
      ray((i * Math.PI) / 2 + 0.035, m * 0.8, 9, "rgba(255,73,41,0.9)");
      ray((i * Math.PI) / 2 + Math.PI / 4, m * 0.34, 7, "rgba(117,217,242,0.85)");
    }
    if (ring) {
      for (const [rad, color, lw] of [[0.3, "rgba(255,195,77,0.9)", 5], [0.312, "rgba(255,73,41,0.5)", 4], [0.288, "rgba(117,217,242,0.35)", 3]]) {
        g.strokeStyle = color; g.lineWidth = lw; g.beginPath(); g.arc(m, m, m * rad, 0, Math.PI * 2); g.stroke();
      }
    }
  });
}

export function glowTexture(inner = "rgba(255,245,223,1)", outer = "rgba(255,195,77,0)") {
  return canvas(128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, inner); gr.addColorStop(1, outer);
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
}

/** A still, anonymous figure seen from behind, as in a double exposure. */
export function silhouetteTexture() {
  return canvas(256, 640, (g) => {
    g.fillStyle = "#1a0d14";
    g.filter = "blur(2px)";
    g.beginPath(); g.ellipse(128, 70, 38, 50, 0, 0, Math.PI * 2); g.fill();
    g.beginPath();
    g.moveTo(112, 108); g.lineTo(144, 108); g.lineTo(150, 128);
    g.bezierCurveTo(196, 136, 214, 158, 216, 196); g.lineTo(230, 338); g.lineTo(232, 372); g.lineTo(208, 374);
    g.lineTo(184, 236); g.lineTo(182, 330); g.lineTo(176, 360); g.lineTo(166, 604); g.lineTo(138, 604);
    g.lineTo(130, 396); g.lineTo(122, 396); g.lineTo(112, 604); g.lineTo(84, 604); g.lineTo(80, 360);
    g.lineTo(72, 330); g.lineTo(70, 236); g.lineTo(48, 374); g.lineTo(24, 372); g.lineTo(26, 338);
    g.lineTo(40, 196); g.bezierCurveTo(42, 158, 60, 136, 106, 128); g.closePath(); g.fill();
  });
}

/** A printed photograph: white border, caption strip, optional image. */
export function printTexture({ image, title = "", caption = "", seed = 1, paper = "#efe8d8", ink = "#181420" }) {
  const r = rng(seed);
  return canvas(512, 640, (g, w, h) => {
    g.fillStyle = paper; g.fillRect(0, 0, w, h);
    const x = 28, y = 28, iw = w - 56, ih = h - 150;
    g.save(); g.beginPath(); g.rect(x, y, iw, ih); g.clip();
    if (image) {
      const s = Math.max(iw / image.width, ih / image.height);
      g.drawImage(image, x + (iw - image.width * s) / 2, y + (ih - image.height * s) / 2, image.width * s, image.height * s);
    } else {
      paintDream(g, x, y, iw, ih, r);
    }
    g.restore();
    g.fillStyle = ink;
    g.font = "italic 34px 'Bodoni Moda Variable', Georgia, serif";
    fit(g, title, x + 4, h - 74, iw - 8);
    g.font = "17px 'IBM Plex Mono', monospace";
    g.globalAlpha = 0.65;
    fit(g, caption, x + 4, h - 38, iw - 8);
    g.globalAlpha = 1;
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(80,60,40,${r() * 0.09})`; g.fillRect(r() * w, r() * h, 1.5, 1.5); }
  });
}
function fit(g, text, x, y, max) {
  let t = text || "";
  while (t.length > 1 && g.measureText(t).width > max) t = t.slice(0, -2) + "…";
  g.fillText(t, x, y);
}
/** Abstract night-sky plate used when a memory has words but no photograph. */
function paintDream(g, x, y, w, h, r) {
  const hues = [["#08080c", "#164bc4", "#ff4929"], ["#191342", "#6536c9", "#ffc34d"], ["#0b1030", "#164bc4", "#75d9f2"], ["#22103a", "#ff4929", "#ffc34d"]];
  const [a, b, c] = hues[Math.floor(r() * hues.length)];
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, a); gr.addColorStop(0.68, b); gr.addColorStop(1, c);
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  g.fillStyle = "rgba(255,245,223,0.95)";
  g.beginPath(); g.arc(x + w * (0.25 + r() * 0.5), y + h * (0.2 + r() * 0.3), 18 + r() * 46, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#0a0714";
  let px = x;
  while (px < x + w) { const bw = 14 + r() * 40, bh = 30 + r() * h * 0.28; g.fillRect(px, y + h - bh, bw, bh); px += bw + 2; }
  for (let i = 0; i < 420; i++) {
    g.fillStyle = [C.gold, C.vermilion, C.cyan, C.starlight][Math.floor(r() * 4)];
    g.fillRect(x + r() * w, y + h - r() * r() * h * 0.3, 2.5, 2.5);
  }
}

export function labelTexture(text, { size = 92, color = C.starlight, font = "'Anybody Variable', sans-serif" } = {}) {
  return canvas(1024, 192, (g, w, h) => {
    g.font = `700 ${size}px ${font}`;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = color;
    g.fillText(text, w / 2, h / 2, w - 40);
  });
}
