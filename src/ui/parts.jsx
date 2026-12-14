import React, { useEffect, useRef, useState } from "react";

export const PROVENANCE = {
  human: "Human-made", ai_assisted: "AI-assisted", ai_generated: "AI-generated", mixed: "Mixed media", undeclared: "Undeclared",
};
export const DISCIPLINES = ["Cinema", "Literature", "Fashion", "Jewellery", "Photography", "Architecture", "Interiors", "Music", "Philosophy", "Art", "Technology", "Travel", "Food", "Nature", "Design", "Aesthetics", "Other"];

export const when = (iso) => new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
export const day = (ymd) => (ymd ? new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(ymd)) : "");

/** Always say, in words, who can see something. */
export function audienceOf(p, circles) {
  if (p.visibility === "circle") return circles.find((c) => c.id === p.circle_id)?.name || "A circle";
  if (p.visibility === "people") return "Chosen people";
  return "Only you";
}

export function Dialog({ title, onClose, children, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} className={"dialog" + (wide ? " wide" : "")} aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="dialog-in">
        <header className="dialog-head">
          <h2>{title}</h2>
          <button className="link" onClick={onClose}>Close</button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** A photograph that tilts in perspective. An artistic effect, not a 3D reconstruction. */
export function SpatialPhoto({ src, alt }) {
  const [t, setT] = useState({ x: 0, y: 0 });
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setT({ x: (e.clientX - r.left) / r.width - 0.5, y: (e.clientY - r.top) / r.height - 0.5 });
  };
  return (
    <figure className="spatial">
      <div className="spatial-stage" tabIndex={0} aria-label={alt} onPointerMove={move} onPointerLeave={() => setT({ x: 0, y: 0 })}
        onKeyDown={(e) => {
          const d = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key];
          if (d) { e.preventDefault(); setT((c) => ({ x: Math.max(-0.5, Math.min(0.5, c.x + d[0])), y: Math.max(-0.5, Math.min(0.5, c.y + d[1])) })); }
        }}>
        <img className="spatial-back" src={src} alt="" style={{ transform: `translate(${t.x * -26}px,${t.y * -26}px) scale(1.18)` }} />
        <img className="spatial-front" src={src} alt={alt} style={{ transform: `rotateY(${t.x * 14}deg) rotateX(${t.y * -12}deg) translate(${t.x * 14}px,${t.y * 14}px)` }} />
      </div>
      <figcaption>Perspective effect on your original photograph. It is not a 3D reconstruction, and the file is unchanged.</figcaption>
    </figure>
  );
}

export function Breathe() {
  const [inhale, setInhale] = useState(true);
  useEffect(() => { const i = setInterval(() => setInhale((v) => !v), 4500); return () => clearInterval(i); }, []);
  return (
    <div className="breathe" aria-live="off">
      <span className={"breathe-moon" + (inhale ? " in" : "")} />
      <span>{inhale ? "Breathe in" : "Breathe out"}</span>
    </div>
  );
}

/** The one way to ask for more: hold on long enough to mean it. */
export function HoldToRefresh({ onDone }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef(0);
  const start = () => {
    if (timer.current) return;
    setHolding(true);
    navigator.vibrate?.(20);
    timer.current = setTimeout(() => { timer.current = 0; setHolding(false); navigator.vibrate?.([30, 60, 30]); onDone(); }, 3000);
  };
  const stop = () => { clearTimeout(timer.current); timer.current = 0; setHolding(false); };
  useEffect(() => stop, []);
  const key = (e) => e.key === " " || e.key === "Enter";
  return (
    <button className={"chip hold" + (holding ? " on" : "")} onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={(e) => key(e) && (e.preventDefault(), start())} onKeyUp={(e) => key(e) && stop()} onBlur={stop}>
      {holding ? "Keep holding…" : "Hold to check again"}
    </button>
  );
}

export function Doodle() {
  const ref = useRef(null), last = useRef(null);
  const at = (e) => {
    const r = ref.current.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * ref.current.width, ((e.clientY - r.top) / r.height) * ref.current.height];
  };
  return (
    <div>
      <canvas ref={ref} className="doodle" width={520} height={220} aria-label="Drawing space. Nothing here is saved."
        onPointerDown={(e) => { last.current = at(e); e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          if (!last.current) return;
          const g = ref.current.getContext("2d"), p = at(e);
          g.strokeStyle = "#ffc34d"; g.lineWidth = 2.5; g.lineCap = "round"; g.shadowColor = "#ff4929"; g.shadowBlur = 9;
          g.beginPath(); g.moveTo(...last.current); g.lineTo(...p); g.stroke(); last.current = p;
        }}
        onPointerUp={() => (last.current = null)} />
      <button className="link" onClick={() => ref.current.getContext("2d").clearRect(0, 0, 520, 220)}>Clear</button>
    </div>
  );
}
