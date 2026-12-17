// Botni haqiqiy Telegram'siz sinash: soxta Telegram API serveri ishga tushiriladi
// va Netlify funksiyalari unga xuddi Telegram'dek murojaat qiladi.
// Ishga tushirish: npm test
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import * as T from "../src/texts.mjs";
import { webhookSecret } from "../src/env.mjs";

const TOKEN = "123456:TEST_token-for-tests";
const SITE = "https://bot-test.netlify.app";
let server;
let calls = [];
const state = {};

function reset() {
  calls = [];
  for (const k of Object.keys(state)) delete state[k];
}

before(async () => {
  server = http.createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const [, token, method] = req.url.match(/^\/bot([^/]+)\/(\w+)$/) || [];
    const params = body ? JSON.parse(body) : {};
    calls.push({ method, params });
    const send = (data) => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(data));
    };
    if (token !== TOKEN) return send({ ok: false, error_code: 401, description: "Unauthorized" });
    if (method === "sendPhoto" && state.failPhoto)
      return send({ ok: false, error_code: 400, description: "Bad Request: wrong file identifier/HTTP URL specified" });
    const chat = { id: params.chat_id, type: "private" };
    const results = {
      getMe: { id: 123456, is_bot: true, first_name: "Yangi Yil 2027 🎄", username: "test_yangi_yil_bot" },
      sendPhoto: { message_id: 10, date: 0, chat, photo: [
        { file_id: "SMALL", file_unique_id: "s", width: 90, height: 112 },
        { file_id: "PHOTO_FILE_ID", file_unique_id: "b", width: 1080, height: 1350 },
      ] },
      sendMessage: { message_id: 11, date: 0, chat, text: params.text },
      getWebhookInfo: { url: state.webhook || "", has_custom_certificate: false, pending_update_count: 1 },
      getMyCommands: state.commands || [],
      getMyDescription: { description: state.description || "" },
      getMyShortDescription: { short_description: state.short || "" },
      getChatMenuButton: state.menu || { type: "default" },
    };
    if (method === "setWebhook") state.webhook = params.url;
    if (method === "setMyCommands") state.commands = params.commands;
    if (method === "setMyDescription") state.description = params.description;
    if (method === "setMyShortDescription") state.short = params.short_description;
    if (method === "setChatMenuButton") state.menu = params.menu_button;
    send({ ok: true, result: method in results ? results[method] : true });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  process.env.TELEGRAM_API_ROOT = `http://127.0.0.1:${server.address().port}`;
  process.env.BOT_TOKEN = TOKEN;
});

after(() => server.close());
beforeEach(() => {
  process.env.BOT_TOKEN = TOKEN;
});

const { default: botFn } = await import("../netlify/functions/bot.mjs");
const { default: setupFn } = await import("../netlify/functions/setup.mjs");
const { default: deployFn } = await import("../netlify/functions/deploy-succeeded.mjs");

let updateId = 1;
function update(text, { chatType = "private", firstName = "Ali" } = {}) {
  const chat = chatType === "private" ? { id: 42, type: "private", first_name: firstName } : { id: -100, type: "supergroup", title: "Oila" };
  const entities = text.startsWith("/") ? [{ type: "bot_command", offset: 0, length: text.split(" ")[0].length }] : undefined;
  return { update_id: updateId++, message: { message_id: updateId, date: 0, chat, from: { id: 42, is_bot: false, first_name: firstName }, text, entities } };
}
async function post(body, secret) {
  const headers = { "content-type": "application/json" };
  if (secret !== null) headers["x-telegram-bot-api-secret-token"] = secret ?? (await webhookSecret(TOKEN));
  const req = new Request(`${SITE}/api/bot`, { method: "POST", headers, body: JSON.stringify(body) });
  return botFn(req, { site: { url: SITE } });
}
const sent = () => calls.filter((c) => c.method.startsWith("send"));
const visible = (html) => html.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

test("/start: rasm + tabrik, so'ng yo'riqnoma va saytni ochish tugmalari", async () => {
  reset();
  const res = await post(update("/start", { firstName: "Ali <Vali> & Co" }));
  assert.equal(res.status, 200);
  const [photo, howTo, ...rest] = sent();
  assert.equal(rest.length, 0);
  assert.equal(photo.method, "sendPhoto");
  assert.equal(photo.params.chat_id, 42);
  assert.equal(photo.params.photo, `${SITE}/tabrik-2027.jpg?v=${T.IMAGE_VERSION}`);
  assert.equal(photo.params.parse_mode, "HTML");
  assert.match(photo.params.caption, /Assalomu alaykum, Ali &lt;Vali&gt; &amp; Co!/);
  assert.match(photo.params.caption, /2027/);
  assert.equal(howTo.method, "sendMessage");
  assert.equal(howTo.params.text, T.HOW_TO);
  const kb = howTo.params.reply_markup.inline_keyboard;
  assert.deepEqual(kb[0][0], { text: T.BUTTON_OPEN, web_app: { url: T.SITE_URL } });
  assert.deepEqual(kb[1][0], { text: T.BUTTON_BROWSER, url: T.SITE_URL });
});

test("ikkinchi /start rasmni Telegram'dagi identifikator bilan tezroq yuboradi", async () => {
  reset();
  await post(update("/start"));
  assert.equal(sent()[0].params.photo, "PHOTO_FILE_ID");
});

test("rasm yuborilmasa ham tabrik matni va tugmalar yetib boradi", async () => {
  reset();
  state.failPhoto = true;
  const res = await post(update("/start"));
  assert.equal(res.status, 200);
  const methods = sent().map((c) => c.method);
  assert.deepEqual(methods, ["sendPhoto", "sendPhoto", "sendMessage", "sendMessage"]);
  assert.match(sent()[2].params.text, /Assalomu alaykum, Ali!/);
  assert.equal(sent()[3].params.text, T.HOW_TO);
});

