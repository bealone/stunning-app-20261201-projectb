import { query, mutation, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { workDayKey } from "./callStats";
import { resolveCallPhones } from "./orders";

// ===== حماية رصيد المكالمات =====
// الهدف: منع المندوب من تكرار الاتصال بنفس العميل وأكل رصيد Twilio.
//
// القاعدة الأساسية (طلب مروان):
// كل عميل — المندوب يقدر يتصل بيه مرتين في اليوم بس (الرقم بيتحكم فيه الأدمن).
// مفيش أي مدة انتظار بين المكالمتين — العدد اليومي هو الحارس الوحيد.
//
// + الإدارة تقدر توقف مكالمات مندوب معيّن أو تزوّد حده الشخصي.

const DEFAULT_MAX_PER_CUSTOMER = 2;
// أقصى مدة للمكالمة بالدقايق — افتراضي 3 دقايق (طلب مروان)
const DEFAULT_MAX_CALL_MINUTES = 3;
const MIN_CALL_MINUTES = 1;
const MAX_CALL_MINUTES = 30;

// إعدادات الحماية — سجل واحد بس في الجدول
export const getSettings = query({
  args: {},
  handler: async (ctx) => {
    const row = await ctx.db.query("callGuardSettings").first();
    return {
      maxPerCustomerPerDay: row?.maxPerCustomerPerDay ?? DEFAULT_MAX_PER_CUSTOMER,
      maxCallMinutes: row?.maxCallMinutes ?? DEFAULT_MAX_CALL_MINUTES,
      enabled: row?.enabled ?? true,
    };
  },
});

// تعديل الإعدادات — الأدمن بس
export const updateSettings = mutation({
  args: {
    maxPerCustomerPerDay: v.number(),
    enabled: v.boolean(),
    maxCallMinutes: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    const maxPerCustomerPerDay = Math.max(
      1,
      Math.min(50, Math.round(args.maxPerCustomerPerDay)),
    );

    const row = await ctx.db.query("callGuardSettings").first();
    const maxCallMinutes =
      args.maxCallMinutes === undefined
        ? (row?.maxCallMinutes ?? DEFAULT_MAX_CALL_MINUTES)
        : Math.max(
            MIN_CALL_MINUTES,
            Math.min(MAX_CALL_MINUTES, Math.round(args.maxCallMinutes)),
          );

    if (row) {
      await ctx.db.patch(row._id, {
        maxPerCustomerPerDay,
        maxCallMinutes,
        enabled: args.enabled,
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.insert("callGuardSettings", {
        maxPerCustomerPerDay,
        maxCallMinutes,
        enabled: args.enabled,
        updatedAt: Date.now(),
      });
    }
    return { ok: true, maxCallMinutes };
  },
});

// فحص قبل المكالمة: هل مسموح للمندوب يتصل بالعميل ده دلوقتي؟
// بيرجّع مسموح/ممنوع + سبب المنع + عدد مكالمات النهاردة لنفس العميل
export const check = query({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId)
      return {
        allowed: false,
        reason: "signedOut" as const,
        used: 0,
        limit: 0,
        remaining: 0,
      };

    const order = await ctx.db.get(args.orderId);
    if (!order)
      return {
        allowed: false,
        reason: "noOrder" as const,
        used: 0,
        limit: 0,
        remaining: 0,
      };

    const settings = await ctx.db.query("callGuardSettings").first();
    const enabled = settings?.enabled ?? true;
    const globalLimit =
      settings?.maxPerCustomerPerDay ?? DEFAULT_MAX_PER_CUSTOMER;

    // 0) المكالمات متوقفة من الإدارة؟ (مفتاح إيقاف المكالمات في الموقع)
    const callSwitch = await ctx.db.query("callSwitch").first();
    if (callSwitch?.closed) {
      return {
        allowed: false,
        reason: "callsOff" as const,
        used: 0,
        limit: globalLimit,
        remaining: 0,
        message:
          (callSwitch.message ?? "").trim() ||
          "المكالمات داخل الموقع متوقفة مؤقتاً من الإدارة — استخدم الشات للتواصل.",
      };
    }

    if (!enabled) {
      return {
        allowed: true,
        reason: "ok" as const,
        used: 0,
        limit: globalLimit,
        remaining: globalLimit,
      };
    }

    const isCourier = order.courierId === userId;
    const isCustomer = order.customerId === userId;
    if (!isCourier && !isCustomer) {
      return {
        allowed: false,
        reason: "noOrder" as const,
        used: 0,
        limit: globalLimit,
        remaining: 0,
      };
    }

    // العميل كمان ليه نفس الحد — مكالمتين للمندوب في اليوم بس
    // (طلب مروان: العميل يشوف من أول اتصال إن ليه مكالمتين بس)
    if (isCustomer) {
      const dayC = workDayKey();
      const dailyC = await ctx.db
        .query("callDaily")
        .withIndex("by_day_and_courier", (q) =>
          q.eq("day", dayC).eq("courierId", userId),
        )
        .first();
      // نفس رقم المندوب اللي المكالمة بتستخدمه فعلاً
      const callDataC = await resolveCallPhones(ctx, args.orderId);
      const phoneC: string = callDataC?.courierPhone ?? order.courierPhone ?? "";
      const usedC =
        dailyC?.customers.find((c) => c.phone === phoneC)?.count ?? 0;
      const remainingC = Math.max(0, globalLimit - usedC);
      if (usedC >= globalLimit) {
        return {
          allowed: false,
          reason: "customerLimit" as const,
          used: usedC,
          limit: globalLimit,
          remaining: 0,
        };
      }
      return {
        allowed: true,
        reason: "ok" as const,
        used: usedC,
        limit: globalLimit,
        remaining: remainingC,
      };
    }

    // 1) المندوب موقوف من الإدارة؟
    const courier = await ctx.db
      .query("couriers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (courier?.callsBlocked) {
      return {
        allowed: false,
        reason: "blocked" as const,
        used: 0,
        limit: globalLimit,
        remaining: 0,
      };
    }

    // 2) عدد مكالمات النهاردة لنفس العميل
    const limit = courier?.dailyCallLimit ?? globalLimit;
    const day = workDayKey();
    const daily = await ctx.db
      .query("callDaily")
      .withIndex("by_day_and_courier", (q) =>
        q.eq("day", day).eq("courierId", userId),
      )
      .first();

    const phone = order.customerPhone ?? "";
    const used =
      daily?.customers.find((c) => c.phone === phone)?.count ?? 0;
    const remaining = Math.max(0, limit - used);

    if (used >= limit) {
      return {
        allowed: false,
        reason: "customerLimit" as const,
        used,
        limit,
        remaining: 0,
      };
    }

    return { allowed: true, reason: "ok" as const, used, limit, remaining };
  },
});

// حجز مكالمة قبل طلب Twilio — بيسجّل العدد فوراً ويرجّع مسموح/ممنوع
// الفحص والحجز في نفس العملية عشان مفيش مكالمتين يعدّوا مع بعض
// (ده اللي كان بيخلي مندوب يعمل 8 مكالمات والحد 2)
export const reserve = mutation({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return { allowed: false, reason: "signedOut" as const };

    const order = await ctx.db.get(args.orderId);
    if (!order) return { allowed: false, reason: "noOrder" as const };

    const settings = await ctx.db.query("callGuardSettings").first();
    const enabled = settings?.enabled ?? true;
    const globalLimit =
      settings?.maxPerCustomerPerDay ?? DEFAULT_MAX_PER_CUSTOMER;

    const callSwitch = await ctx.db.query("callSwitch").first();
    if (callSwitch?.closed) {
      return {
        allowed: false,
        reason: "callsOff" as const,
        message:
          (callSwitch.message ?? "").trim() ||
          "المكالمات داخل الموقع متوقفة مؤقتاً من الإدارة — استخدم الشات للتواصل.",
      };
    }

    const isCourier = order.courierId === userId;
    const isCustomer = order.customerId === userId;
    if (!isCourier && !isCustomer) {
      return { allowed: false, reason: "noOrder" as const };
    }

    // المندوب موقوف من الإدارة؟
    if (isCourier) {
      const courier = await ctx.db
        .query("couriers")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();
      if (courier?.callsBlocked) {
        return { allowed: false, reason: "blocked" as const };
      }
    }

    // الطرف اللي بيتصل: المندوب أو العميل — كل واحد ليه عدّاده
    // مهم: بنستخدم نفس الأرقام اللي المكالمة نفسها بتستخدمها (getForCall)
    // عشان العدّاد يتحسب على نفس الرقم اللي المكالمة بتخرج له فعلاً
    const callData = await resolveCallPhones(ctx, args.orderId);
    const customerPhone: string =
      callData?.customerPhone ?? order.customerPhone ?? "";
    const courierPhone: string =
      callData?.courierPhone ?? order.courierPhone ?? "";

    const callerPhone: string = isCustomer ? customerPhone : courierPhone;
    const otherPhone: string = isCustomer ? courierPhone : customerPhone;
    const callerName = isCustomer ? "عميل بيرجو" : "مندوب بيرجو";
    const otherName = isCustomer ? "مندوب بيرجو" : "عميل بيرجو";

    const day = workDayKey();
    const daily = await ctx.db
      .query("callDaily")
      .withIndex("by_day_and_courier", (q) =>
        q.eq("day", day).eq("courierId", userId),
      )
      .first();

    const used =
      daily?.customers.find((c) => c.phone === (otherPhone ?? ""))?.count ?? 0;

    // الحد الشخصي للمندوب لو الإدارة ظبطته
    let limit = globalLimit;
    if (isCourier) {
      const courier = await ctx.db
        .query("couriers")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();
      limit = courier?.dailyCallLimit ?? globalLimit;
    }

    if (enabled && used >= limit) {
      return {
        allowed: false,
        reason: "customerLimit" as const,
        used,
        limit,
        remaining: 0,
      };
    }

    // الحجز: بنزوّد العدد دلوقتي قبل ما نطلب Twilio
    const now = Date.now();
    if (!daily) {
      await ctx.db.insert("callDaily", {
        day,
        courierId: userId,
        courierName: callerName,
        courierPhone: callerPhone ?? "",
        total: 1,
        customers: [
          {
            phone: otherPhone ?? "",
            name: otherName,
            count: 1,
            times: [now],
          },
        ],
        lastAt: now,
      });
    } else {
      const customers = daily.customers.map((c) => ({
        ...c,
        times: [...(c.times ?? [])],
      }));
      const found = customers.find((c) => c.phone === (otherPhone ?? ""));
      if (found) {
        found.count += 1;
        found.times.push(now);
      } else {
        customers.push({
          phone: otherPhone ?? "",
          name: otherName,
          count: 1,
          times: [now],
        });
      }
      await ctx.db.patch(daily._id, {
        total: daily.total + 1,
        customers,
        lastAt: now,
        courierName: callerName,
        courierPhone: callerPhone ?? "",
      });
    }

    return {
      allowed: true,
      reason: "ok" as const,
      used: used + 1,
      limit,
      remaining: Math.max(0, limit - (used + 1)),
    };
  },
});

