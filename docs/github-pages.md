# نشر بوابة المعلمين عبر GitHub Pages

يُبنى الموقع لمسار المستودع `BNDR` باستخدام `pnpm build:github-pages`. ينتج الأمر ملفات ثابتة في `dist/` مع `base` يساوي `/BNDR/`، ويُبقي `pnpm build` ومعاينة Webdev على الجذر المعتاد. يُنشر محتوى `dist/` فقط إلى جذر فرع `gh-pages`، ثم يُختار `gh-pages` و`/(root)` في إعدادات Pages بالمستودع. رابط الموقع المتوقع هو `https://alkleej.github.io/BNDR/`.

لأن GitHub Pages يستضيف ملفات ثابتة، لا يرث تلقائيًا متغيرات البيئة المحفوظة في إعدادات Webdev. يجب توفير `VITE_SUPABASE_URL` و`VITE_SUPABASE_PUBLISHABLE_KEY` أثناء البناء. المفتاح `publishable` مخصص للواجهة ويظهر في حزمة JavaScript العامة؛ لا تستخدم `service_role` أو كلمات مرور في البناء. إذا كانت القيم غائبة أو غير صالحة، ستظل الواجهة ظاهرة مع تنبيه، لكن تسجيل الدخول وميزات Supabase لن تعمل.

مصدر GitHub Pages يدعم النشر من أي فرع ومن مجلد الجذر أو `/docs`. بناءً على طلب المستخدم، أصبحت رؤية مستودع `BNDR` عامة؛ وهذا يجعل الشفرة المصدرية وملفات migrations والفروع والسجل مرئية للجميع. لا تضع بيانات حساسة أو مفاتيح سرية في المستودع أو فرع النشر. استخدم الواجهة قيمة Supabase العامة فقط، ولا تضع `service_role` مطلقًا في ملفات البناء.

النشر من مستودع عام متاح على GitHub Free وفق وثائق GitHub. بعد تفعيل عنوان Pages، يجب السماح بعنوان `https://alkleej.github.io/BNDR/` في إعدادات إعادة التوجيه لدى Supabase إذا كان تدفق استعادة كلمة المرور مطلوبًا. نشر الصفحة العامة لا يعني اكتمال اختبار عزل الأدوار أو ملفات Storage؛ تبقى هذه الاختبارات شرطًا قبل الاعتماد التشغيلي ببيانات حقيقية.

## مراجع GitHub الرسمية

- [اختيار مصدر النشر لموقع GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [واجهات REST لمواقع GitHub Pages](https://docs.github.com/en/rest/pages/pages)
