import React, { useState } from "react";
import { PROVENANCE, when, day, audienceOf } from "./parts.jsx";

/** One thing someone made. The same form serves feed, letters, museum and gallery. */
export default function Entry({ p, ctx, compact }) {
  const { state, store, act, openPhoto } = ctx;
  const me = state.me.id;
  const mine = p.author_id === me;
  const [reply, setReply] = useState("");
  const [open, setOpen] = useState(false);
  const [unsealed, setUnsealed] = useState(p.kind !== "letter" || mine);
  const sealedUntil = p.opens_at && new Date(p.opens_at) > new Date() ? p.opens_at : null;
  const src = p.media_id ? store.mediaUrl(p.media_id) : null;
  const myChoice = p.choices.find((c) => c.user_id === me)?.choice ?? null;
  const options = p.meta?.options || [];

  return (
    <article className={"entry kind-" + p.kind}>
      <p className="meta">
        <span>{mine ? "You" : p.author_name}</span>
        <time dateTime={p.created_at}>{when(p.created_at)}</time>
        <span className={"audience v-" + p.visibility}>Seen by: {audienceOf(p, state.circles)}</span>
      </p>

      {!unsealed ? (
        <button className="envelope" onClick={() => setUnsealed(true)}>
          <span className="envelope-seal" aria-hidden="true" />
          <span>A letter from {p.author_name}</span>
          <em>{p.title || "Untitled"}</em>
          <small>Open it when you have a quiet minute</small>
        </button>
      ) : (
        <>
          {p.discipline && <p className="discipline">{p.discipline}</p>}
          {p.title && <h3>{p.title}</h3>}
          {src && (
            <button className="print" onClick={() => openPhoto(p)} aria-label={"Open photograph: " + (p.title || "untitled")}>
              <img src={src} alt={p.title || "Photograph"} loading="lazy" />
            </button>
          )}
          {p.body && !compact && <p className="body">{p.body}</p>}
          {p.kind === "event" && <p className="event-when">{p.meta?.when || day(p.memory_date) || "Date to be decided"}</p>}
        </>
      )}

      {sealedUntil && <p className="note">Sealed until {when(sealedUntil)}. Only you can read it before then.</p>}

      {p.kind === "poll" && (
        <div className="poll">
          {options.map((o, i) => (
            <button key={i} className={myChoice === i ? "on" : ""} aria-pressed={myChoice === i}
              onClick={() => act(() => store.choose(p.id, myChoice === i ? null : i))}>
              <span>{o}</span>
              {myChoice !== null && <span>{p.choices.filter((c) => c.choice === i).length}</span>}
            </button>
          ))}
        </div>
      )}
      {p.kind === "event" && (
        <div className="row">
          <button className={"chip" + (myChoice === 1 ? " on" : "")} aria-pressed={myChoice === 1}
            onClick={() => act(() => store.choose(p.id, myChoice === 1 ? null : 1))}>{myChoice === 1 ? "You're going" : "I'll be there"}</button>
          <span className="note">{p.choices.filter((c) => c.choice === 1).length} going</span>
        </div>
      )}

      {unsealed && !compact && (
        <>
          <p className="meta quiet">
            {[day(p.memory_date), p.place, p.chapter].filter(Boolean).join(" / ")}
            {p.provenance !== "undeclared" && <span>{PROVENANCE[p.provenance]} (declared by the author)</span>}
          </p>
          <div className="row">
            {!mine && (
              <button className={"link" + (p.appreciated ? " on" : "")} aria-pressed={p.appreciated}
                onClick={() => act(() => store.appreciate(p.id, !p.appreciated))}>
                {p.appreciated ? `${p.author_name} will know you appreciated this` : "Appreciate, privately"}
              </button>
            )}
            {mine && p.appreciated_by.length > 0 && <span className="note">Appreciated by {p.appreciated_by.join(", ")}</span>}
            <button className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
              {p.responses.length ? `Conversation (${p.responses.length})` : "Respond"}
            </button>
            {mine && p.visibility !== "private" && (
              <button className="link" onClick={() => confirm("Make this visible only to you again? This cannot recall copies someone already saved.") && act(() => store.updatePost(p.id, { visibility: "private" }), "Only you can see it now.")}>Make private</button>
            )}
            {mine ? (
              <button className="link" onClick={() => confirm("Delete this for good? This cannot be undone.") && act(() => store.removePost(p.id))}>Delete</button>
            ) : (
              <>
                <button className="link" onClick={() => { const why = prompt("What is wrong with this?"); if (why?.trim()) act(() => store.report(p.id, why.trim()), "Reported. Circle owners can see it."); }}>Report</button>
                <button className="link" onClick={() => confirm(`Block ${p.author_name}? You will stop seeing each other's work.`) && act(() => store.block(p.author_id, true))}>Block</button>
              </>
            )}
          </div>
          {open && (
            <div className="responses">
              {p.responses.map((r) => (<p key={r.id}><b>{r.author_id === me ? "You" : r.name}</b> {r.body}</p>))}
              <form onSubmit={(e) => { e.preventDefault(); if (reply.trim()) act(() => store.respond(p.id, reply.trim())).then((ok) => ok && setReply("")); }}>
                <input value={reply} onChange={(e) => setReply(e.target.value)} maxLength={4000} placeholder="Write back, in your own time" aria-label="Your response" />
                <button className="chip">Send</button>
              </form>
            </div>
          )}
        </>
      )}
    </article>
  );
}
