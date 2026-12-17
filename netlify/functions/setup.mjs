// /api/setup: botni Telegram'da sozlaydi va holatini qaytaradi (bosh sahifa shuni ko'rsatadi).
import { configureBot, describeError } from "../../src/setup.mjs";
import { clientOptions, env } from "../../src/env.mjs";

const json = (data) =>
  new Response(JSON.stringify(data), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

export default async (req, context) => {
  const token = env("BOT_TOKEN");
  if (!token) return json({ ok: false, error: "no_token" });

  // Sinov nusxalari (deploy preview) webhook'ni o'ziga tortib olmasin: faqat asosiy manzil
  const deployContext = context?.deploy?.context;
  if (deployContext && deployContext !== "production") return json({ ok: false, error: "not_production" });

  const siteUrl = context?.site?.url || new URL(req.url).origin;
  try {
    return json({ ok: true, ...(await configureBot(token, siteUrl, { client: clientOptions() })) });
  } catch (err) {
    console.error("Bot sozlanmadi:", err?.description || err?.message || err);
    return json({ ok: false, ...describeError(err) });
  }
};

export const config = { path: "/api/setup" };
