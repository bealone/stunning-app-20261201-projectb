// أدوات واتساب: تحويل أي رقم هاتف لصيغة دولية صحيحة وبناء رابط المحادثة
// واتساب لا يفتح المحادثة إلا لو الرقم بالكود الدولي بدون + وبدون أصفار زيادة
// مثال: 01012345678 → 201012345678

// كود الدولة الافتراضي (مصر)
const DEFAULT_CC = "20";

// هل الرقم بصيغة علمية؟ (1.00123E+10)
function isScientific(raw: string): boolean {
  return /^\d+(\.\d+)?[eE]\+?\d+$/.test(raw.trim());
}

// تحويل أي رقم إلى أرقام فقط بصيغة واتساب الدولية
export function waNumber(phone: string | undefined | null): string {
  let raw = String(phone ?? "").trim();
  if (!raw) return "";

  // الأرقام المكتوبة بصيغة علمية (جاية من إكسيل) نصلحها الأول
  if (isScientific(raw)) {
    const num = Number(raw);
    if (Number.isFinite(num)) raw = String(Math.round(num));
  }

  let digits = raw.replace(/\D/g, "");
  if (!digits) return "";

  // 00 في البداية = كود دولي (00201012345678 → 201012345678)
  if (digits.startsWith("00")) digits = digits.slice(2);

  // أرقام دولية معروفة (زي التشيك +420) — بنسيبها زي ما هي
  // عشان منضيفش عليها كود مصر بالغلط
  const KNOWN_CC = [
    "420", "421", "966", "971", "965", "974", "973", "968", "962", "961",
    "964", "963", "967", "218", "216", "213", "212", "249", "44", "49",
    "33", "39", "90", "1", "7", "380", "48", "40", "30", "31", "32",
    "34", "43", "41", "46", "47", "45", "92", "91", "60", "62", "86",
    "375", "995", "374", "994", "998", "77",
  ];
  const isForeign = KNOWN_CC.some(
    (cc) => digits.startsWith(cc) && digits.length >= cc.length + 6,
  );
  if (isForeign) return digits;

  // صفر زيادة بعد كود مصر (2001012345678 → 201012345678)
  if (digits.startsWith("200") && digits.length > 12) {
    digits = "20" + digits.slice(3);
  }

  // رقم مصري محلي يبدأ بصفر (01012345678 → 201012345678)
  if (digits.startsWith("0")) {
    digits = DEFAULT_CC + digits.slice(1);
  } else if (digits.length === 10 && digits.startsWith("1")) {
    // رقم مصري من غير صفر (1012345678 → 201012345678)
    digits = DEFAULT_CC + digits;
  }

  // أرقام مصرية فيها أرقام زيادة بعد كود الدولة (2011111111111 → 201111111111)
  if (digits.startsWith("20") && digits.length > 12) {
    digits = digits.slice(0, 12);
  }

  return digits;
}

// هل الرقم صالح لفتح محادثة واتساب؟
export function isValidWaNumber(phone: string | undefined | null): boolean {
  const n = waNumber(phone);
  return n.length >= 10 && n.length <= 15;
}

// رابط محادثة واتساب مباشر (يفتح المحادثة فوراً)
export function waLink(phone: string, message?: string): string {
  const digits = waNumber(phone);
  const base = `https://wa.me/${digits}`;
  if (message) return `${base}?text=${encodeURIComponent(message)}`;
  return base;
}

// رقم دعم بيرجو على واتساب (بصيغة دولية بدون +)
export const SUPPORT_WA_NUMBER = "33772154854";

// رابط التواصل مع الدعم على واتساب — بيفتح محادثة جاهزة برسالة
export function supportWaLink(message?: string): string {
  return waLink(SUPPORT_WA_NUMBER, message);
}

// رابط إرسال رسالة ترحيب لعميل
export function waSendLink(customerPhone: string, message: string): string {
  return waLink(customerPhone, message);
}

// توليد نص الرسالة النهائي باستبدال المتغيرات
export function buildWelcomeText(
  template: string,
  name: string,
  username: string,
  password: string,
  videoUrl: string,
): string {
  return template
    .replace(/\{name\}/g, name)
    .replace(/\{username\}/g, username)
    .replace(/\{password\}/g, password)
    .replace(/\{video\}/g, videoUrl);
}

// الرسالة الافتراضية لو الأدمن لسه محفظش رسالة
export const DEFAULT_WELCOME_MESSAGE =
  "أهلاً {name}\n\nأهلاً بيك في بيرجو! دي بيانات الدخول لحسابك:\n\nاسم المستخدم: {username}\nكلمة المرور: {password}\n\nشاهد فيديو شرح الموقع: {video}";
