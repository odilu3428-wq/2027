// Botning o'zi: /start ga rasm + tabrik, so'ng saytni ochish tugmalari.
import { Bot, InlineKeyboard, Keyboard } from "grammy";
import * as T from "./texts.mjs";
import { allUsers, countUsers, getAdminState, saveUser, setAdminState } from "./store.mjs";

export const escapeHtml = (s) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Tugmalar. Web App (sayt Telegram ichida ochiladi) faqat shaxsiy chatda ishlaydi,
// guruhlarda oddiy havola tugmasi yuboriladi.
export function openKeyboard(chatType) {
  const kb = new InlineKeyboard();
  if (chatType === "private") kb.webApp(T.BUTTON_OPEN, T.SITE_URL).row().url(T.BUTTON_BROWSER, T.SITE_URL);
  else kb.url(T.BUTTON_OPEN, T.SITE_URL);
  return kb;
}

export function displayName(user) {
  const name = (user?.first_name || "").trim();
  return escapeHtml(name || T.DEFAULT_NAME);
}

export const isAdmin = (id) => T.ADMIN_IDS.includes(Number(id));
const adminKeyboard = () => new Keyboard().text(T.BTN_USERS).row().text(T.BTN_BROADCAST).resized().persistent();
const cancelKeyboard = () => new Keyboard().text(T.BTN_CANCEL).resized().persistent();

