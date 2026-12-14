// Onboarding: join or look around, choose a world, name a first circle.
import React, { useState } from "react";
import { WORLDS } from "../universe/places.js";

export default function Gate({ hasServer, preview, onDemo, onAccount }) {
  const [mode, setMode] = useState(hasServer ? "join" : "demo");
  const [f, setF] = useState({ name: "", email: "", password: "", invite: "", circle: "" });
  const [theme, setTheme] = useState("cosmic");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const pick = (k) => { setTheme(k); preview(k); };

  async function submit(e) {
    e.preventDefault();
    setError(""); setBusy(true);
    try {
      if (mode === "demo") onDemo({ name: f.name.trim() || "You", theme });
      else await onAccount(mode, f, theme);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <main className="gate">
      <form className="form" onSubmit={submit}>
        <p className="wordmark small">LATTICE</p>
        <h1>{mode === "login" ? "Return to your world" : "Make your world"}</h1>
        <div className="tabs">
          {hasServer && <button type="button" className={mode === "join" ? "on" : ""} onClick={() => setMode("join")}>Create account</button>}
          {hasServer && <button type="button" className={mode === "login" ? "on" : ""} onClick={() => setMode("login")}>Sign in</button>}
          <button type="button" className={mode === "demo" ? "on" : ""} onClick={() => setMode("demo")}>Look around</button>
        </div>
        {mode === "demo" && <p className="note">A sample universe with invented people. Nothing is saved or sent.{!hasServer && " No Lattice server is connected, so accounts are unavailable here."}</p>}
        {mode !== "login" && <label>Your name<input value={f.name} onChange={set("name")} maxLength={60} required={mode === "join"} autoComplete="name" /></label>}
        {mode !== "demo" && (
          <>
            <label>Email<input type="email" value={f.email} onChange={set("email")} required autoComplete="email" /></label>
            <label>Password<input type="password" value={f.password} onChange={set("password")} required minLength={mode === "join" ? 10 : 1} autoComplete={mode === "join" ? "new-password" : "current-password"} /></label>
          </>
        )}
        {mode === "join" && (
          <>
            <label>Invite<input value={f.invite} onChange={set("invite")} autoComplete="off" /><small>Leave empty only if you are the first person on this server.</small></label>
            <label>Name your first circle (optional)<input value={f.circle} onChange={set("circle")} maxLength={64} placeholder="Night Walkers" /></label>
          </>
        )}
        {mode !== "login" && (
          <fieldset>
            <legend>Choose your sky</legend>
            <div className="swatch-worlds">
              {Object.entries(WORLDS).map(([k, w]) => (
                <button type="button" key={k} className={theme === k ? "on" : ""} aria-pressed={theme === k} onClick={() => pick(k)} style={{ "--a": w.sky.mid, "--b": w.floor, "--c": w.wall }}><i />{w.label}</button>
              ))}
            </div>
          </fieldset>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? "One moment…" : mode === "login" ? "Sign in" : "Enter"}</button>
      </form>
    </main>
  );
}
