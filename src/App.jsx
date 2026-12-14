import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createUniverse } from "./universe/engine.js";
import { plate } from "./universe/places.js";
import { server, serverAvailable } from "./data/api.js";
import { createDemo } from "./data/demo.js";
import { normalizeWorld, starterWorld } from "./data/world.js";
import Arrival from "./ui/Arrival.jsx";
import Gate from "./ui/Gate.jsx";
import Composer from "./ui/Composer.jsx";
import Settings from "./ui/Settings.jsx";
import { Dialog, SpatialPhoto } from "./ui/parts.jsx";
import { Crossroads, MyWorld, Constellations, Museum, Gallery, Letters, Unknown } from "./ui/panels.jsx";
import { createAmbience } from "./ui/sound.js";

// name in the nav, 3D environment, panel, what "make" means there
const PLACES = {
  home: ["Crossroads", "crossroads", Crossroads, "note"],
  world: ["My World", "personalWorld", MyWorld, "photo"],
  circles: ["Constellations", "constellations", Constellations, "note"],
  museum: ["Museum", "museum", Museum, "photo"],
  gallery: ["Gallery", "gallery", Gallery, "taste"],
  letters: ["Letters", "inverted", Letters, "letter"],
  unknown: ["Unknown", "unknown", Unknown, "note"],
};

const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k)) }; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const prefersStill = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

