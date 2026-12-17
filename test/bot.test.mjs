// Botni haqiqiy Telegram'siz sinash: soxta Telegram API serveri ishga tushiriladi
// va Netlify funksiyalari unga xuddi Telegram'dek murojaat qiladi.
// Ishga tushirish: npm test
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import * as T from "../src/texts.mjs";
import { webhookSecret } from "../src/env.mjs";
import { resetMemoryStores } from "../src/store.mjs";

process.env.BOT_STORE = "memory";
const ADMIN = T.ADMIN_IDS[0];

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
function update(text, { chatType = "private", firstName = "Ali", id = 42, username } = {}) {
  const chat = chatType === "private" ? { id, type: "private", first_name: firstName } : { id: -100, type: "supergroup", title: "Oila" };
  const entities = text.startsWith("/") ? [{ type: "bot_command", offset: 0, length: text.split(" ")[0].length }] : undefined;
  return { update_id: updateId++, message: { message_id: updateId, date: 0, chat, from: { id, is_bot: false, first_name: firstName, username }, text, entities } };
}
function callback(data, id = ADMIN) {
  return { update_id: updateId++, callback_query: { id: "cb" + updateId, from: { id, is_bot: false, first_name: "Admin" }, chat_instance: "x", data,
    message: { message_id: 99, date: 0, chat: { id, type: "private" }, text: "..." } } };
}
async function post(body, secret) {
  const headers = { "content-type": "application/json" };
  if (secret !== null) headers["x-telegram-bot-api-secret-token"] = secret ?? (await webhookSecret(TOKEN));
  const req = new Request(`${SITE}/api/bot`, { method: "POST", headers, body: JSON.stringify(body) });
  return botFn(req, { site: { url: SITE } });
}
const sent = () => calls.filter((c) => c.method.startsWith("send") && c.params.chat_id !== ADMIN);
const toAdmin = () => calls.filter((c) => c.params?.chat_id === ADMIN);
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

test("foydalanuvchi xabar yozsa: «faqat sayt uchun» javobi, xabar adminga o'tkaziladi", async () => {
  reset();
  await post(update("rahmat!", { firstName: "Vali", username: "vali_uz", id: 77 }));
  const [msg, ...rest] = sent();
  assert.equal(rest.length, 0);
  assert.equal(msg.params.chat_id, 77);
  assert.equal(msg.params.text, T.ONLY_SITE);
  assert.match(visible(msg.params.text), /Xabaringiz adminga yuborildi/);
  assert.equal(msg.params.reply_markup.inline_keyboard[0][0].web_app.url, T.SITE_URL);
  const admin = toAdmin();
  assert.match(admin[0].params.text, /Foydalanuvchidan xabar/);
  assert.match(admin[0].params.text, /@vali_uz/);
  assert.match(admin[0].params.text, /77/);
  assert.equal(admin[1].method, "forwardMessage");
  assert.equal(admin[1].params.from_chat_id, 77);
});

test("/start: foydalanuvchi saqlanadi va adminga ID, ism, username yuboriladi", async () => {
  resetMemoryStores(); reset();
  await post(update("/start", { firstName: "Laylo", username: "laylo_01", id: 501 }));
  let note = toAdmin().find((c) => /Yangi foydalanuvchi/.test(c.params.text || ""));
  assert.ok(note, "adminga xabar keldi");
  assert.match(note.params.text, /Laylo/);
  assert.match(note.params.text, /@laylo_01/);
  assert.match(note.params.text, /501/);
  assert.match(note.params.text, /Jami foydalanuvchilar: <b>1<\/b>/);
  reset();
  await post(update("/start", { firstName: "Laylo", username: "laylo_01", id: 501 }));
  note = toAdmin().find((c) => /Qayta \/start/.test(c.params.text || ""));
  assert.ok(note, "qayta kirgani ham bildiriladi");
});

test("admin: /start'da admin paneli, «Foydalanuvchilar» ro'yxati", async () => {
  resetMemoryStores(); reset();
  await post(update("/start", { firstName: "Bek", username: "bek", id: 601 }));
  await post(update("/start", { firstName: "Admin", id: ADMIN }));
  const panel = toAdmin().find((c) => c.params.text === T.ADMIN_PANEL);
  assert.ok(panel, "admin paneli chiqdi");
  const keys = panel.params.reply_markup.keyboard.flat().map((b) => b.text ?? b);
  assert.deepEqual(keys, [T.BTN_USERS, T.BTN_BROADCAST]);
  assert.ok(toAdmin().some((c) => /Yangi foydalanuvchi/.test(c.params.text || "") && /Admin/.test(c.params.text)), "admin o'zi ham foydalanuvchi sifatida bildiriladi");
  reset();
  await post(update(T.BTN_USERS, { firstName: "Admin", id: ADMIN }));
  const list = toAdmin().find((c) => /Foydalanuvchilar: 2 ta/.test(c.params.text || ""));
  assert.ok(list, "ro'yxat chiqdi");
  assert.match(list.params.text, /Bek/);
  assert.match(list.params.text, /@bek/);
  assert.match(list.params.text, /601/);
  assert.match(list.params.text, /\d\d\.\d\d\.\d{4} \d\d:\d\d/);
});

test("admin: «Hammaga xabar yuborish» → yozilgan xabar barcha foydalanuvchilarga boradi; bekor qilsa yuborilmaydi", async () => {
  resetMemoryStores(); reset();
  for (const id of [701, 702, 703]) await post(update("/start", { firstName: "U" + id, id }));
  await post(update("/start", { firstName: "Admin", id: ADMIN }));
  reset();
  await post(update(T.BTN_BROADCAST, { id: ADMIN }));
  assert.equal(toAdmin().at(-1).params.text, T.BROADCAST_ASK);
  await post(update(T.BTN_CANCEL, { id: ADMIN }));
  await post(update("tekshiruv", { id: ADMIN }));
  assert.equal(calls.filter((c) => c.method === "copyMessage").length, 0, "bekor qilingach yuborilmaydi");
  reset();
  await post(update(T.BTN_BROADCAST, { id: ADMIN }));
  await post(update("Yangi yil muborak, do'stlar!", { id: ADMIN }));
  const copies = calls.filter((c) => c.method === "copyMessage");
  assert.deepEqual(copies.map((c) => c.params.chat_id).sort(), [701, 702, 703]);
  assert.ok(copies.every((c) => c.params.from_chat_id === ADMIN));
  assert.match(toAdmin().at(-1).params.text, /Xabar yuborildi: <b>3<\/b>/);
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
  assert.deepEqual(hook.allowed_updates, ["message", "callback_query"]);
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

test("admin: ko'p foydalanuvchi bo'lsa «Davom ettirish» tugmasi qolganlariga yuboradi", async () => {
  const { setAdminState } = await import("../src/store.mjs");
  resetMemoryStores(); reset();
  for (const id of [801, 802, 803]) await post(update("/start", { firstName: "U" + id, id }));
  await setAdminState({ job: { chatId: ADMIN, messageId: 5, from: 1, ok: 1, fail: 0 } });
  reset();
  await post(callback("broadcast:continue"));
  assert.deepEqual(calls.filter((c) => c.method === "copyMessage").map((c) => c.params.chat_id).sort(), [802, 803]);
  assert.match(toAdmin().at(-1).params.text, /Xabar yuborildi: <b>3<\/b>/);
  reset();
  await post(callback("broadcast:continue", 801));   // admin bo'lmagan odam bosa hech narsa bo'lmaydi
  assert.equal(calls.filter((c) => c.method === "copyMessage").length, 0);
});
