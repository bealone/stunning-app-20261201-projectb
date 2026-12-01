import { mutation } from "./_generated/server";

// تصحيح صيغة رقم الهاتف إلى الصيغة الدولية (E.164) التي يتطلبها Twilio وواتساب
// يتعامل مع كل الحالات الشائعة في مصر:
// - "01012345678" (صفر في البداية) → "+201012345678"
// - "201012345678" (كود مصر من غير +) → "+201012345678"
// - "1012345678" (من غير صفر) → "+201012345678"
// - "+201012345678" (صحيح بالفعل) → يبقى كما هو
// - "010 1234 5678" (مسافات) → "+201012345678"
// - "010-1234-5678" (شرطات) → "+201012345678"
export function normalizePhone(phone: string): string {
  if (!phone) return "";
  let p = phone.trim();

  // لو الرقم مكتوب بصيغة علمية (1.00123E+10) نصلحه الأول
  if (/^\d+(\.\d+)?[eE]\+?\d+$/.test(p)) {
    const num = Number(p);
    if (Number.isFinite(num)) p = String(Math.round(num));
  }

  // إزالة أي مسافات أو شرطات أو أقواس أو نقاط
  p = p.replace(/[\s\-().]/g, "");
  if (!p) return "";

  // 00 في البداية = كود دولي
  if (p.startsWith("00")) p = p.slice(2);

  const hasPlus = p.startsWith("+");
  let digits = p.replace(/\D/g, "");
  if (!digits) return "";

  // أرقام دولية معروفة (زي التشيك +420) — بنسيبها زي ما هي
  // عشان منضيفش عليها كود مصر بالغلط
  //
  // مهم: الأرقام المصرية المحلية بتبدأ بـ 01 (010/011/012/015) وطولها 11 رقم.
  // لازم نتأكد إن الرقم مش مصري محلي قبل ما نعتبره أجنبي — لأن "1" موجودة في
  // قائمة الأكواد، وكانت بتحوّل 01012345678 إلى +1012345678 (رقم غلط تماماً)
  // وده كان سبب إن مكالمات المناديب بتفصل فوراً.
  const isEgyptianLocal =
    digits.startsWith("01") && digits.length === 11;
  const KNOWN_CC = [
    "420", "421", "966", "971", "965", "974", "973", "968", "962", "961",
    "964", "963", "967", "218", "216", "213", "212", "249", "44", "49",
    "33", "39", "90", "1", "7", "380", "48", "40", "30", "31", "32",
    "34", "43", "41", "46", "47", "45", "92", "91", "60", "62", "86",
    "375", "995", "374", "994", "998", "77",
  ];
  const isForeign =
    !isEgyptianLocal &&
    KNOWN_CC.some(
      (cc) => digits.startsWith(cc) && digits.length >= cc.length + 6,
    );
  if (isForeign) return "+" + digits;

  // صفر زيادة بعد كود مصر (+2001012345678 → +201012345678)
  if (digits.startsWith("200") && digits.length > 12) {
    digits = "20" + digits.slice(3);
  }

  // رقم مصري محلي يبدأ بصفر (01012345678 → 201012345678)
  if (digits.startsWith("0")) {
    digits = "20" + digits.slice(1);
  } else if (!hasPlus && digits.length === 10 && digits.startsWith("1")) {
    // رقم مصري من غير صفر (1012345678 → 201012345678)
    digits = "20" + digits;
  }

  // أرقام مصرية فيها أرقام زيادة بعد كود الدولة
  if (digits.startsWith("20") && digits.length > 12) {
    digits = digits.slice(0, 12);
  }

  // رقم مصري لازم يكون 20 + 10 أرقام (12 رقم إجمالاً) — أي طول تاني غلط
  if (digits.startsWith("20") && digits.length !== 12) {
    return "";
  }

  return "+" + digits;
}

// تحديث شامل لكل أرقام الهواتف في الموقع إلى الصيغة الدولية الصحيحة
// يصحح: أرقام المستخدمين، أرقام المناديب، وأرقام الطلبات (العميل والمندوب)
export const normalizeAllPhones = mutation({
  args: {},
  handler: async (ctx) => {
    let usersFixed = 0;
    let couriersFixed = 0;
    let ordersFixed = 0;

    // 1) تصحيح أرقام المستخدمين — على دفعات (مش كل المستخدمين مرة واحدة)
    const users = await ctx.db.query("users").take(500);
    for (const u of users) {
      if (u.phone) {
        const fixed = normalizePhone(u.phone);
        if (fixed && fixed !== u.phone) {
          await ctx.db.patch(u._id, { phone: fixed });
          usersFixed++;
        }
      }
    }

    // 2) تصحيح أرقام المناديب
    const couriers = await ctx.db.query("couriers").take(200);
    for (const c of couriers) {
      if (c.phone) {
        const fixed = normalizePhone(c.phone);
        if (fixed && fixed !== c.phone) {
          await ctx.db.patch(c._id, { phone: fixed });
          couriersFixed++;
        }
      }
    }

    // 3) تصحيح أرقام الطلبات (العميل والمندوب) — آخر 300 طلب بس
    const orders = await ctx.db.query("orders").order("desc").take(300);
    for (const o of orders) {
      const patch: { customerPhone?: string; courierPhone?: string } = {};
      if (o.customerPhone) {
        const fixed = normalizePhone(o.customerPhone);
        if (fixed && fixed !== o.customerPhone) patch.customerPhone = fixed;
      }
      if (o.courierPhone) {
        const fixed = normalizePhone(o.courierPhone);
        if (fixed && fixed !== o.courierPhone) patch.courierPhone = fixed;
      }
      if (Object.keys(patch).length > 0) {
        await ctx.db.patch(o._id, patch);
        ordersFixed++;
      }
    }

    return {
      usersFixed,
      couriersFixed,
      ordersFixed,
      total: usersFixed + couriersFixed + ordersFixed,
    };
  },
});