// Toshkent vaqti: 17.12.2026 23:30
export function tashkentTime(iso) {
  const d = new Date(new Date(iso).getTime() + 5 * 3600e3), p = (n) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
// Foydalanuvchi haqida qisqa ma'lumot (HTML)
export function userCard(u) {
  const name = escapeHtml([u.first_name, u.last_name].filter(Boolean).join(" ") || "—");
  return [`👤 <b>${name}</b>`, `🔗 ${u.username ? "@" + escapeHtml(u.username) : "username yo'q"}`, `🆔 <code>${u.id}</code>`].join("\n");
}
// Uzun ro'yxatni Telegram chegarasiga (4096 belgi) mos bo'laklarga bo'lish
export function chunks(lines, max = 3800) {
  const out = []; let cur = "";
  for (const l of lines) { if (cur && cur.length + l.length + 1 > max) { out.push(cur); cur = ""; } cur += (cur ? "\n" : "") + l; }
  if (cur) out.push(cur);
  return out;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Telegram rasmni bir marta yuklab olgach, unga identifikator beradi: keyingi safar shu bilan tezroq yuboriladi
let cachedPhotoId = null;

export function createBot(token, { siteUrl, botInfo, client } = {}) {
  const bot = new Bot(token, { botInfo, client });
  const photoUrl = new URL(`${T.IMAGE_PATH}?v=${T.IMAGE_VERSION}`, siteUrl).href;

  async function sendPhoto(ctx, caption) {
    const sources = cachedPhotoId ? [cachedPhotoId, photoUrl] : [photoUrl];
    for (const photo of sources) {
      try {
        const msg = await ctx.replyWithPhoto(photo, { caption, parse_mode: "HTML" });
        cachedPhotoId = msg.photo?.at(-1)?.file_id || cachedPhotoId;
        return true;
      } catch (err) {
        console.error("Rasm yuborilmadi:", err?.description || err?.message || err);
        if (photo === cachedPhotoId) cachedPhotoId = null;
      }
    }
    return false;
  }

  async function sendGreeting(ctx) {
    const caption = T.greeting(displayName(ctx.from));
    // rasm yuborilmasa ham tabrik matni baribir yetib borsin
    if (!(await sendPhoto(ctx, caption))) await ctx.reply(caption, { parse_mode: "HTML" });
    await ctx.reply(T.HOW_TO, {
      parse_mode: "HTML",
      reply_markup: openKeyboard(ctx.chat.type),
      link_preview_options: { is_disabled: true },
    });
  }

  // Xato bo'lsa ham Telegram'ga "qabul qilindi" deb javob qaytadi, aks holda u xabarni qayta-qayta yuboradi
  const safe = bot.errorBoundary((err) => {
    console.error("Bot xatosi:", err.error?.description || err.error?.message || err.error);
  });

  // Adminga xabar (xato bo'lsa ham foydalanuvchiga javob to'xtamaydi)
  async function notifyAdmins(text, extra = {}) {
    for (const id of T.ADMIN_IDS) {
      try { await bot.api.sendMessage(id, text, { parse_mode: "HTML", ...extra }); }
      catch (err) { console.error("Adminga yuborilmadi:", err?.description || err?.message || err); }
    }
  }

  // Hammaga yuborish. Bitta so'rov ~7 soniyadan oshmasin: ko'p foydalanuvchi bo'lsa, qolgani "Davom ettirish" tugmasi bilan
  async function broadcast(ctx, job) {
    const users = (await allUsers()).filter((u) => !isAdmin(u.id));
    const started = Date.now();
    let { from = 0, ok = 0, fail = 0 } = job;
    if (from === 0) await ctx.reply(T.BROADCAST_START(users.length), { reply_markup: adminKeyboard() });
    let i = from;
    for (; i < users.length; i++) {
      if (Date.now() - started > (job.budgetMs ?? 7000)) break;
      try { await bot.api.copyMessage(users[i].id, job.chatId, job.messageId); ok++; }
      catch (err) {
        const wait = err?.parameters?.retry_after;
        if (wait) { await sleep(wait * 1000); i--; continue; }
        fail++;
      }
      await sleep(35); // Telegram cheklovi: sekundiga ~30 ta xabar
    }
    if (i < users.length) {
      await setAdminState({ job: { ...job, from: i, ok, fail } });
      await ctx.reply(T.BROADCAST_MORE(users.length - i), { reply_markup: new InlineKeyboard().text(T.BTN_CONTINUE, "broadcast:continue") });
    } else {
      await setAdminState({});
      await ctx.reply(T.BROADCAST_DONE(ok, fail), { parse_mode: "HTML", reply_markup: adminKeyboard() });
    }
  }

  safe.command("start", async (ctx) => {
    if (ctx.chat.type !== "private") return sendGreeting(ctx);
    const { user, isNew } = await saveUser(ctx.from);
    await sendGreeting(ctx);
    const total = await countUsers();
    await notifyAdmins(
      `${isNew ? "🆕 <b>Yangi foydalanuvchi!</b>" : "🔁 <b>Qayta /start bosdi</b>"}\n\n${userCard(user)}\n🕒 ${tashkentTime(user.last_start)}\n\n👥 Jami foydalanuvchilar: <b>${total}</b>`,
    );
    if (isAdmin(ctx.from.id)) {
      await setAdminState({});
      await ctx.reply(T.ADMIN_PANEL, { parse_mode: "HTML", reply_markup: adminKeyboard() });
    }
  });

  safe.callbackQuery("broadcast:continue", async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!isAdmin(ctx.from.id)) return;
    const { job } = await getAdminState();
    if (job) await broadcast(ctx, job);
  });

  safe.on("message", async (ctx) => {
    if (ctx.chat.type !== "private") return; // guruhlarda har xabarga javob bermaymiz
    const text = ctx.message.text;

    if (isAdmin(ctx.from.id)) {
      if (text === T.BTN_USERS) {
        const users = await allUsers();
        if (!users.length) return ctx.reply(T.NO_USERS, { reply_markup: adminKeyboard() });
        const lines = users.map((u, n) => {
          const name = escapeHtml([u.first_name, u.last_name].filter(Boolean).join(" ") || "—");
          return `${n + 1}. <b>${name}</b> ${u.username ? "@" + escapeHtml(u.username) : ""}\n    🆔 <code>${u.id}</code> · 🕒 ${tashkentTime(u.joined)}`;
        });
        const parts = chunks([`👥 <b>Foydalanuvchilar: ${users.length} ta</b>`, ``, ...lines]);
        for (const part of parts) await ctx.reply(part, { parse_mode: "HTML", reply_markup: adminKeyboard() });
        return;
      }
      if (text === T.BTN_BROADCAST) {
        await setAdminState({ mode: "broadcast" });
        return ctx.reply(T.BROADCAST_ASK, { reply_markup: cancelKeyboard() });
      }
      if (text === T.BTN_CANCEL) {
        await setAdminState({});
        return ctx.reply(T.BROADCAST_CANCELLED, { reply_markup: adminKeyboard() });
      }
      const state = await getAdminState();
      if (state.mode === "broadcast") {
        await setAdminState({});
        return broadcast(ctx, { chatId: ctx.chat.id, messageId: ctx.message.message_id });
      }
      return ctx.reply(T.ADMIN_HINT, { reply_markup: adminKeyboard() });
    }

    // Oddiy foydalanuvchi: javob + xabar adminga yuboriladi
    await ctx.reply(T.ONLY_SITE, { parse_mode: "HTML", reply_markup: openKeyboard(ctx.chat.type) });
    const known = { id: ctx.from.id, first_name: ctx.from.first_name, last_name: ctx.from.last_name, username: ctx.from.username };
    await notifyAdmins(`✉️ <b>Foydalanuvchidan xabar</b>\n\n${userCard(known)}`);
    for (const id of T.ADMIN_IDS) {
      try { await bot.api.forwardMessage(id, ctx.chat.id, ctx.message.message_id); }
      catch (err) { console.error("Xabar adminga o'tkazilmadi:", err?.description || err?.message || err); }
    }
  });

  return bot;
}
