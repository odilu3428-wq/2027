// Ma'lumotlar ombori: Netlify Blobs (bepul, Netlify loyihasining o'zida saqlanadi).
// Sinovlarda (BOT_STORE=memory) xotiradagi oddiy ombor ishlatiladi.
import { getStore } from "@netlify/blobs";

const memory = new Map();
function memoryStore(name) {
  if (!memory.has(name)) memory.set(name, new Map());
  const m = memory.get(name);
  return {
    async get(key) { return m.has(key) ? structuredClone(m.get(key)) : null; },
    async setJSON(key, value) { m.set(key, structuredClone(value)); },
    async delete(key) { m.delete(key); },
    async list() { return { blobs: [...m.keys()].map((key) => ({ key })) }; },
  };
}
export function resetMemoryStores() { memory.clear(); }

function open(name) {
  if (process.env.BOT_STORE === "memory") return memoryStore(name);
  const s = getStore({ name, consistency: "strong" });
  return {
    get: (key) => s.get(key, { type: "json" }),
    setJSON: (key, value) => s.setJSON(key, value),
    delete: (key) => s.delete(key),
    list: () => s.list(),
  };
}

const users = () => open("foydalanuvchilar");
const admin = () => open("admin");

// /start bosgan odamni saqlaydi. Qaytaradi: { user, isNew }
export async function saveUser(from) {
  const db = users(), key = String(from.id), now = new Date().toISOString();
  const old = await db.get(key);
  const user = {
    id: from.id,
    first_name: from.first_name || "",
    last_name: from.last_name || "",
    username: from.username || "",
    joined: old?.joined || now,
    last_start: now,
    starts: (old?.starts || 0) + 1,
  };
  await db.setJSON(key, user);
  return { user, isNew: !old };
}

export async function allUsers() {
  const db = users();
  const { blobs } = await db.list();
  const list = await Promise.all(blobs.map((b) => db.get(b.key)));
  return list.filter(Boolean).sort((a, b) => a.joined.localeCompare(b.joined));
}

export async function countUsers() {
  const { blobs } = await users().list();
  return blobs.length;
}

export async function getAdminState() { return (await admin().get("holat")) || {}; }
export async function setAdminState(state) { await admin().setJSON("holat", state); }
