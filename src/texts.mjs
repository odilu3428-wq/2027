// Botning barcha matnlari va sozlamalari shu faylda.
// Matnni o'zgartirsangiz, GitHub'ga yuklang: Netlify botni o'zi yangilaydi.
// Telegram HTML belgilari ishlatiladi: <b>qalin</b>, <i>qiya</i>.

// Tugma ochadigan sayt
export const SITE_URL = "https://2027-1yud.netlify.app/";

// Tabrik rasmi (public/ papkasida). Rasmni almashtirsangiz, versiya raqamini oshiring:
// shunda Telegram eski rasmni eslab qolmaydi.
export const IMAGE_PATH = "/tabrik-2027.jpg";
export const IMAGE_VERSION = "1";

export const BUTTON_OPEN = "🎄 Tabrikni ochish";
export const BUTTON_BROWSER = "🌐 Brauzerda ochish";
export const MENU_BUTTON = "Tabrik 🎄";

// Ism bo'lmasa shunday murojaat qilinadi
export const DEFAULT_NAME = "aziz do'stim";

// /start bosilganda rasm ostidagi tabrik (1024 belgidan oshmasin)
export function greeting(name) {
  return [
    `🎄✨ <b>Assalomu alaykum, ${name}!</b>`,
    ``,
    `Kirib kelayotgan <b>Yangi 2027-yil</b> sizga va oilangizga muborak bo'lsin! 🎉`,
    ``,
    `Yangi yil xonadoningizga tinchlik va xotirjamlik, dasturxoningizga fayzu baraka, ` +
      `qalbingizga esa cheksiz quvonch olib kelsin. Sog'lik hamrohingiz, omad yo'ldoshingiz bo'lsin, ` +
      `barcha ezgu orzu-niyatlaringiz ro'yobga chiqsin! 🤲`,
    ``,
    `Yangi yilda yaqinlaringiz doim yoningizda, yuzingizda tabassum, uyingizda bayram ruhi bo'lsin! 💫`,
    ``,
    `Siz uchun maxsus <b>sehrli tabrik</b> tayyorlab qo'yilgan 🎁 Uni ochish yo'li pastda 👇`,
    ``,
    `⏳ <b>Diqqat:</b> bu bot sehrli tabrikni <b>Yangi yil kuni</b>, 1-yanvar soat 00:00 da (Toshkent vaqti) ochadi. ` +
      `Ungacha sahifada Yangi yilgacha qolgan vaqt sanalib turadi, iltimos, kuting! 🎄`,
  ].join("\n");
}

// Tabrikdan keyingi xabar: qanday ochish (tugmalar shu xabar ostida turadi)
export const HOW_TO = [
  `🎁 <b>Tabrikni qanday ko'rish mumkin:</b>`,
  ``,
  `⏳ Sehrli tabrik <b>Yangi yil kuni, 1-yanvar soat 00:00 da</b> ochiladi. Ungacha tugmani bossangiz, ` +
    `Yangi yilgacha qolgan vaqtni ko'rasiz. O'sha kuni qaytib kiring!`,
  ``,
  `1️⃣ Pastdagi «${BUTTON_OPEN}» tugmasini bosing.`,
  `2️⃣ Telefoningiz ovozini baland qiling 🔊`,
  `3️⃣ Sahifa ochilgach, musiqa yangrashi uchun ekranga bir marta teging 🎵`,
  `4️⃣ So'ng tabrik chiqmaguncha ekranni tepaga suring ☝️`,
  ``,
  `✨ Koinotdan Yerga, qorli archa yoniga sehrli sayohat sizni kutmoqda. ` +
    `Oxiriga yetgach biroz kuting: Qor bobo osmonga ko'tariladi va tabrik salyut bilan ochiladi! 🎆`,
].join("\n");

// Boshqa har qanday xabarga javob
export const OTHER = [
  `🎄 Tabrikni ko'rish uchun pastdagi «${BUTTON_OPEN}» tugmasini bosing.`,
  `Hammasini boshidan ko'rish uchun /start ni yuboring.`,
  `⏳ Sehrli tabrik Yangi yil kuni, 1-yanvar soat 00:00 da ochiladi.`,
].join("\n");

// Bot bilan suhbat bo'sh bo'lganda ("Bu bot nima qila oladi?") ko'rinadigan matn, 512 belgigacha
export const DESCRIPTION = [
  `🎄 Yangi 2027-yil uchun maxsus sehrli tabrik!`,
  `⏳ Bu bot sehrli tabrikni Yangi yil kuni (1-yanvar, 00:00, Toshkent vaqti) ochadi. Ungacha kuting!`,
  ``,
  `1. «Start» tugmasini bosing.`,
  `2. «🎄 Tabrikni ochish» tugmasini bosing.`,
  `3. Telefoningiz ovozini baland qiling 🔊`,
  `4. Tabrik chiqmaguncha ekranni tepaga suring ☝️`,
  ``,
  `Yangi yil muborak! ✨`,
].join("\n");

// Bot profilida va ulashilganda ko'rinadigan qisqa matn, 120 belgigacha
export const SHORT_DESCRIPTION = "Yangi 2027-yil uchun sehrli tabrik 🎄 Yangi yil kuni, 1-yanvar 00:00 da ochiladi. Ungacha kuting ✨";

// Menyudagi buyruqlar
export const COMMANDS = [{ command: "start", description: "Tabrikni olish 🎄" }];

// ---------- Admin ----------
// Admin (bot egasi) Telegram ID raqami(lari)
export const ADMIN_IDS = [5882026611];

export const BTN_USERS = "👥 Foydalanuvchilar";
export const BTN_BROADCAST = "📢 Hammaga xabar yuborish";
export const BTN_CANCEL = "❌ Bekor qilish";

export const ADMIN_PANEL = `👑 <b>Admin paneli</b>\n\nPastdagi tugmalardan foydalaning:\n${BTN_USERS} — botga kirganlar ro'yxati\n${BTN_BROADCAST} — hammaga xabar jo'natish`;
export const ADMIN_HINT = `👑 Pastdagi tugmalardan birini tanlang.`;
export const BROADCAST_ASK = `📢 Hammaga yubormoqchi bo'lgan xabaringizni yozing.\nMatn, rasm, video yoki ovozli xabar bo'lishi mumkin.\n\nBekor qilish uchun «${BTN_CANCEL}» ni bosing.`;
export const BROADCAST_CANCELLED = `❌ Bekor qilindi.`;
export const BROADCAST_START = (n) => `⏳ Xabar ${n} ta foydalanuvchiga yuborilmoqda...`;
export const BROADCAST_DONE = (ok, fail) => `✅ Xabar yuborildi: <b>${ok}</b> ta.` + (fail ? `\n⚠️ Yetib bormadi: ${fail} ta (botni bloklagan yoki o'chirib yuborgan).` : "");
export const BROADCAST_MORE = (left) => `⏳ Yana ${left} ta foydalanuvchi qoldi. Davom ettirish uchun tugmani bosing.`;
export const BTN_CONTINUE = "▶️ Davom ettirish";
export const NO_USERS = `Hozircha foydalanuvchilar yo'q.`;

// Oddiy foydalanuvchi bot'ga xabar yozganda
export const ONLY_SITE = [
  `🎄 Bu bot faqat <b>Yangi yil tabrigi</b> saytini ochish uchun. Iltimos, bu yerga xabar yozmang 🙏`,
  ``,
  `✅ Xabaringiz adminga yuborildi.`,
].join("\n");
