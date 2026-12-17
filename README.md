# Yangi yil 2027 tabrik boti (Telegram)

Odam botga **Start** (/start) bosganda:

1. chiroyli **2027** tabrik rasmi va uning ismi bilan iliq tabrik keladi;
2. so'ng qisqa yo'riqnoma: «🎄 Tabrikni ochish» tugmasini bosing, telefon ovozini baland qiling,
   musiqa uchun ekranga bir marta teging va tabrik chiqmaguncha ekranni tepaga suring;
3. tugma saytni (https://yangi-yil-2026-2027.netlify.app) Telegram ichida ochadi, «🌐 Brauzerda ochish» esa brauzerda.

Chat pastidagi menyu tugmasi («Tabrik 🎄») ham saytni ochadi. Boshqa har qanday xabarga bot qisqa eslatma va tugmalar bilan javob beradi.

Kod: [grammY](https://grammy.dev) + Netlify Functions (webhook). Server ijarasi kerak emas, Netlify bepul rejasi yetadi.

## Netlify'ga joylash (bir marta)

0. **Tokenni yangilang (tavsiya).** Token chatda ochiq yozilgan edi. @BotFather → `/revoke` → botni tanlang → yangi token keladi.
   Pastdagi 2-qadamda shu yangi tokenni ishlating.
1. Netlify → **Add new project** → **Import an existing project** → **GitHub** → shu reponi tanlang.
   Repo ro'yxatda ko'rinmasa: **Configure Netlify on GitHub** ni bosing va shu repoga ruxsat bering.
   Base directory, Build command va Publish directory'ga tegmang: hammasi `netlify.toml` dan o'zi olinadi.
2. Shu sahifada **Add environment variables** tugmasi bo'lsa, bosing: Key `BOT_TOKEN`, Value: BotFather bergan token.
   (Tugma ko'rinmasa, deploy'dan keyin pastdagi usul bilan qo'shasiz.)
3. **Deploy** tugmasini bosing. 1-2 daqiqada tayyor bo'ladi.
4. Deploy tugagach bot Telegram'da **o'zi sozlanadi** (webhook, tavsif, buyruqlar, menyu tugmasi).
   Tekshirish uchun loyiha manzilini oching (masalan `https://<loyiha-nomi>.netlify.app`):
   «✅ Bot ishlayapti!» chiqsa, Telegram'da botga /start yuboring.

Token deploy'dan oldin qo'shilmagan bo'lsa: **Project configuration → Environment variables → Add a variable** →
`BOT_TOKEN` qo'shing, so'ng **Deploys → Trigger deploy → Deploy project**.

Tokenni keyinroq almashtirsangiz ham shunday: `BOT_TOKEN` qiymatini yangilang va **Trigger deploy** qiling.

## Ixtiyoriy: bot rasmi

`botfather/` papkasida tayyor rasmlar bor:

- `avatar.jpg` — bot rasmi: @BotFather → `/setuserpic` → botni tanlang → rasmni yuboring.
- `tavsif-rasmi.jpg` (640×360) — bo'sh chatda tavsif ustida ko'rinadigan rasm:
  @BotFather → `/mybots` → botni tanlang → **Edit Bot** → **Edit Description Picture**.

## Matnni o'zgartirish

Barcha matnlar va sayt manzili [`src/texts.mjs`](src/texts.mjs) da. O'zgartirib GitHub'ga yuklasangiz, Netlify botni o'zi yangilaydi.
Tabrik rasmi: `public/tabrik-2027.jpg` (almashtirsangiz, `texts.mjs` dagi `IMAGE_VERSION` raqamini oshiring).

## Tuzilishi

```
netlify.toml                         Netlify sozlamasi (publish: public, build: npm test)
netlify/functions/bot.mjs            /api/bot: Telegram xabarlarni shu yerga yuboradi (webhook)
netlify/functions/setup.mjs          /api/setup: botni sozlaydi va holatini qaytaradi
netlify/functions/deploy-succeeded.mjs  har asosiy deploy'dan keyin botni o'zi sozlaydi
src/bot.mjs                          /start va boshqa xabarlarga javoblar
src/setup.mjs                        webhook, buyruqlar, tavsif, menyu tugmasi
src/texts.mjs                        barcha matnlar
public/index.html                    holat sahifasi (bot ishlayaptimi, xato bo'lsa nima qilish kerak)
public/tabrik-2027.jpg               tabrik rasmi
test/bot.test.mjs                    sinovlar: soxta Telegram server bilan (npm test)
```

## Xavfsizlik

- Token kodda yoki repoda **yo'q**, faqat Netlify'dagi `BOT_TOKEN` o'zgaruvchisida.
- Telegram har so'rovga tokendan hosil qilingan maxfiy kalitni qo'shadi; kalitsiz so'rovlar rad etiladi.
- Webhook faqat loyihaning asosiy manziliga o'rnatiladi (sinov nusxalari uni o'ziga tortib ololmaydi).

## Kompyuterda sinash

```
npm install
npm test
```

Sinovlar haqiqiy Telegram'ga ulanmaydi: soxta Telegram server ishga tushadi va bot unga xabar yuboradi.

> Netlify: fayllar papkasiz turgani uchun netlify.toml ularni build paytida papkalarga joylaydi.

