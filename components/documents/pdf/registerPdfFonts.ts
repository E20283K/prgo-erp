import { Font } from "@react-pdf/renderer";

// Lotin, o'zbek va kirill harflarini qamrab oluvchi lokal shrift.
// Modul bir marta yuklanadi, shuning uchun ro'yxatdan o'tkazish takrorlanmaydi.
Font.register({
  family: "Roboto",
  fonts: [
    { src: "/fonts/Roboto-Regular.ttf", fontWeight: "normal" },
    { src: "/fonts/Roboto-Bold.ttf", fontWeight: "bold" },
  ],
});
// So'zlarni bo'g'inlarga bo'lmaslik
Font.registerHyphenationCallback((word) => [word]);
