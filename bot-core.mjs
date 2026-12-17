// Botning o'zi: /start ga rasm + tabrik, so'ng saytni ochish tugmalari.
import { Bot, InlineKeyboard } from "grammy";
import * as T from "./texts.mjs";

const escapeHtml = (s) =>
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

  safe.command("start", sendGreeting);

  safe.on("message", async (ctx) => {
    if (ctx.chat.type !== "private") return; // guruhlarda har xabarga javob bermaymiz
    await ctx.reply(T.OTHER, { reply_markup: openKeyboard(ctx.chat.type) });
  });

  return bot;
}
