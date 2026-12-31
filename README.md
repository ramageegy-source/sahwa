# صَحْوَة

تطبيق ويب تقدمي (PWA) عربي يعمل دون اتصال، لإدارة يوم طبيب مقيم: مهام ونبطشيات وعادات ونوم وأهداف.
HTML وCSS وES Modules صافية، دون أدوات بناء ولا CDN ولا اعتماديات. الحالة: **المرحلة 1A**.

## النشر على GitHub Pages

من المستودع: Settings ← Pages ← Deploy from a branch ← الفرع `main` والمجلد `/docs`.
المنشور هو `docs/` فقط، فالاختبارات والأدوات لا تصل للمستخدم.

قبل نشر أي تعديل على `docs/` ارفع رقم الإصدار، وإلا لن يصل التحديث للأجهزة:

```bash
node tools/release.mjs 1a.2
```

## التشغيل والاختبار محليًا

```bash
node tools/serve.mjs
```

ثم افتح `http://localhost:8080/sahwa/` للتطبيق، و`http://localhost:8080/repo/tests/runner.html` لاختبارات IndexedDB والواجهة.

| الأمر | ماذا يختبر | يحتاج |
|---|---|---|
| `npm test` | منطق البيانات والدمج والحسابات وقواعد المشروع | Node 22 |
| `npm run test:browser` | صفحة `runner.html` في متصفح حقيقي | Playwright |
| `npm run test:e2e` | اختبارات القبول على مسار فرعي مثل Pages | Playwright |

## ملف البداية

```bash
node tools/make-seed.mjs private/plan.json private/seed-2027.json
```

شكل الخطة في `tests/fixtures/plan-sample.json`. المجلد `private/` مستثنى في `.gitignore`: **لا ترفع ملفات منه أبدًا**.
عند توليد نسخة أحدث من نفس الخطة زِد الحقل `rev`.

## قواعد لا تُكسر

- كل المسارات تبدأ بـ `./`.
- `docs/js/core/` منطق صافٍ لا يعرف DOM ولا IndexedDB، وكل قاعدة فيه لها اختبار.
- كل كتابة تمر من `data/repo.js`. لا أحد غيره يلمس IndexedDB.
- خطوات الترقية القديمة في `data/db.js` و`core/migrations.js` لا تُعدّل، تُضاف خطوة جديدة فقط.
- الكتابات الآلية (الترحيل) تُمرَّر بـ `auto: true` حتى لا تغلب قرار المستخدم عند الدمج.
- السلاسل والرصيد ونوع اليوم تُحسب ولا تُخزَّن.
- التخزين مشترك بين كل التطبيقات على نفس النطاق، فأسماء القاعدة والكاش تبدأ بـ `sahwa`.
