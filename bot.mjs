// Telegram shu manzilga har bir yangi xabarni yuboradi (webhook): /api/bot
import { timingSafeEqual } from "node:crypto";
import { webhookCallback } from "grammy";
import { createBot } from "../../src/bot.mjs";
import { clientOptions, env, webhookSecret } from "../../src/env.mjs";

let handle = null; // funksiya "iliq" turganda bot qayta yaratilmaydi

function sameSecret(given, expected) {
  const a = Buffer.from(given || ""), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export default async (req, context) => {
  if (req.method !== "POST") return new Response("Yangi yil 2027 boti ishlayapti 🎄\n", { status: 200 });

  const token = env("BOT_TOKEN");
  if (!token) {
    console.error("BOT_TOKEN topilmadi: Netlify → Project configuration → Environment variables");
    return new Response("BOT_TOKEN topilmadi", { status: 500 });
  }

  // Faqat Telegram'dan kelgan so'rovlar (maxfiy kalit bilan) qabul qilinadi
  const secret = await webhookSecret(token);
  if (!sameSecret(req.headers.get("x-telegram-bot-api-secret-token"), secret)) {
    return new Response("unauthorized", { status: 401 });
  }

  if (!handle) {
    const siteUrl = context?.site?.url || new URL(req.url).origin;
    const bot = createBot(token, { siteUrl, client: clientOptions() });
    handle = webhookCallback(bot, "std/http", {
      secretToken: secret,
      // juda sekin bo'lsa ham Telegram'ga javob qaytaramiz, aks holda u xabarni qayta yuboradi
      onTimeout: "return",
      timeoutMilliseconds: 25_000,
    });
  }
  return handle(req);
};

export const config = { path: "/api/bot" };
