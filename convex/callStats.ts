import { query, mutation, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

// ===== عدّاد المكالمات اليومي =====
// كل مندوب ليه سجل واحد في "يوم العمل": عدد مكالماته + عدد المرات لكل عميل.
// مفيش أي مدة مكالمة ولا رصيد — عدد بس.
//
// يوم العمل بيبدأ 12 الضهر وينتهي 5 الصبح تاني يوم.
// يعني مكالمة الساعة 2 صباحاً بتتحسب على يوم العمل اللي فات (مش يوم جديد).
// بعد الساعة 5 الصبح السجل بيتمسح نهائياً من التخزين.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// بداية يوم العمل بتوقيت مصر (UTC+2) اللي الساعة الحالية بتقع فيه.
// مثال: الساعة 2 صباحاً يوم 20 → يوم العمل بدأ 12 الضهر يوم 19.
export function workDayStart(ts: number = Date.now()): number {
  const egypt = ts + 2 * HOUR_MS; // الوقت بتوقيت مصر ممثّل كـ UTC
  const d = new Date(egypt);
  const midnight = Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate(),
  );
  // 12 الضهر = منتصف الليل + 12 ساعة
  let start = midnight + 12 * HOUR_MS;
  // لو إحنا قبل 12 الضهر (يعني بين 12 بالليل و12 الضهر) يبقى إحنا في يوم العمل اللي فات
  if (egypt < start) start -= DAY_MS;
  return start - 2 * HOUR_MS; // نرجّعه لتوقيت UTC الحقيقي
}

// مفتاح يوم العمل بصيغة YYYY-MM-DD (تاريخ بدايته بتوقيت مصر)
export function workDayKey(ts: number = Date.now()): string {
  const start = workDayStart(ts);
  const d = new Date(start + 2 * HOUR_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// نهاية يوم العمل = بدايته + 17 ساعة (12 الضهر → 5 الصبح)
export function workDayEnd(ts: number = Date.now()): number {
  return workDayStart(ts) + 17 * HOUR_MS;
}

// تسجيل مكالمة واحدة لمندوب مع عميل — بيتنادى من داخل المكالمة نفسها
export const record = internalMutation({
  args: {
    courierId: v.id("users"),
    courierName: v.string(),
    courierPhone: v.string(),
    customerPhone: v.string(),
    customerName: v.string(),
  },
  handler: async (ctx, args) => {
    const day = workDayKey();
    const now = Date.now();

    const existing = await ctx.db
      .query("callDaily")
      .withIndex("by_day_and_courier", (q) =>
        q.eq("day", day).eq("courierId", args.courierId),
      )
      .first();

    if (!existing) {
      await ctx.db.insert("callDaily", {
        day,
        courierId: args.courierId,
        courierName: args.courierName,
        courierPhone: args.courierPhone,
        total: 1,
        customers: [
          {
            phone: args.customerPhone,
            name: args.customerName,
            count: 1,
            times: [now],
          },
        ],
        lastAt: now,
      });
      return;
    }

    const customers = existing.customers.map((c) => ({
      ...c,
      times: [...(c.times ?? [])],
    }));
    const found = customers.find((c) => c.phone === args.customerPhone);
    if (found) {
      found.count += 1;
      found.name = args.customerName;
      found.times.push(now);
    } else {
      customers.push({
        phone: args.customerPhone,
        name: args.customerName,
        count: 1,
        times: [now],
      });
    }

    await ctx.db.patch(existing._id, {
      total: existing.total + 1,
      customers,
      lastAt: now,
      courierName: args.courierName,
      courierPhone: args.courierPhone,
    });
  },
});

// ترتيب المناديب حسب عدد المكالمات في يوم العمل الحالي (الأكتر الأول)
// الأدمن بس اللي بيشوف ده
export const today = query({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const day = workDayKey(now);
    const start = workDayStart(now);
    const end = workDayEnd(now);

    const userId = await getAuthUserId(ctx);
    if (!userId) return { day, start, end, rows: [], totalCalls: 0 };
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) return { day, start, end, rows: [], totalCalls: 0 };

    const rows = await ctx.db
      .query("callDaily")
      .withIndex("by_day", (q) => q.eq("day", day))
      .take(500);

    const sorted = rows
      .map((r) => ({
        courierId: r.courierId,
        name: r.courierName,
        phone: r.courierPhone,
        total: r.total,
        lastAt: r.lastAt,
        // مفيش أي بيانات عملاء بتطلع للواجهة — عدد بس
        customers: [...r.customers]
          .map((c) => ({ count: c.count }))
          .sort((a, b) => b.count - a.count),
      }))
      .sort((a, b) => b.total - a.total || b.lastAt - a.lastAt);

    return {
      day,
      start,
      end,
      rows: sorted,
      totalCalls: sorted.reduce((s, r) => s + r.total, 0),
    };
  },
});

// مسح نهائي لأي سجل مش بتاع يوم العمل الحالي — بيتنادى كل ساعة
// (مفيش أي سجل قديم بيفضل مخزّن، فمفيش استهلاك بيانات زيادة)
export const cleanupOld = internalMutation({
  args: {},
  handler: async (ctx) => {
    const today = workDayKey();
    const rows = await ctx.db.query("callDaily").take(1000);
    let deleted = 0;
    for (const r of rows) {
      if (r.day !== today) {
        await ctx.db.delete(r._id);
        deleted++;
      }
    }
    return { deleted };
  },
});

// مسح نهائي لكل سجل مكالمات — بيتنادى كل يوم الساعة 5 الصبح بتوقيت مصر
// عشان ميفضلش أي بيانات مكالمات محفوظة بعد نهاية يوم العمل
export const wipeAllInternal = internalMutation({
  args: {},
  handler: async (ctx) => {
    let deleted = 0;
    for (let i = 0; i < 20; i++) {
      const rows = await ctx.db.query("callDaily").take(500);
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

// مسح كل سجلات المكالمات نهائياً (النهاردة والأيام اللي فاتت)
export const wipeAll = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    let deleted = 0;
    // بنمسح على دفعات لحد ما الجدول يفضى خالص
    for (let i = 0; i < 20; i++) {
      const rows = await ctx.db.query("callDaily").take(500);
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

// حذف سجل مندوب واحد بس — الأدمن بس
export const deleteCourier = mutation({
  args: { courierId: v.id("users") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    const day = workDayKey();
    const rows = await ctx.db
      .query("callDaily")
      .withIndex("by_day_and_courier", (q) =>
        q.eq("day", day).eq("courierId", args.courierId),
      )
      .take(50);
    for (const r of rows) await ctx.db.delete(r._id);
    return { deleted: rows.length };
  },
});

// تصفير يدوي لسجلات يوم العمل الحالي (لو الإدارة عايزة تبدأ من جديد)
export const resetToday = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    const day = workDayKey();
    const rows = await ctx.db
      .query("callDaily")
      .withIndex("by_day", (q) => q.eq("day", day))
      .take(500);
    for (const r of rows) await ctx.db.delete(r._id);
    return { deleted: rows.length };
  },
});
