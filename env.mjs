// Netlify muhit o'zgaruvchilari. BOT_TOKEN faqat Netlify sozlamalarida saqlanadi, kodga yozilmaydi.
export function env(name) {
  const fromNetlify = globalThis.Netlify?.env?.get?.(name);
  return (fromNetlify ?? process.env[name] ?? "").trim() || undefined;
}

// Telegram API manzili. TELEGRAM_API_ROOT faqat sinov (test) uchun kerak, Netlify'da qo'shilmaydi.
export function clientOptions() {
  const apiRoot = env("TELEGRAM_API_ROOT");
  return apiRoot ? { apiRoot } : {};
}

// Webhook maxfiy kaliti tokendan hosil qilinadi: Telegram har so'rovda uni yuboradi,
// shuning uchun begona odam botga soxta xabar jo'nata olmaydi.
export async function webhookSecret(token) {
  const data = new TextEncoder().encode("yangi-yil-2027-bot:" + token);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Botning webhook manzili (faqat asosiy manzil, sinov nusxalari emas)
export const WEBHOOK_PATH = "/api/bot";
