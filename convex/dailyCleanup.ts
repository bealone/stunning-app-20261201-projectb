import { internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";

// مفتاح اليوم بتوقيت مصر — بنستخدمه عشان نعرف الطلب اتعمل أنهي يوم
function cairoDayKey(ms: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(ms));
}

// يوم شغل المناديب بيبدأ 2 صباحاً — أي طلب قبل 2 صباحاً بيتحسب على اليوم اللي فات
const COURIER_DAY_START_HOUR = 2;

function courierWorkDayKey(ms: number): string {
  return cairoDayKey(ms - COURIER_DAY_START_HOUR * 60 * 60 * 1000);
}

// بداية اليوم الحالي بتوقيت مصر (منتصف الليل) كوقت ميللي ثانية
function cairoStartOfToday(): number {
  const todayKey = cairoDayKey(Date.now());
  let guess = Date.now();
  // نرجع بالورا ساعة ساعة لحد ما اليوم يتغير
  for (let i = 0; i < 48; i++) {
    const candidate = guess - 60 * 60 * 1000;
    if (cairoDayKey(candidate) !== todayKey) {
      return candidate + 60 * 60 * 1000;
    }
    guess = candidate;
  }
  return Date.now();
}

// ===== تنظيف طلبات المناديب =====
// القاعدة (طلب مروان):
// أي طلب فات عليه يوم كامل عند المندوب — حتى لو لسه ما اتسلّمش — بيتمسح من شاشته
// نهائياً بعد الساعة 2 صباحاً. وأي طلب «جاري التوصيل» من تاريخ قبل النهاردة
// بيتمسح خالص من عند المناديب.
//
// بنسجّل وقت الإخفاء على الطلب نفسه (hiddenForCourierAt) بدل ما نحذف البيانات،
// عشان الحسابات والتقارير تفضل سليمة عند الإدارة.
export const hideFinishedOrdersForCouriers = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const startOfToday = cairoStartOfToday();
    const todayKey = courierWorkDayKey(now);

    let hidden = 0;

    // 1) الطلبات المسلّمة واللي المندوب وصل عند العميل — بتختفي من شاشته
    for (const status of ["تم التسليم", "وصل المندوب"] as const) {
      const rows = await ctx.db
        .query("orders")
        .withIndex("by_status", (q) => q.eq("status", status))
        .take(500);

      for (const o of rows) {
        if (o.hiddenForCourierAt) continue;
        const finishedAt = o.deliveredAt ?? o.confirmedAt ?? o.createdAt;
        if (finishedAt < startOfToday) {
          await ctx.db.patch(o._id, { hiddenForCourierAt: now });
          hidden++;
        }
      }
    }

    // 2) أي طلب لسه شغال (جاري التوصيل / تم التجهيز / بانتظار قبول المندوب)
    //    واتعمل في يوم قبل النهاردة — بيتمسح خالص من عند المناديب
    for (const status of [
      "جاري التوصيل",
      "تم التجهيز",
      "بانتظار قبول المندوب",
    ] as const) {
      const rows = await ctx.db
        .query("orders")
        .withIndex("by_status", (q) => q.eq("status", status))
        .take(500);

      for (const o of rows) {
        if (o.hiddenForCourierAt) continue;
        if (courierWorkDayKey(o.createdAt) !== todayKey) {
          await ctx.db.patch(o._id, { hiddenForCourierAt: now });
          hidden++;
        }
      }
    }

    return { hidden };
  },
});

