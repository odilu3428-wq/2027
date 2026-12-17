# Yangi yil 2027 sayti

Vite + Three.js, backend yo'q. Faqat tomosha uchun: sahifani pastga surganda kinodek davom etadigan Yangi yil hikoyasi.
Hech qanday forma yoki ma'lumot kiritish yo'q.

## Hikoya

1. Koinot: "2027 / Pastga suring". Qor bobo chanasida yonimizdan uchib o'tadi va qo'l silkitadi.
2. Yer shari yaqinlashadi, bulutlar orasidan o'tib, osmondan Toshkentdagi archa oldiga tushamiz.
3. Qor bobo (ko'k po'stin, oq soqol, sehrli hassa) qizil chanada 4 bug'u bilan archa yoniga qo'nadi.
4. Kamera archa atrofida bitta sekin, to'liq aylanadi (eng tezi bilan ham kamida 15 soniya).
5. 34 ta elf (Qor boboning yordamchilari) to'da-to'da bo'lib har tomondan, tomoshabin tomondan ham, archa atrofiga
   yugurib keladi. Har birining o'z kiyimi, sochi, shapkasi va bo'yi bor; ba'zilari sovg'a yoki fonus ko'tarib keladi.
   Yetib kelgach kameraga qarab ko'z qisadi, qo'l silkitadi.
6. Hamma elf yetib kelgach: Qor bobo hassasini ko'taradi, qo'ng'iroqlar jaranglaydi, elflar sakrab xursand bo'ladi,
   bug'ular osmonga ko'tariladi, kamera ham haqiqatan osmonga ko'tariladi.
7. Shimol yog'dusi, 3-2-1 va "2027 Yangi yil muborak!": ekranga urilib portlaydigan ko'p salyut.

- Qor doim yog'adi. Orqaga sursangiz hikoya ham silliq orqaga qaytadi, final darhol to'xtaydi.
- Sahifa yangilansa, har doim boshidan (koinotdan) boshlanadi.
- Kuchsiz qurilmada sifat avtomatik pasayadi. WebGL umuman bo'lmasa, qora ekran o'rniga oddiy tabrik va qor ko'rsatiladi.

## Musiqa

Qo'shiq kirish ekranisiz: brauzer ruxsat bersa darhol, aks holda ekranga birinchi teginishda o'zi boshlanadi va o'chmaydi.
Sahifada muallif yozuvi ko'rsatilmaydi, shu yerda va `index.html` izohida saqlanadi:

- "Jingle Bells" — ChristmasSongs, CC0 (OpenGameArt)
- "Jingle Bells (Calm)" — Kevin MacLeod (incompetech.com), CC BY 4.0

O'z qo'shig'ingizni qo'ymoqchi bo'lsangiz, uni `public/music.mp3` nomi bilan qo'shing (huquqi sizda bo'lgan qo'shiq bo'lsin):
u birinchi navbatda chalinadi. Fayl bo'lmasa, sahifadan o'zi olib tashlanadi (keraksiz 404 xato chiqmaydi).

## Ishga tushirish (Node 22 tavsiya etiladi)

```
npm install
npm run dev       # http://localhost:5173 da jonli ko'rish
npm run build     # tayyor sayt dist/ papkasiga yig'iladi
npm run preview   # dist'ni tekshirish
```

Yaqin kadr studiyalari (faqat `npm run dev` da): `/dev/studio.html?view=team|qbfront|face|deerside|front|back|space` —
Qor bobo jamoasi, `/dev/elves.html?view=row|one|face|side|back|walk|run|crowd|cheer&i=2&anim=1` — elflar.

Sinov yig'masi: `npx vite build --mode qa --outDir dist-qa`. Unda `window.__yy.s` orqali hikoya holatini o'qish mumkin,
`?dtcap=0.15` esa sekin (dasturiy) GPU'da vaqtni tezlashtiradi, `&fixq` sifatni avtomatik pasaytirmaydi (skrinshotlar uchun). Oddiy `npm run build` da bular yo'q.

## Loyiha tuzilishi

```
index.html              sahifa (Vite kirish nuqtasi)
src/boot.js             kirish: sahifani boshidan ochadi, WebGL2 bo'lmasa oddiy tabrikni ko'rsatadi, keyin sahnani yuklaydi
src/main.js             sahna, hikoya, kamera yo'li, salyut, asosiy sikl
src/style.css           matnlar va qatlamlar uslubi
src/core/               env.js (qurilma), math.js (shovqin, yumshatish), textures.js
src/world/              terrain.js (yer yuzasi), earth.js (Yer shari)
src/characters/         sleighTeam.js (Qor bobo, chana, bug'ular), elf.js (elf andozasi), elfCrowd.js (34 ta elf, animatsiya)
dev/                    yaqin kadr studiyalari (faqat npm run dev): studio.html — Qor bobo jamoasi, elves.html — elflar
src/shaders/film.js     kino effekti
src/audio/music.js      musiqa va ovoz effektlari
public/textures, hdri   Yer teksturalari va HDR yoritish (o'zgarmasdan ko'chiriladi)
```

## Netlify'ga joylash

1. GitHub orqali (tavsiya): Netlify → Add new project → Import an existing project → GitHub → shu repo. Sozlamalar
   `netlify.toml` dan o'zi olinadi (build: `npm run build`, publish: `dist`). Har push'dan keyin sayt o'zi yangilanadi.
2. Qo'lda: `npm run build` qiling (yoki tayyor arxivni oching) va `dist` papkasini Netlify'dagi Deploys sahifasiga sudrab tashlang.

## Grafika manbalari

- Yer teksturalari (`public/textures/earth_*`): NASA Blue Marble / Black Marble asosida (jamoat mulki), three.js misollaridan olingan.
- HDR yoritish (`public/hdri/night.exr`, `public/hdri/studio.exr`): Poly Haven, CC0 (pmndrs/assets orqali).