// تراجع عن الحجز لو Twilio رفض المكالمة — عشان الرقم ميتاكلش من غير مكالمة
export const release = internalMutation({
  args: { orderId: v.id("orders"), callerId: v.id("users") },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);
    if (!order) return;

    const isCustomer = order.customerId === args.callerId;
    const callData = await resolveCallPhones(ctx, args.orderId);
    const customerPhone: string =
      callData?.customerPhone ?? order.customerPhone ?? "";
    const courierPhone: string =
      callData?.courierPhone ?? order.courierPhone ?? "";
    const otherPhone: string = isCustomer ? courierPhone : customerPhone;

    const day = workDayKey();
    const daily = await ctx.db
      .query("callDaily")
      .withIndex("by_day_and_courier", (q) =>
        q.eq("day", day).eq("courierId", args.callerId),
      )
      .first();
    if (!daily) return;

    const customers = daily.customers.map((c) => ({
      ...c,
      times: [...(c.times ?? [])],
    }));
    const found = customers.find((c) => c.phone === (otherPhone ?? ""));
    if (!found) return;

    found.count = Math.max(0, found.count - 1);
    found.times.pop();

    await ctx.db.patch(daily._id, {
      total: Math.max(0, daily.total - 1),
      customers: customers.filter((c) => c.count > 0),
    });
  },
});

