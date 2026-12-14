// The first visit: darkness, a star, a city, gravity turning over, a road.
import React, { useEffect, useRef, useState } from "react";
import { Vector3 } from "three";

const v = (x, y, z) => new Vector3(x, y, z);
const smooth = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => ({ pos: a.pos.clone().lerp(b.pos, t), look: a.look.clone().lerp(b.look, t), fov: a.fov + (b.fov - a.fov) * t });

const SHOTS = [
  { until: 3.2, place: "unknown", from: { pos: v(0, 96, 110), look: v(0, 130, -330), fov: 38 }, to: { pos: v(0, 92, 90), look: v(0, 126, -330), fov: 44 }, line: "Somewhere" },
  { until: 6.6, place: "unknown", from: { pos: v(0, 92, 90), look: v(0, 126, -330), fov: 44 }, to: { pos: v(0, 72, 34), look: v(0, 48, -70), fov: 58 }, line: "between reality" },
  { until: 9.8, place: "inverted", from: { pos: v(0, -6, 62), look: v(0, 4, -80), fov: 66 }, to: { pos: v(0, 8, 34), look: v(0, 17, -80), fov: 58 }, roll: [Math.PI, 0], line: "and imagination" },
  { until: 13.4, place: "crossroads", from: { pos: v(0, 3.4, 92), look: v(0, 12, -90), fov: 52 }, to: { pos: v(0, 5.2, 27), look: v(0, 28, -90), fov: 61 }, line: "there is a little world of your own." },
];

export default function Arrival({ universe, reduced, onDone }) {
  const [line, setLine] = useState("");
  const [landed, setLanded] = useState(false);
  const raf = useRef(0);

  const land = () => {
    cancelAnimationFrame(raf.current);
    universe.current?.go("crossroads", undefined, { instant: true });
    universe.current?.settle();
    setLanded(true);
  };

  useEffect(() => {
    const u = universe.current;
    if (!u || reduced) { land(); return; }
    let start;
    const tick = (now) => {
      start ??= now;
      const t = (now - start) / 1000;
      const i = SHOTS.findIndex((s) => t < s.until);
      if (i < 0) { land(); return; }
      const s = SHOTS[i], from = i ? SHOTS[i - 1].until : 0;
      const k = smooth((t - from) / (s.until - from));
      const pose = mix(s.from, s.to, k);
      if (window.innerWidth / window.innerHeight < 0.85) pose.fov += 20;
      // cut between worlds through a burst of speed
      const cutIn = i > 1 ? Math.max(0, 1 - (t - from) / 0.7) : 0;
      const cutOut = i > 0 && i < SHOTS.length - 1 ? Math.max(0, 1 - (s.until - t) / 0.7) : 0;
      u.direct(s.place, pose, s.roll ? s.roll[0] + (s.roll[1] - s.roll[0]) * smooth(Math.min(1, k * 1.25)) : 0, Math.max(cutIn, cutOut) ** 2);
      u.setExpose(Math.min(1, t / 2.2));
      setLine(s.line);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, []);

  return (
    <div className="arrival" onKeyDown={(e) => e.key === "Escape" && land()}>
      {!landed ? (
        <>
          <p className="arrival-line" key={line} aria-live="polite">{line}</p>
          <button className="link skip" onClick={land} autoFocus>Skip the arrival</button>
        </>
      ) : (
        <div className="arrival-end">
          <h1 className="wordmark">LATTICE</h1>
          <p>Somewhere between reality and imagination, there is a little world of your own.</p>
          <button className="primary" onClick={onDone} autoFocus>Step inside</button>
        </div>
      )}
    </div>
  );
}
