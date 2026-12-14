import React, { useState } from "react";
import { Dialog, when } from "./parts.jsx";

export default function Settings({ ctx, prefs, setPrefs, onClose, onLeave, replay }) {
  const { state, store, act, exportArchive } = ctx;
  const [password, setPassword] = useState("");
  return (
    <Dialog title="Privacy, data and atmosphere" onClose={onClose} wide>
      <h3>Atmosphere</h3>
      <label>Film treatment: grain, halation, starbursts
        <input type="range" min={0} max={1} step={0.05} value={prefs.film} onChange={(e) => setPrefs({ ...prefs, film: +e.target.value })} />
      </label>
      <label className="switch"><input type="checkbox" checked={prefs.still} onChange={(e) => setPrefs({ ...prefs, still: e.target.checked })} /> Keep the world still (no drifting or camera flights)</label>
      <label className="switch"><input type="checkbox" checked={prefs.sound} onChange={(e) => setPrefs({ ...prefs, sound: e.target.checked })} /> Ambient sound, synthesised on your device</label>
      <button className="link" onClick={replay}>Watch the arrival again</button>

      <h3>What is true about your privacy today</h3>
      <dl className="truth">
        <dt>Enforced</dt>
        <dd>Private by default. PostgreSQL row-level security decides who can read each post and photograph. Single-use, 72-hour invites, stored only as hashes. No analytics, ads or third-party requests.</dd>
        <dt>Who else can read it</dt>
        <dd>Whoever administers the server and database can read everything, including letters and journals. There is no end-to-end or post-quantum encryption yet.</dd>
        <dt>Limits</dt>
        <dd>Revoking access stops future viewing. It cannot recall a screenshot or a download someone already made.</dd>
        {store.demo && (<><dt>Right now</dt><dd>You are in the demo. None of this data reaches a server.</dd></>)}
      </dl>

      <h3>Your data</h3>
      <button className="chip" onClick={exportArchive}>Download everything I made (JSON)</button>

      {state.blocks.length > 0 && (
        <>
          <h3>Blocked</h3>
          {state.blocks.map((b, i) => (<p key={b} className="row">Person {i + 1} <button className="link" onClick={() => act(() => store.block(b, false))}>Unblock</button></p>))}
        </>
      )}
      {state.reports.length > 0 && (
        <>
          <h3>Reports you can see</h3>
          {state.reports.map((r) => <p key={r.id} className="note">{when(r.created_at)}: {r.reason}</p>)}
        </>
      )}

      <h3>Leaving</h3>
      <div className="row wrap">
        <button className="chip" onClick={() => onLeave(false)}>{store.demo ? "Close the demo" : "Sign out"}</button>
        {!store.demo && <button className="chip" onClick={() => onLeave(true)}>Sign out on every device</button>}
      </div>
      {!store.demo && (
        <form className="inline" onSubmit={(e) => {
          e.preventDefault();
          if (confirm("Delete your account, posts and photographs for good?")) act(async () => { await store.deleteAccount(password); onLeave(null); });
        }}>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password, to delete your account" aria-label="Password" required />
          <button className="chip danger">Delete account</button>
        </form>
      )}
    </Dialog>
  );
}
