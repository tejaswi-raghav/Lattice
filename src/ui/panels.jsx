// The readable, keyboard-friendly side of every place. Nothing here requires 3D.
import React, { useState } from "react";
import Entry from "./Entry.jsx";
import { Breathe, Doodle, HoldToRefresh, PROVENANCE, when } from "./parts.jsx";
import { OBJECTS } from "../universe/pieces.js";
import { WORLDS } from "../universe/places.js";
import { SWATCHES } from "../data/world.js";

function Head({ title, children }) {
  return (<header className="place-head"><h1>{title}</h1><p>{children}</p></header>);
}
const Empty = ({ children, action, onClick }) => (
  <div className="empty"><p>{children}</p>{action && <button className="chip" onClick={onClick}>{action}</button>}</div>
);

// ---------------------------------------------------------------- crossroads
export function Crossroads({ ctx }) {
  const { state, compose, act } = ctx;
  const [tab, setTab] = useState("road");
  const [order, setOrder] = useState("new");
  const [filter, setFilter] = useState("all");
  const [rest, setRest] = useState(null);
  const shared = state.posts.filter((p) => p.visibility !== "private" && !["taste"].includes(p.kind));
  const source = tab === "ledger" ? state.posts.filter((p) => p.kind === "event")
    : tab === "mine" ? state.posts.filter((p) => p.author_id === state.me.id) : shared;
  let list = source
    .filter((p) => filter === "all" || (filter === "human" ? p.provenance === "human" : p.provenance !== "ai_generated"));
  if (order === "old") list = [...list].reverse();
  const finite = tab === "mine" ? list : list.slice(0, 24); // your own pages are never cut off

  return (
    <>
      <Head title="The Crossroads">What your people chose to share with you, in order of time. It ends.</Head>
      <div className="tabs">
        <button className={tab === "road" ? "on" : ""} aria-pressed={tab === "road"} onClick={() => setTab("road")}>The road</button>
        <button className={tab === "ledger" ? "on" : ""} aria-pressed={tab === "ledger"} onClick={() => setTab("ledger")}>Event ledger</button>
        <button className={tab === "mine" ? "on" : ""} aria-pressed={tab === "mine"} onClick={() => setTab("mine")}>My pages</button>
      </div>
      <div className="row filters">
        <label>Order <select value={order} onChange={(e) => setOrder(e.target.value)}><option value="new">Newest first</option><option value="old">Oldest first</option></select></label>
        <label>Show <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">Everything</option><option value="human">Only declared human-made</option><option value="noai">Hide AI-generated</option>
        </select></label>
      </div>
      {finite.map((p) => <Entry key={p.id} p={p} ctx={ctx} />)}
      {!finite.length && (
        <Empty action="Make the first thing" onClick={() => compose("note")}>
          {tab === "ledger" ? "No plans yet." : tab === "mine" ? "You have not kept anything yet." : "The road is quiet. Nothing has been shared with you."}
        </Empty>
      )}
      <section className="road-end">
        <h2>That is the end of the road.</h2>
        <p>Nothing more is waiting. You can close the tab without missing anything.</p>
        <div className="row">
          <button className={"chip" + (rest === "breathe" ? " on" : "")} onClick={() => setRest(rest === "breathe" ? null : "breathe")}>Breathe a while</button>
          <button className={"chip" + (rest === "doodle" ? " on" : "")} onClick={() => setRest(rest === "doodle" ? null : "doodle")}>Draw nothing in particular</button>
        </div>
        <HoldToRefresh onDone={() => act(async () => {}, "Checked. This is everything.")} />
        {rest === "breathe" && <Breathe />}
        {rest === "doodle" && <Doodle />}
      </section>
    </>
  );
}