// ===== مسح نهائي للطلبات القديمة =====
// القاعدة (طلب مروان): مفيش طلبات قديمة تتخزن — النهاردة وأمس بس.
// أي طلب أقدم من بداية يوم أمس بيتمسح نهائياً من قاعدة البيانات مع رسايله،
// عشان استهلاك البيانات يفضل أقل ما يمكن.
// بنلف على دفعات صغيرة كل ساعة عشان العملية متتجاوزش حد الوقت.
export const purgeOldOrders = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    // بداية يوم أمس بتوقيت مصر (11 صباحاً = بداية يوم العمل)
    const startOfToday = cairoStartOfToday();
    const cutoff = startOfToday - 13 * 60 * 60 * 1000;

    // بنمسح كل الطلبات القديمة — حتى المسلّمة والملغية — عشان مفيش بيانات قديمة تتخزن
    const statuses = [
      "بانتظار مندوب",
      "بانتظار قبول المندوب",
      "تم التجهيز",
      "جاري التوصيل",
      "وصل المندوب",
      "تم التسليم",
      "ملغي",
    ];

    let deleted = 0;
    const LIMIT = 300;

    for (const st of statuses) {
      if (deleted >= LIMIT) break;
      // بنقرا من الأقدم — الطلبات القديمة بتتجمع في أول الفهرس
      const rows = await ctx.db
        .query("orders")
        .withIndex("by_status", (q) => q.eq("status", st))
        .order("asc")
        .take(400);

      for (const o of rows) {
        if (deleted >= LIMIT) break;
        if (o.createdAt >= cutoff) break;
        // نحذف رسايل الطلب الأول عشان ميفضلش بيانات معلّقة
        const msgs = await ctx.db
          .query("messages")
          .withIndex("by_order", (q) => q.eq("orderId", o._id))
          .take(200);
        for (const m of msgs) await ctx.db.delete(m._id);
        await ctx.db.delete(o._id);
        deleted++;
      }
    }

    return { deleted, at: now };
  },
});

// مسح كل الطلبات الأقدم من أمس نهائياً — بنلف على دفعات لحد ما ميفضلش ولا طلب
// (بنستخدمها من لوحة التحكم بزرار واحد، وكمان كل ساعة تلقائياً)
export const purgeAllOldOrders = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const startOfToday = cairoStartOfToday();
    const cutoff = startOfToday - 13 * 60 * 60 * 1000;

    const statuses = [
      "بانتظار مندوب",
      "بانتظار قبول المندوب",
      "تم التجهيز",
      "جاري التوصيل",
      "وصل المندوب",
      "تم التسليم",
      "ملغي",
    ];

    let deleted = 0;
    const LIMIT = 400;

    // بنلف على كل الحالات لحد ما ميفضلش ولا طلب قديم خالص
    // (مش بنقف عند أول دفعة — عشان الطلبات القديمة تتمسح كلها في نفس الدورة)
    for (let round = 0; round < 20; round++) {
      let deletedThisRound = 0;
      for (const st of statuses) {
        const rows = await ctx.db
          .query("orders")
          .withIndex("by_status", (q) => q.eq("status", st))
          .order("asc")
          .take(500);

        for (const o of rows) {
          if (o.createdAt >= cutoff) break;
          const msgs = await ctx.db
            .query("messages")
            .withIndex("by_order", (q) => q.eq("orderId", o._id))
            .take(200);
          for (const m of msgs) await ctx.db.delete(m._id);
          await ctx.db.delete(o._id);
          deleted++;
          deletedThisRound++;
          if (deletedThisRound >= LIMIT) break;
        }
        if (deletedThisRound >= LIMIT) break;
      }
      if (deletedThisRound === 0) break;
    }

    return { deleted, at: now };
  },
});

// جدولة التنظيف اليومي الساعة 2 صباحاً بتوقيت مصر.
// بنحسب كام مللي ثانية باقية لحد 2 صباحاً، وبعدها بنعيد الجدولة كل يوم تاني —
// كده التنظيف بيحصل تلقائياً من غير أي تدخل.
export const scheduleDailyCleanup = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();

    // نحسب الساعة الحالية بتوقيت مصر
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Cairo",
      hour: "numeric",
      minute: "numeric",
      hour12: false,
    }).formatToParts(new Date(now));
    const hour =
      parseInt(parts.find((p) => p.type === "hour")?.value ?? "0", 10) % 24;
    const minute = parseInt(
      parts.find((p) => p.type === "minute")?.value ?? "0",
      10,
    );

    // الدقايق الباقية لحد 2:00 صباحاً
    const minutesNow = hour * 60 + minute;
    const target = 2 * 60;
    let waitMinutes = target - minutesNow;
    if (waitMinutes <= 0) waitMinutes += 24 * 60;

    const waitMs = waitMinutes * 60 * 1000;

    await ctx.scheduler.runAfter(
      waitMs,
      internal.dailyCleanup.hideFinishedOrdersForCouriers,
      {},
    );
    // نعيد جدولة نفسها لبكرة
    await ctx.scheduler.runAfter(
      waitMs + 60 * 1000,
      internal.dailyCleanup.scheduleDailyCleanup,
      {},
    );

    return { waitMinutes };
  },
});
