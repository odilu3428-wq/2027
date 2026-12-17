// Botni Telegram'da sozlash: webhook, buyruqlar, tavsif, menyu tugmasi.
// Har deploy'dan keyin o'zi ishlaydi (deploy-succeeded) va sayt manzili ochilganda ham (/api/setup).
// Bir xil sozlamani qayta yozmaydi, shuning uchun necha marta chaqirilsa ham zarari yo'q.
import { Api } from "grammy";
import * as T from "./texts.mjs";
import { WEBHOOK_PATH, webhookSecret } from "./env.mjs";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export async function configureBot(token, siteUrl, { client } = {}) {
  const api = new Api(token, client);
  const webhookUrl = new URL(WEBHOOK_PATH, siteUrl).href;
  const changed = [];

  const me = await api.getMe();

  // Webhook har safar qayta qo'yiladi (maxfiy kalit token bilan mos bo'lishi uchun).
  // Kutib turgan xabarlar o'chirilmaydi: bot ishga tushguncha /start bosganlar ham tabrik oladi.
  const before = await api.getWebhookInfo();
  await api.setWebhook(webhookUrl, {
    secret_token: await webhookSecret(token),
    allowed_updates: ["message", "callback_query"],
    max_connections: 40,
  });
  if (before.url !== webhookUrl) changed.push("webhook");

  if (!same(await api.getMyCommands(), T.COMMANDS)) {
    await api.setMyCommands(T.COMMANDS);
    changed.push("commands");
  }
  if ((await api.getMyDescription()).description !== T.DESCRIPTION) {
    await api.setMyDescription(T.DESCRIPTION);
    changed.push("description");
  }
  if ((await api.getMyShortDescription()).short_description !== T.SHORT_DESCRIPTION) {
    await api.setMyShortDescription(T.SHORT_DESCRIPTION);
    changed.push("short_description");
  }
  const menu = await api.getChatMenuButton();
  if (menu.type !== "web_app" || menu.text !== T.MENU_BUTTON || menu.web_app?.url !== T.SITE_URL) {
    await api.setChatMenuButton({
      menu_button: { type: "web_app", text: T.MENU_BUTTON, web_app: { url: T.SITE_URL } },
    });
    changed.push("menu_button");
  }

  const after = await api.getWebhookInfo();
  return {
    bot: { username: me.username, name: me.first_name },
    webhookUrl,
    changed,
    pending: after.pending_update_count ?? 0,
    lastError: after.last_error_message ?? null,
    lastErrorDate: after.last_error_date ?? null,
  };
}

// Xatoni foydalanuvchi tushunadigan ko'rinishga keltiradi
export function describeError(err) {
  if (err?.error_code === 401 || err?.error_code === 404) return { error: "bad_token" };
  return { error: "telegram_error", detail: err?.description || err?.message || String(err) };
}