// ---------------------------------------------------------------- my world
export function MyWorld({ ctx }) {
  const { world, setWorld, selected, setSelected } = ctx;
  const sel = world.objects.find((o) => o.id === selected);
  const patch = (id, p) => setWorld({ ...world, objects: world.objects.map((o) => (o.id === id ? { ...o, ...p } : o)) });
  const add = (type) => {
    const id = Math.random().toString(36).slice(2, 9);
    setWorld({ ...world, objects: [...world.objects, { id, type, color: "#ff4929", x: 3 - Math.random() * 6, z: 4 - Math.random() * 4, r: 0, s: 1 }] });
    setSelected(id);
  };
  const clamp = (n) => Math.max(-12.5, Math.min(12.5, n));
  return (
    <>
      <Head title="My World">A room that left its house. Drag things across the floor, or use the controls below.</Head>
      <h2>Sky and ground</h2>
      <div className="swatch-worlds">
        {Object.entries(WORLDS).map(([k, w]) => (
          <button key={k} className={world.theme === k ? "on" : ""} aria-pressed={world.theme === k} onClick={() => setWorld({ ...world, theme: k })}
            style={{ "--a": w.sky.mid, "--b": w.floor, "--c": w.wall }}><i />{w.label}</button>
        ))}
      </div>
      <label className="switch"><input type="checkbox" checked={world.gravity === "inverted"} onChange={(e) => setWorld({ ...world, gravity: e.target.checked ? "inverted" : "down" })} /> Let a second room hang upside down</label>
      <h2>Add to the room</h2>
      <div className="row wrap">{Object.entries(OBJECTS).map(([k, l]) => <button key={k} className="chip" onClick={() => add(k)} disabled={world.objects.length >= 40}>{l}</button>)}</div>
      <h2>In the room</h2>
      <ul className="objects">
        {world.objects.map((o) => (
          <li key={o.id}><button className={o.id === selected ? "on" : ""} aria-pressed={o.id === selected} onClick={() => setSelected(o.id === selected ? null : o.id)}>
            <i style={{ background: o.color }} />{OBJECTS[o.type]}
          </button></li>
        ))}
      </ul>
      {sel && (
        <fieldset className="editor">
          <legend>{OBJECTS[sel.type]}</legend>
          <div className="row">
            <span>Move</span>
            <button className="chip" onClick={() => patch(sel.id, { x: clamp(sel.x - 1) })}>Left</button>
            <button className="chip" onClick={() => patch(sel.id, { x: clamp(sel.x + 1) })}>Right</button>
            <button className="chip" onClick={() => patch(sel.id, { z: clamp(sel.z - 1) })}>Back</button>
            <button className="chip" onClick={() => patch(sel.id, { z: clamp(sel.z + 1) })}>Forward</button>
          </div>
          <label>Turn<input type="range" min={-3.14} max={3.14} step={0.05} value={sel.r} onChange={(e) => patch(sel.id, { r: +e.target.value })} /></label>
          <label>Size<input type="range" min={0.4} max={2.2} step={0.05} value={sel.s} onChange={(e) => patch(sel.id, { s: +e.target.value })} /></label>
          <div className="row swatches">
            {SWATCHES.map((c) => <button key={c} style={{ background: c }} className={sel.color === c ? "on" : ""} aria-label={"Colour " + c} aria-pressed={sel.color === c} onClick={() => patch(sel.id, { color: c })} />)}
          </div>
          <button className="link" onClick={() => { setWorld({ ...world, objects: world.objects.filter((o) => o.id !== sel.id) }); setSelected(null); }}>Remove from room</button>
        </fieldset>
      )}
      <p className="note">The photograph frame shows your most recent photograph. Your world is visible only to you in this release.</p>
    </>
  );
}

// ---------------------------------------------------------------- constellations
export function Constellations({ ctx }) {
  const { state, store, act, selected, setSelected } = ctx;
  const me = state.me.id;
  const [name, setName] = useState("");
  const [token, setToken] = useState("");
  const [made, setMade] = useState(null);
  return (
    <>
      <Head title="Constellations">Each world is a circle you belong to. A line is a real membership, never an inferred one.</Head>
      {state.circles.map((c) => {
        const owner = c.members.find((m) => m.id === me)?.role === "owner";
        const pending = state.invites.filter((i) => i.circle_id === c.id);
        return (
          <section key={c.id} className={"circle" + (selected === c.id ? " on" : "")}>
            <h2><button className="link" onClick={() => setSelected(c.id)}>{c.name}</button></h2>
            <ul className="people">
              {c.members.map((m) => (
                <li key={m.id}>
                  <span>{m.id === me ? "You" : m.name}{m.role === "owner" && <small> keeps this circle</small>}</span>
                  {owner && m.id !== me && <button className="link" onClick={() => confirm(`Remove ${m.name}? They lose access to this circle's shares.`) && act(() => store.removeMember(c.id, m.id))}>Remove</button>}
                </li>
              ))}
            </ul>
            <div className="row">
              {owner && <button className="chip" onClick={() => act(async () => { const r = await store.invite(c.id); setMade({ circle: c.id, token: r.token }); })}>Make an invite</button>}
              <button className="link" onClick={() => confirm(`Leave ${c.name}? What you shared there becomes private again.`) && act(() => store.removeMember(c.id, me))}>Leave</button>
            </div>
            {made?.circle === c.id && (
              <div className="invite">
                <p>One person, one use, 72 hours. It is shown only now, so send it yourself.</p>
                <code>{made.token}</code>
                <button className="chip" onClick={() => navigator.clipboard?.writeText(made.token)}>Copy</button>
              </div>
            )}
            {pending.map((i) => (
              <p key={i.id} className="note">Open invite, expires {when(i.expires_at)} <button className="link" onClick={() => act(() => store.revokeInvite(i.id))}>Revoke</button></p>
            ))}
          </section>
        );
      })}
      <form className="inline" onSubmit={(e) => { e.preventDefault(); if (name.trim()) act(() => store.createCircle(name.trim())).then((ok) => ok && setName("")); }}>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={64} placeholder="Name a new circle" aria-label="New circle name" />
        <button className="chip">Create</button>
      </form>
      <form className="inline" onSubmit={(e) => { e.preventDefault(); if (token.trim()) act(() => store.redeem(token.trim()), "You're in.").then((ok) => ok && setToken("")); }}>
        <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Paste an invite you received" aria-label="Invite" />
        <button className="chip">Join</button>
      </form>
    </>
  );
}