export default function App() {
  const canvas = useRef(null);
  const universe = useRef(null);
  const [flat, setFlat] = useState(false);
  const [prefs, setPrefs] = useState(() => load("lattice.prefs", { film: 0.75, still: prefersStill(), sound: false, seen: false }));
  const [stage, setStage] = useState("loading");
  const [hasServer, setHasServer] = useState(false);
  const [store, setStore] = useState(null);
  const [state, setState] = useState(null);
  const [here, setHere] = useState(() => (PLACES[location.hash.slice(1)] ? location.hash.slice(1) : "home"));
  const [view, setView] = useState(false);
  const [composing, setComposing] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [settings, setSettings] = useState(false);
  const [toast, setToast] = useState("");
  const [selected, setSelected] = useState(null);
  const [filters, setFilters] = useState({});
  const [hall, setHall] = useState("");
  const [world, setWorldState] = useState(starterWorld);
  const [textures, setTextures] = useState(0);
  const texCache = useRef(new Map());
  const shown = useRef(null);
  const saveTimer = useRef(0);
  const handlers = useRef({});

  // ---- the universe -------------------------------------------------------
  useEffect(() => {
    try {
      universe.current = createUniverse(canvas.current, {
        reducedMotion: prefs.still,
        onPick: (...a) => handlers.current.pick?.(...a),
        onDrag: (...a) => handlers.current.drag?.(...a),
      });
      universe.current.setFilm(prefs.film);
      universe.current.go("crossroads", {}, { instant: true });
      shown.current = null; // a new engine has nothing mounted yet
    } catch (e) {
      console.warn("3D is unavailable:", e.message);
      setFlat(true);
    }
    return () => { universe.current?.dispose(); universe.current = null; };
  }, [prefs.still]);
  useEffect(() => { universe.current?.setFilm(prefs.film); save("lattice.prefs", prefs); }, [prefs]);
  useEffect(() => { if (prefs.sound) return createAmbience(); }, [prefs.sound]);

  useEffect(() => {
    const frame = () => {
      const narrow = window.innerWidth <= 720;
      const covered = (stage === "in" && !view) || stage === "gate";
      universe.current?.setInset(covered && !narrow ? Math.min(270, window.innerWidth * 0.2) : 0, covered && narrow && stage === "in" ? window.innerHeight * 0.27 : 0);
    };
    frame();
    window.addEventListener("resize", frame);
    return () => window.removeEventListener("resize", frame);
  }, [stage, view, prefs.still]);

  // ---- data ---------------------------------------------------------------
  const refresh = useCallback(async (s) => {
    const next = await s.state();
    setState(next);
    setWorldState(normalizeWorld(next.me.world));
    return next;
  }, []);

  useEffect(() => {
    (async () => {
      const up = await serverAvailable();
      setHasServer(up);
      if (up) {
        try { await refresh(server); setStore(server); setStage("in"); return; }
        catch (e) { if (e.status !== 401) setToast(e.message); }
      }
      setStage(prefs.seen ? "gate" : "arrival");
    })();
  }, []);

  const say = (m) => { setToast(m); setTimeout(() => setToast((t) => (t === m ? "" : t)), 5000); };
  /** Run a change, reload what we may see, and report failures in words. */
  const act = useCallback(async (fn, done) => {
    try { await fn(); await refresh(store); if (done) say(done); return true; }
    catch (e) { say(e.message); return false; }
  }, [store, refresh]);

  const setWorld = (w) => {
    const next = normalizeWorld(w);
    setWorldState(next);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => store.saveProfile({ world: next }).catch((e) => say(e.message)), 700);
  };

  // ---- textures for the 3D places ----------------------------------------
  const textureFor = useCallback((p) => {
    const key = p.id + (p.media_id || "") + p.title;
    let entry = texCache.current.get(key);
    if (!entry) {
      const make = (image) => {
        const t = plate({ image, title: p.title || "Untitled", caption: [p.memory_date, p.place].filter(Boolean).join("  "), seed: [...p.id].reduce((a, c) => a + c.charCodeAt(0), 7) });
        t.userData.shared = true; // cached here, so places must not dispose it
        return t;
      };
      entry = make(null);
      texCache.current.set(key, entry);
      if (p.media_id && store) {
        const img = new Image();
        img.onload = () => { texCache.current.set(key, make(img)); setTextures((n) => n + 1); };
        img.src = store.mediaUrl(p.media_id);
      }
    }
    return entry;
  }, [store]);

  const posts = state?.posts || [];
  const memories = useMemo(() => posts.filter((p) => p.memory_date
    && (!filters.year || p.memory_date.startsWith(filters.year))
    && (!filters.chapter || p.chapter === filters.chapter)
    && (!filters.place || p.place === filters.place))
    .sort((a, b) => a.memory_date.localeCompare(b.memory_date)), [state, filters]);
  const allWorks = useMemo(() => posts.filter((p) => p.author_id === state?.me.id && (p.kind === "taste" || p.kind === "photo")), [state]);
  const works = hall ? allWorks.filter((p) => (p.discipline || p.chapter) === hall) : allWorks;
  const latestPhoto = posts.find((p) => p.author_id === state?.me.id && p.media_id) || posts.find((p) => p.author_id === state?.me.id);

  const sceneData = useMemo(() => {
    if (!state) return {};
    const place = PLACES[here][1];
    return {
      circles: state.circles, meId: state.me.id, world,
      memories: place === "museum" ? memories.map((p) => ({ id: p.id, year: p.memory_date.slice(0, 4), texture: textureFor(p) })) : [],
      works: place === "gallery" ? works.map((p) => ({ id: p.id, texture: textureFor(p) })) : [],
      frameTexture: place === "personalWorld" && latestPhoto ? textureFor(latestPhoto) : null,
    };
  }, [state, here, world, memories, hall, textures]);

  // Travel when the destination changes; rebuild in place when only data does.
  useEffect(() => {
    const u = universe.current;
    if (!u || stage !== "in") return;
    const scene = PLACES[here][1];
    if (shown.current !== scene) { u.go(scene, sceneData); shown.current = scene; }
    else u.refresh(sceneData);
  }, [sceneData, stage, prefs.still]);
  useEffect(() => { if (stage !== "in") shown.current = null; }, [stage]);

  const goTo = (k) => { setHere(k); setSelected(null); setView(false); history.replaceState(null, "", "#" + k); };
  handlers.current = {
    pick: (place, id) => {
      if (place === "museum" || place === "gallery") { const p = posts.find((x) => x.id === id); if (p) setPhoto(p); }
      else setSelected(id);
    },
    drag: (id, x, z) => setWorld({ ...world, objects: world.objects.map((o) => (o.id === id ? { ...o, x, z } : o)) }),
  };

  async function exportArchive() {
    try {
      const data = await store.exportData();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      a.download = "lattice-export.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) { say(e.message); }
  }

  async function enter(s) {
    await refresh(s);
    setStore(s); setStage("in"); setPrefs((p) => ({ ...p, seen: true }));
  }
  const previewSky = (theme) => universe.current?.go("personalWorld", { world: starterWorld(theme) }, {});
  const onDemo = (opts) => enter(createDemo(opts)).catch((e) => say(e.message));
  async function onAccount(mode, f, theme) {
    if (mode === "login") await server.login({ email: f.email, password: f.password });
    else {
      await server.register({ name: f.name, email: f.email, password: f.password, invite: f.invite });
      await server.saveProfile({ world: starterWorld(theme) });
      if (f.circle.trim()) await server.createCircle(f.circle.trim());
    }
    await enter(server);
  }
  async function leave(everywhere) {
    if (everywhere !== null) await store.logout(everywhere).catch((e) => say(e.message));
    texCache.current.clear();
    setSettings(false); setState(null); setStore(null); setStage("gate");
    universe.current?.go("crossroads", {}, { instant: true });
  }

  const ctx = {
    state, store, act, world, setWorld, selected, setSelected, memories, filters, setFilters, works, allWorks, hall, setHall,
    exportArchive, openPhoto: setPhoto, compose: (k) => setComposing(k), travel: (k) => universe.current?.travel(k),
  };
  const [label, , Panel, makes] = PLACES[here];

  return (
    <div className={"lattice" + (flat ? " flat" : "") + (prefs.still ? " still" : "")}>
      <canvas ref={canvas} key={String(prefs.still)} className="sky" aria-hidden="true" />

      {stage === "arrival" && <Arrival universe={universe} reduced={prefs.still || flat} onDone={() => { setPrefs({ ...prefs, seen: true }); setStage("gate"); }} />}
      {stage === "gate" && <Gate hasServer={hasServer} preview={previewSky} onDemo={onDemo} onAccount={onAccount} />}

      {stage === "in" && state && (
        <>
          <a className="skip-link" href="#content">Skip to content</a>
          <header className="top">
            <span className="wordmark small">LATTICE</span>
            {store.demo && <span className="demo-flag">Demo: nothing is saved</span>}
            <div className="row">
              <button className="link" onClick={() => setView(!view)} aria-pressed={view}>{view ? "Show the words" : "Just the view"}</button>
              <button className="link" onClick={() => setSettings(true)}>Privacy &amp; settings</button>
            </div>
          </header>
          <main id="content" className="panel" hidden={view} key={here} tabIndex={-1}>
            <Panel ctx={ctx} />
          </main>
          <nav className="horizon" aria-label="Places">
            {Object.entries(PLACES).map(([k, [name]]) => (
              <button key={k} className={here === k ? "on" : ""} aria-current={here === k ? "page" : undefined} onClick={() => goTo(k)}>{name}</button>
            ))}
            <button className="make" onClick={() => setComposing(makes)} aria-label={"Make something in " + label}>Make</button>
          </nav>
          {composing && <Composer ctx={ctx} initial={composing} onClose={() => setComposing(null)} />}
          {settings && <Settings ctx={ctx} prefs={prefs} setPrefs={setPrefs} onClose={() => setSettings(false)} onLeave={leave}
            replay={() => { setSettings(false); setStage("arrival"); setStore(null); setState(null); }} />}
          {photo && (
            <Dialog title={photo.title || "Untitled"} onClose={() => setPhoto(null)} wide>
              {photo.media_id ? <SpatialPhoto src={store.mediaUrl(photo.media_id)} alt={photo.title || "Photograph"} /> : null}
              <p className="body">{photo.body}</p>
              <p className="note">{[photo.author_name, photo.memory_date, photo.place].filter(Boolean).join(" / ")}</p>
            </Dialog>
          )}
        </>
      )}
      <div className="toast" role="status">{toast}</div>
    </div>
  );
}