test("guruhda: oddiy havola tugmasi (Web App guruhda ishlamaydi), oddiy xabarlarga javob yo'q", async () => {
  reset();
  await post(update("/start@test_yangi_yil_bot", { chatType: "group" }));
  const kb = sent().at(-1).params.reply_markup.inline_keyboard;
  assert.deepEqual(kb, [[{ text: T.BUTTON_OPEN, url: T.SITE_URL }]]);
  reset();
  await post(update("salom hammaga", { chatType: "group" }));
  assert.equal(sent().length, 0);
});

test("shaxsiy chatdagi boshqa xabarga qisqa javob va tugmalar", async () => {
  reset();
  await post(update("rahmat!"));
  const [msg, ...rest] = sent();
  assert.equal(rest.length, 0);
  assert.equal(msg.params.text, T.OTHER);
  assert.equal(msg.params.reply_markup.inline_keyboard[0][0].web_app.url, T.SITE_URL);
});

test("maxfiy kalitsiz yoki noto'g'ri kalit bilan kelgan so'rov rad etiladi", async () => {
  reset();
  assert.equal((await post(update("/start"), "wrong")).status, 401);
  assert.equal((await post(update("/start"), null)).status, 401);
  assert.equal(calls.length, 0); // Telegram'ga hech qanday so'rov yuborilmaydi
});

test("brauzerda ochilsa (GET) oddiy javob", async () => {
  const res = await botFn(new Request(`${SITE}/api/bot`), { site: { url: SITE } });
  assert.equal(res.status, 200);
  assert.match(await res.text(), /ishlayapti/);
});

test("/api/setup: webhook, buyruqlar, tavsif va menyu tugmasi qo'yiladi; qayta chaqirilsa hech narsa o'zgarmaydi", async () => {
  reset();
  const ctx = { site: { url: SITE }, deploy: { context: "production" } };
  const data = await (await setupFn(new Request(`${SITE}/api/setup`), ctx)).json();
  assert.equal(data.ok, true);
  assert.equal(data.bot.username, "test_yangi_yil_bot");
  assert.equal(data.webhookUrl, `${SITE}/api/bot`);
  assert.deepEqual(data.changed, ["webhook", "commands", "description", "short_description", "menu_button"]);
  const hook = calls.find((c) => c.method === "setWebhook").params;
  assert.equal(hook.url, `${SITE}/api/bot`);
  assert.equal(hook.secret_token, await webhookSecret(TOKEN));
  assert.deepEqual(hook.allowed_updates, ["message"]);
  assert.equal(hook.drop_pending_updates, undefined); // kutib turgan /start'lar o'chmaydi
  assert.equal(state.description, T.DESCRIPTION);
  assert.equal(state.short, T.SHORT_DESCRIPTION);
  assert.deepEqual(state.commands, T.COMMANDS);
  assert.deepEqual(state.menu, { type: "web_app", text: T.MENU_BUTTON, web_app: { url: T.SITE_URL } });

  calls = [];
  const again = await (await setupFn(new Request(`${SITE}/api/setup`), ctx)).json();
  assert.deepEqual(again.changed, []);
  assert.deepEqual(calls.filter((c) => c.method.startsWith("set")).map((c) => c.method), ["setWebhook"]);
});

test("/api/setup: sinov nusxasi, token yo'q va noto'g'ri token holatlari", async () => {
  reset();
  const preview = await setupFn(new Request("https://deploy-preview-1--x.netlify.app/api/setup"), { site: { url: SITE }, deploy: { context: "deploy-preview" } });
  assert.equal((await preview.json()).error, "not_production");
  assert.equal(calls.length, 0);

  delete process.env.BOT_TOKEN;
  assert.equal((await (await setupFn(new Request(`${SITE}/api/setup`), { site: { url: SITE } })).json()).error, "no_token");

  process.env.BOT_TOKEN = "999:wrong";
  assert.equal((await (await setupFn(new Request(`${SITE}/api/setup`), { site: { url: SITE } })).json()).error, "bad_token");
});

test("deploy-succeeded: faqat asosiy (production) deploy'dan keyin botni sozlaydi", async () => {
  reset();
  const ev = (context) => new Request("https://x/.netlify/functions/deploy-succeeded", {
    method: "POST",
    body: JSON.stringify({ payload: { context, ssl_url: SITE } }),
  });
  await deployFn(ev("deploy-preview"), {});
  assert.equal(calls.length, 0);
  await deployFn(ev("production"), {});
  assert.equal(state.webhook, `${SITE}/api/bot`);
});

test("matnlar Telegram chegaralariga sig'adi", () => {
  const longName = "Abdurahmonbek".repeat(5); // Telegram ismi 64 belgigacha
  assert.ok(visible(T.greeting(longName)).length <= 1024, "rasm ostidagi matn 1024 belgidan oshmasin");
  assert.ok(visible(T.HOW_TO).length <= 4096);
  assert.ok(T.DESCRIPTION.length <= 512, "tavsif 512 belgidan oshmasin");
  assert.ok(T.SHORT_DESCRIPTION.length <= 120, "qisqa tavsif 120 belgidan oshmasin");
  for (const c of T.COMMANDS) assert.ok(/^[a-z0-9_]{1,32}$/.test(c.command) && c.description.length <= 256);
  assert.ok(T.SITE_URL.startsWith("https://"), "Web App faqat https manzil bilan ishlaydi");
});