// ---------------------------------------------------------------- museum
export function Museum({ ctx }) {
  const { state, compose, memories, travel, filters, setFilters, exportArchive } = ctx;
  const mine = state.posts.filter((p) => p.memory_date);
  const options = (k) => [...new Set(mine.map((p) => (k === "year" ? p.memory_date.slice(0, 4) : p[k])).filter(Boolean))].sort();
  const [k, setK] = useState(0);
  return (
    <>
      <Head title="Museum of Time">Dated memories, hung along one river, oldest first. Dates are yours; nothing is guessed.</Head>
      <div className="row filters wrap">
        {["year", "chapter", "place"].map((key) => (
          <label key={key}>{key[0].toUpperCase() + key.slice(1)} <select value={filters[key] || ""} onChange={(e) => { setFilters({ ...filters, [key]: e.target.value }); setK(0); }}>
            <option value="">All</option>{options(key).map((o) => <option key={o}>{o}</option>)}
          </select></label>
        ))}
      </div>
      {memories.length > 1 && <label>Walk through time<input type="range" min={0} max={1} step={0.01} value={k} onChange={(e) => { setK(+e.target.value); travel(+e.target.value); }} /></label>}
      <ol className="timeline">
        {memories.map((p) => (<li key={p.id}><span className="when">{p.memory_date}</span><Entry p={p} ctx={ctx} /></li>))}
      </ol>
      {!memories.length && <Empty action="Add a dated memory" onClick={() => compose("photo")}>No memories here yet. Add a date to anything you make and it hangs on the river.</Empty>}
      <div className="row"><button className="chip" onClick={exportArchive}>Download my archive</button><span className="note">Lattice should never be the only home of your memories.</span></div>
    </>
  );
}

// ---------------------------------------------------------------- gallery
export function Gallery({ ctx }) {
  const { compose, works, allWorks, hall, setHall } = ctx;
  const halls = [...new Set(allWorks.map((p) => p.discipline || p.chapter).filter(Boolean))];
  return (
    <>
      <Head title="Impossible Gallery">Your taste as architecture. Pick a hall and the colonnade rehangs. No scores, no rankings.</Head>
      <div className="tabs wrap">
        <button className={!hall ? "on" : ""} aria-pressed={!hall} onClick={() => setHall("")}>Everything</button>
        {halls.map((h) => <button key={h} className={hall === h ? "on" : ""} aria-pressed={hall === h} onClick={() => setHall(h)}>{h}</button>)}
      </div>
      {works.map((p) => <Entry key={p.id} p={p} ctx={ctx} />)}
      {!works.length && <Empty>Your halls are empty.</Empty>}
      <button className="chip" onClick={() => compose("taste")}>Hang something new</button>
    </>
  );
}

// ---------------------------------------------------------------- letters
export function Letters({ ctx }) {
  const { state, compose } = ctx;
  const [box, setBox] = useState("in");
  const letters = state.posts.filter((p) => p.kind === "letter" && (box === "in" ? p.author_id !== state.me.id : p.author_id === state.me.id));
  return (
    <>
      <Head title="Letters Across Worlds">Slower than a message, on purpose. Access is enforced by the server; letters are not end-to-end encrypted.</Head>
      <div className="tabs">
        <button className={box === "in" ? "on" : ""} aria-pressed={box === "in"} onClick={() => setBox("in")}>Received</button>
        <button className={box === "out" ? "on" : ""} aria-pressed={box === "out"} onClick={() => setBox("out")}>Written</button>
      </div>
      <button className="chip" onClick={() => compose("letter")}>Write a letter</button>
      {letters.map((p) => <Entry key={p.id} p={p} ctx={ctx} />)}
      {!letters.length && <Empty>{box === "in" ? "No letters have arrived." : "You have not written one yet."}</Empty>}
    </>
  );
}

// ---------------------------------------------------------------- the unknown
export function Unknown() {
  return (
    <>
      <Head title="The Unknown">A city of worlds you have not met. Its doors are still closed.</Head>
      <p>Public discovery is not built. It stays shut until reporting has a real moderation queue, there are age safeguards, and community standards exist.</p>
      <p>When it opens it will be opt-in. No world will appear here because of how popular it is, and nothing private will ever be drawn in these lights. Today the city is scenery: none of these windows is a real person.</p>
      <h2>Research, not features</h2>
      <ul className="plain">
        <li><b>Gaussian splat rooms</b> from multi-view capture, using a renderer such as Spark. Not built.</li>
        <li><b>Depth estimation</b> on your own device for single photographs. Not built.</li>
        <li><b>WebXR and voice navigation.</b> Not built.</li>
        <li><b>Shared live presence.</b> Not built.</li>
      </ul>
    </>
  );
}
