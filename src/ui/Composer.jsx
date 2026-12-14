import React, { useState } from "react";
import { Dialog, PROVENANCE, DISCIPLINES } from "./parts.jsx";

const KINDS = { note: "Journal page", photo: "Photograph", letter: "Letter", taste: "Taste", poll: "Poll", event: "Event" };

export default function Composer({ ctx, initial, onClose }) {
  const { state, store, act } = ctx;
  const me = state.me.id;
  const [kind, setKind] = useState(initial || "note");
  const [f, setF] = useState({ title: "", body: "", provenance: "undeclared", memory_date: "", place: "", chapter: "", discipline: "Cinema", opens_at: "", when: "", a: "", b: "" });
  // Private until the person chooses otherwise. A letter starts addressed to nobody.
  const [visibility, setVisibility] = useState(initial === "letter" ? "people" : "private");
  const [circle, setCircle] = useState(state.circles[0]?.id || "");
  const [viewers, setViewers] = useState([]);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const people = [...new Map(state.circles.flatMap((c) => c.members).filter((m) => m.id !== me).map((m) => [m.id, m])).values()];
  const audience = visibility === "private" ? "Only you will ever see this."
    : visibility === "circle" ? `Everyone in ${state.circles.find((c) => c.id === circle)?.name || "…"}, including people who join later.`
    : viewers.length ? `Only ${people.filter((p) => viewers.includes(p.id)).map((p) => p.name).join(", ")} and you.`
    : "Choose at least one person.";
  const ready = (f.title.trim() || f.body.trim() || file)
    && (visibility !== "people" || viewers.length) && (visibility !== "circle" || circle)
    && (kind !== "photo" || file) && (kind !== "poll" || (f.title.trim() && f.a.trim() && f.b.trim()));

  async function submit(e) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    const ok = await act(async () => {
      const media_id = file ? await store.upload(file) : null;
      await store.post({
        kind, title: f.title.trim(), body: f.body.trim(), media_id, visibility,
        circle_id: visibility === "circle" ? circle : null, viewers: visibility === "people" ? viewers : [],
        provenance: f.provenance, memory_date: f.memory_date || null, place: f.place.trim(), chapter: f.chapter.trim(),
        discipline: kind === "taste" ? f.discipline : "",
        opens_at: f.opens_at ? new Date(f.opens_at).toISOString() : null,
        meta: kind === "poll" ? { options: [f.a.trim(), f.b.trim()] } : kind === "event" ? { when: f.when.trim() } : {},
      });
    });
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Dialog title="Make something" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="tabs" role="group" aria-label="Kind">
          {Object.entries(KINDS).map(([k, l]) => (
            <button type="button" key={k} className={kind === k ? "on" : ""} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>
          ))}
        </div>

        {(kind === "photo" || kind === "taste" || kind === "note" || kind === "letter") && (
          <label>Photograph{kind !== "photo" && " (optional)"}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files[0] || null)} />
            <small>Resized on your device. Location and camera metadata are removed.</small>
          </label>
        )}
        {kind === "taste" && (
          <label>Discipline
            <select value={f.discipline} onChange={set("discipline")}>{DISCIPLINES.map((d) => <option key={d}>{d}</option>)}</select>
          </label>
        )}
        <label>{kind === "poll" ? "Question" : "Title"}
          <input value={f.title} onChange={set("title")} maxLength={160} />
        </label>
        {kind === "poll" ? (
          <div className="two">
            <label>First choice<input value={f.a} onChange={set("a")} maxLength={80} /></label>
            <label>Second choice<input value={f.b} onChange={set("b")} maxLength={80} /></label>
          </div>
        ) : (
          <label>{kind === "taste" ? "Why it matters to you" : kind === "letter" ? "Dear…" : "Words"}
            <textarea value={f.body} onChange={set("body")} rows={kind === "letter" ? 8 : 4} maxLength={20000} className={kind === "letter" ? "letter-hand" : ""} />
          </label>
        )}
        {kind === "event" && <label>When<input value={f.when} onChange={set("when")} placeholder="Saturday, 7 pm" maxLength={80} /></label>}

        <details>
          <summary>Memory details and origin</summary>
          <div className="two">
            <label>Date it happened<input type="date" value={f.memory_date} onChange={set("memory_date")} /></label>
            <label>Place (you decide how precise)<input value={f.place} onChange={set("place")} maxLength={120} /></label>
            <label>Chapter of your life<input value={f.chapter} onChange={set("chapter")} maxLength={120} placeholder="University" /></label>
            <label>How it was made
              <select value={f.provenance} onChange={set("provenance")}>{Object.entries(PROVENANCE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            </label>
          </div>
          <label>Keep sealed until (time capsule or scheduled letter)
            <input type="datetime-local" value={f.opens_at} onChange={set("opens_at")} />
          </label>
        </details>

        <fieldset>
          <legend>Who can see this</legend>
          <div className="tabs">
            {[["private", "Only me"], ["circle", "A circle"], ["people", "Chosen people"]].map(([k, l]) => (
              <button type="button" key={k} className={visibility === k ? "on" : ""} aria-pressed={visibility === k} onClick={() => setVisibility(k)}>{l}</button>
            ))}
          </div>
          {visibility === "circle" && (
            state.circles.length
              ? <select value={circle} onChange={(e) => setCircle(e.target.value)} aria-label="Circle">{state.circles.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              : <p className="note">You have no circles yet. Create one under Constellations.</p>
          )}
          {visibility === "people" && (
            <div className="checks">
              {people.map((p) => (
                <label key={p.id}><input type="checkbox" checked={viewers.includes(p.id)}
                  onChange={(e) => setViewers(e.target.checked ? [...viewers, p.id] : viewers.filter((v) => v !== p.id))} /> {p.name}</label>
              ))}
              {!people.length && <p className="note">Nobody to choose yet. Invite someone under Constellations.</p>}
            </div>
          )}
          <p className="audience-line" aria-live="polite">{audience}</p>
        </fieldset>

        <button className="primary" disabled={!ready || busy}>{busy ? "Keeping…" : visibility === "private" ? "Keep it private" : "Share it"}</button>
      </form>
    </Dialog>
  );
}