// تسجيل مكالمة ناجحة — بيتنادى من داخل بدء المكالمة
export const logCall = internalMutation({
  args: {
    orderId: v.id("orders"),
    courierId: v.id("users"),
    customerPhone: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("callLog", {
      orderId: args.orderId,
      courierId: args.courierId,
      customerPhone: args.customerPhone,
      at: Date.now(),
    });
  },
});

// مسح سجل المكالمات القديم (أقدم من يوم) — بيتنادى كل ساعة
export const cleanupLog = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const rows = await ctx.db.query("callLog").take(1000);
    let deleted = 0;
    for (const r of rows) {
      if (r.at < cutoff) {
        await ctx.db.delete(r._id);
        deleted++;
      }
    }
    return { deleted };
  },
});

// مسح نهائي لكل سجل المكالمات — بيتنادى الساعة 5 الصبح بتوقيت مصر
// (نهاية يوم العمل) عشان ميفضلش أي بيانات مكالمات في قاعدة البيانات
export const wipeLogInternal = internalMutation({
  args: {},
  handler: async (ctx) => {
    let deleted = 0;
    for (let i = 0; i < 20; i++) {
      const rows = await ctx.db.query("callLog").take(500);
      if (rows.length === 0) break;
      for (const r of rows) {
        await ctx.db.delete(r._id);
        deleted++;
      }
      if (rows.length < 500) break;
    }
    return { deleted };
  },
});

