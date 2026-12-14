// Two interchangeable stores with one interface:
//  server: the self-hosted API (real accounts, PostgreSQL row-level security)
//  demo:   an in-memory sample universe. Nothing is saved or sent anywhere.

async function request(method, path, body) {
  const raw = body instanceof Blob;
  const res = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: { "x-lattice": "1", ...(body && !raw ? { "content-type": "application/json" } : raw ? { "content-type": body.type } : {}) },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Something went wrong."), { status: res.status });
  return data;
}

export async function serverAvailable() {
  try {
    const r = await fetch("/api/health", { headers: { accept: "application/json" } });
    return r.ok && (await r.json()).service === "lattice";
  } catch {
    return false;
  }
}

/** Downscale and re-encode in the browser, which drops camera and location metadata. */
export async function preparePhoto(file) {
  if (!file.type.startsWith("image/")) throw new Error("Choose a photograph.");
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("Could not read that photograph."))), "image/jpeg", 0.9));
}

export const server = {
  demo: false,
  state: () => request("GET", "/api/state"),
  register: (f) => request("POST", "/api/auth/register", f),
  login: (f) => request("POST", "/api/auth/login", f),
  logout: (everywhere) => request("POST", everywhere ? "/api/auth/logout-all" : "/api/auth/logout", {}),
  saveProfile: (p) => request("PUT", "/api/profile", p),
  createCircle: (name) => request("POST", "/api/circles", { name }),
  invite: (circle) => request("POST", `/api/circles/${circle}/invites`, {}),
  revokeInvite: (id) => request("DELETE", `/api/invites/${id}`),
  redeem: (token) => request("POST", "/api/invites/redeem", { token }),
  removeMember: (circle, user) => request("DELETE", `/api/circles/${circle}/members/${user}`),
  post: (p) => request("POST", "/api/posts", p),
  updatePost: (id, p) => request("PATCH", `/api/posts/${id}`, p),
  removePost: (id) => request("DELETE", `/api/posts/${id}`),
  respond: (id, body) => request("POST", `/api/posts/${id}/responses`, { body }),
  appreciate: (id, on) => request("PUT", `/api/posts/${id}/appreciation`, { on }),
  choose: (id, choice) => request("PUT", `/api/posts/${id}/choice`, { choice }),
  report: (id, reason) => request("POST", `/api/posts/${id}/report`, { reason }),
  block: (user, on) => request("PUT", `/api/blocks/${user}`, { on }),
  upload: async (file) => (await request("POST", "/api/media", await preparePhoto(file))).id,
  mediaUrl: (id) => `/api/media/${id}`,
  exportData: () => request("GET", "/api/export"),
  deleteAccount: (password) => request("DELETE", "/api/account", { password }),
};
