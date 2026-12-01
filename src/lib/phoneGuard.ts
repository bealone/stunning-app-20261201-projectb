// منع كتابة أرقام الموبايل في المحادثات
// القاعدة: أي 10 أو 11 رقم متتاليين (عربي أو إنجليزي) ممنوعين
// أقل من كده (8 أو 9 أرقام) مسموح عادي

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

// تحويل أي رقم عربي/فارسي لإنجليزي
export function toEnglishDigits(text: string): string {
  return text.replace(/[٠-٩۰-۹]/g, (ch) => {
    const ar = ARABIC_DIGITS.indexOf(ch);
    if (ar >= 0) return String(ar);
    const fa = PERSIAN_DIGITS.indexOf(ch);
    if (fa >= 0) return String(fa);
    return ch;
  });
}

// هل النص فيه 10 أو 11 رقم متتالي؟
// بنشيل الفواصل اللي ممكن الناس تستخدمها للتحايل (مسافات، شرطات، نقط، أقواس)
export function hasPhoneNumber(text: string): boolean {
  const normalized = toEnglishDigits(text).replace(/[\s\-_.()\u200c\u200f\u200e]/g, "");
  return /\d{10,}/.test(normalized);
}

// رسالة الخطأ الموحّدة
export const PHONE_BLOCKED_MESSAGE =
  "ممنوع كتابة أرقام موبايل في المحادثة — حفاظاً على خصوصيتك التواصل بيتم من خلال النظام فقط";
