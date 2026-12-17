// Netlify har muvaffaqiyatli deploy'dan keyin shu funksiyani o'zi chaqiradi (fayl nomi muhim).
// Asosiy (production) deploy bo'lsa, bot Telegram'da avtomatik sozlanadi.
import { configureBot } from "../../src/setup.mjs";
import { clientOptions, env } from "../../src/env.mjs";

export default async (req, context) => {
  let payload = {};
  try {
    ({ payload = {} } = await req.json());
  } catch {}
  if (payload.context && payload.context !== "production") return new Response("skip");

  const token = env("BOT_TOKEN");
  if (!token) {
    console.log("BOT_TOKEN qo'shilmagan: bot sozlanmadi");
    return new Response("no token");
  }

  const siteUrl = context?.site?.url || payload.ssl_url || payload.url;
  try {
    const result = await configureBot(token, siteUrl, { client: clientOptions() });
    console.log("Bot sozlandi:", JSON.stringify(result));
  } catch (err) {
    console.error("Bot sozlanmadi:", err?.description || err?.message || err);
  }
  return new Response("ok");
};
