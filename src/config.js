/* ============================================================================
   ⚠️  الملف الوحيد اللي المفروض تعدّل فيه  ⚠️

   حط هنا بيانات مشروع Supabase بتاعك.
   بتجيبهم من: supabase.com → مشروعك → Project Settings → API

   1) Project URL        →  حطها في SUPABASE_URL  (شكلها: https://xxxxx.supabase.co)
   2) anon public key    →  حطها في SUPABASE_ANON (نص طويل بيبدأ بـ eyJ...)

   المفتاحين دول مخصصين للاستخدام في المتصفح ومش أسرار.
   ممنوع تحط هنا "service_role key" — دي سر ومينفعش تتحط في الصفحة.

   بعد ما تعدّل: احفظ الملف ده، وارفعه مع index.html على نفس الاستضافة.
   مفيش حاجة تتعمل build تاني.
   ============================================================================ */

window.WC_CONFIG = {
  SUPABASE_URL: 'https://YOUR-PROJECT.supabase.co',
  SUPABASE_ANON: 'YOUR-ANON-PUBLIC-KEY'
};