// إيقاف/تشغيل مكالمات مندوب + تحديد حده الشخصي — الأدمن بس
export const setCourierLimit = mutation({
  args: {
    courierId: v.id("couriers"),
    callsBlocked: v.boolean(),
    dailyCallLimit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    await ctx.db.patch(args.courierId, {
      callsBlocked: args.callsBlocked,
      dailyCallLimit: args.dailyCallLimit,
    });
    return { ok: true };
  },
});

// ملخص استهلاك المكالمات لكل مندوب النهاردة — للأدمن
export const overview = query({
  args: {},
  handler: async (ctx) => {
    const empty = {
      rows: [],
      settings: {
        maxPerCustomerPerDay: DEFAULT_MAX_PER_CUSTOMER,
        maxCallMinutes: DEFAULT_MAX_CALL_MINUTES,
        enabled: false,
      },
    };
    const userId = await getAuthUserId(ctx);
    if (!userId) return empty;
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) return empty;

    const settingsRow = await ctx.db.query("callGuardSettings").first();
    const settings = {
      maxPerCustomerPerDay:
        settingsRow?.maxPerCustomerPerDay ?? DEFAULT_MAX_PER_CUSTOMER,
      maxCallMinutes: settingsRow?.maxCallMinutes ?? DEFAULT_MAX_CALL_MINUTES,
      enabled: settingsRow?.enabled ?? true,
    };

    const day = workDayKey();
    const daily = await ctx.db
      .query("callDaily")
      .withIndex("by_day", (q) => q.eq("day", day))
      .take(500);

    const couriers = await ctx.db.query("couriers").take(500);
    const byUser = new Map(couriers.map((c) => [c.userId, c]));

    // سجل المناديب بس — أي سجل مش بتاع مندوب مسجّل في جدول المناديب
    // (زي سجلات العملاء) بيتشال خالص من العرض
    const rows = daily
      .filter((d) => byUser.has(d.courierId))
      .map((d) => {
        const c = byUser.get(d.courierId);
        const limit = c?.dailyCallLimit ?? settings.maxPerCustomerPerDay;
        // أعلى عدد مكالمات لمندوب واحد على عميل واحد النهاردة
        const topCustomer = [...d.customers].sort((a, b) => b.count - a.count)[0];
        return {
          courierId: d.courierId,
          courierRowId: c?._id ?? null,
          name: d.courierName,
          phone: d.courierPhone,
          total: d.total,
          limit,
          blocked: c?.callsBlocked ?? false,
          lastAt: d.lastAt,
          topCustomerCount: topCustomer?.count ?? 0,
          customersCount: d.customers.length,
          repeatedCount: d.customers.filter((x) => x.count > 1).length,
          // تفاصيل كل عميل اتصل بيه: الاسم + الرقم + عدد المرات + وقت كل مكالمة
          customers: [...d.customers]
            .map((c) => ({
              name: c.name,
              phone: c.phone,
              count: c.count,
              times: [...(c.times ?? [])].sort((a, b) => b - a),
            }))
            .sort((a, b) => b.count - a.count),
        };
      })
      .sort((a, b) => b.total - a.total);

    return { rows, settings };
  },
});
