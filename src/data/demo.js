// A sample universe for looking around without a server. All names are invented,
// nothing is stored, and closing the tab erases it.
import { starterWorld } from "./world.js";
import { preparePhoto } from "./api.js";

export function createDemo({ name = "You", theme = "cosmic" } = {}) {
  let n = 100;
  const id = (p) => `${p}${++n}`;
  const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
  const media = new Map();
  const person = (i, nm) => ({ id: i, name: nm, role: "member" });
  const me = { id: "me", name, bio: "", world: starterWorld(theme) };
  const circles = [
    { id: "c1", name: "Night Walkers", members: [{ ...person("me", name), role: "owner" }, person("u1", "Mei"), person("u2", "Arjun"), person("u3", "Sana")] },
    { id: "c2", name: "Family", members: [{ ...person("me", name), role: "owner" }, person("u4", "Amma")] },
  ];
  const post = (o) => ({
    id: id("p"), author_id: "me", author_name: name, kind: "note", title: "", body: "", media_id: null, visibility: "private",
    circle_id: null, provenance: "undeclared", memory_date: null, place: "", chapter: "", discipline: "", opens_at: null, meta: {},
    created_at: ago(1), viewers: [], responses: [], choices: [], appreciated_by: [], appreciated: false, ...o,
  });
  const by = (u, nm) => ({ author_id: u, author_name: nm });
  let posts = [
    post({ ...by("u1", "Mei"), kind: "photo", title: "The rooftop, finally", body: "Stayed until the last train. The city looked like it was breathing.", visibility: "circle", circle_id: "c1", provenance: "human", created_at: ago(3), memory_date: "2026-11-28", place: "Deira", chapter: "Winter" }),
    post({ ...by("u2", "Arjun"), kind: "event", title: "Desert stargazing", body: "Blankets, a flask, no phones after ten.", visibility: "circle", circle_id: "c1", meta: { when: "Saturday, 7 pm" }, created_at: ago(9) }),
    post({ ...by("u4", "Amma"), kind: "letter", title: "For when you miss the monsoon", body: "The jasmine by the gate came back this year. I did not do anything to it. Some things only need to be left alone. Call on Sunday.", visibility: "people", viewers: ["me"], created_at: ago(20) }),
    post({ ...by("u3", "Sana"), kind: "poll", title: "Which film for the next screening?", visibility: "circle", circle_id: "c1", meta: { options: ["In the Mood for Love", "Paprika"] }, choices: [{ user_id: "u1", choice: 1 }], created_at: ago(27) }),
    post({ kind: "taste", title: "Wong Kar-wai's corridors", body: "Two people passing each other on a stairwell can hold more than any confession.", discipline: "Cinema", visibility: "circle", circle_id: "c1", provenance: "human", memory_date: "2025-03-02", created_at: ago(50) }),
    post({ kind: "taste", title: "Brutalist water towers", body: "Utility that forgot to be shy.", discipline: "Architecture", provenance: "human", memory_date: "2024-08-19", created_at: ago(70) }),
    post({ kind: "photo", title: "First week in the hostel", body: "Nobody had unpacked. Everybody pretended to know the way to the canteen.", memory_date: "2024-09-04", chapter: "University", place: "Dubai", created_at: ago(90) }),
    post({ kind: "note", title: "A page nobody else reads", body: "I want to make things that are still beautiful when no one is counting.", memory_date: "2025-06-11", chapter: "University", created_at: ago(120) }),
    post({ kind: "taste", title: "Alice Coltrane, late at night", body: "Sounds like a room with no walls.", discipline: "Music", memory_date: "2026-01-23", created_at: ago(140) }),
  ];
  let invites = [], blocks = [], reports = [];
  const find = (i) => posts.find((p) => p.id === i);
  const visible = () => posts.filter((p) => !blocks.includes(p.author_id)).sort((a, b) => b.created_at.localeCompare(a.created_at));

  return {
    demo: true,
    state: async () => structuredClone({ me, circles, posts: visible(), invites, blocks, reports }),
    logout: async () => {},
    saveProfile: async (p) => Object.assign(me, structuredClone(p)),
    createCircle: async (nm) => { const c = { id: id("c"), name: nm, members: [{ id: "me", name: me.name, role: "owner" }] }; circles.push(c); return { id: c.id }; },
    invite: async (circle) => { invites.push({ id: id("i"), circle_id: circle, expires_at: ago(-72) }); return { token: "demo-invite-does-not-work" }; },
    revokeInvite: async (i) => { invites = invites.filter((x) => x.id !== i); },
    redeem: async () => { throw new Error("Invites need a running server. This is the demo."); },
    removeMember: async (circle, user) => {
      const c = circles.find((x) => x.id === circle);
      c.members = c.members.filter((m) => m.id !== user);
      if (user === "me") circles.splice(circles.indexOf(c), 1);
    },
    post: async (p) => { const made = post({ ...p, author_name: me.name, created_at: new Date().toISOString() }); posts.push(made); return { id: made.id }; },
    updatePost: async (i, p) => Object.assign(find(i), p),
    removePost: async (i) => { posts = posts.filter((p) => p.id !== i); },
    respond: async (i, body) => find(i).responses.push({ id: id("r"), author_id: "me", name: me.name, body, created_at: new Date().toISOString() }),
    appreciate: async (i, on) => { find(i).appreciated = on; },
    choose: async (i, choice) => { const p = find(i); p.choices = p.choices.filter((c) => c.user_id !== "me"); if (choice !== null) p.choices.push({ user_id: "me", choice }); },
    report: async (i, reason) => reports.push({ id: id("x"), post_id: i, reason, created_at: new Date().toISOString() }),
    block: async (user, on) => { blocks = on ? [...blocks, user] : blocks.filter((b) => b !== user); },
    upload: async (file) => { const i = id("m"); media.set(i, URL.createObjectURL(await preparePhoto(file))); return i; },
    mediaUrl: (i) => media.get(i),
    exportData: async () => ({ format: "lattice-export/1", exported_at: new Date().toISOString(), note: "Sample data from the demo universe.", profile: me, circles, posts: posts.filter((p) => p.author_id === "me") }),
    deleteAccount: async () => {},
  };
}
