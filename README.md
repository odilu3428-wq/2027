# Yangi yil 2027: tabrik sayti + Telegram bot

Bitta Netlify loyihasi (2027-1yud.netlify.app):

- **Bosh sahifa** — 3D tabrik sayti (`sayt/` papkasi, Vite + Three.js). Yangi yil kirgunicha (1-yanvar 00:00, Toshkent vaqti) teskari sanoq ko'rsatadi; oldindan ko'rish uchun manzil oxiriga `?ochish` qo'shing.
- **Telegram bot** — `netlify/functions/` (webhook `/api/bot`), matnlar `src/texts.mjs` da.
- **Bot holati** — `/holat/` sahifasi.

`main` ga har push'da Netlify o'zi yig'adi va chiqaradi. Bot tokeni faqat Netlify sozlamalarida (`BOT_TOKEN`), kodga yozilmaydi.

Tekshirish: `npm test` (bot), `npm --prefix sayt run build` (sayt).
