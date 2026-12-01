import {
  query,
  mutation,
  internalMutation,
  internalQuery,
} from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

// ===== أقصى مدة للمكالمة =====
// الهدف: حماية رصيد Twilio — المكالمة بتتقفل تلقائياً بعد عدد دقايق محدد
// (افتراضي 3 دقايق، والأدمن بيغيّره من صفحة «حماية الاتصال»).
//
// إزاي القطع بيحصل فعلاً؟
// 1) لحظة بدء المكالمة بنسجّل سجل في activeCalls فيه وقت البداية والحد بالثواني.
// 2) تعليمات Twilio (TwiML) بتقرأ الحد وبتحدد <Dial timeLimit="..."> —
//    يعني Twilio نفسه بيقطع المكالمة عند الحد حتى لو الموقع مقفول.
// 3) الصفحة عند الطرفين بتعرض عدّاد تنازلي، ولما يوصل صفر بتنبّه إن المكالمة
//    اتقطعت بسبب الحد.

const DEFAULT_MAX_CALL_MINUTES = 3;

// الحد الحالي بالثواني — بيستخدمه بدء المكالمة وتعليمات Twilio
export const maxSeconds = internalQuery({
  args: {},
  handler: async (ctx) => {
    const row = await ctx.db.query("callGuardSettings").first();
    const minutes = row?.maxCallMinutes ?? DEFAULT_MAX_CALL_MINUTES;
    return Math.max(60, Math.min(30 * 60, Math.round(minutes) * 60));
  },
});

// تسجيل بداية مكالمة — بيتنادى بعد ما Twilio يقبل المكالمة
export const start = internalMutation({
  args: {
    callSid: v.string(),
    orderId: v.id("orders"),
    callerId: v.id("users"),
    maxSeconds: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("activeCalls")
      .withIndex("by_callSid", (q) => q.eq("callSid", args.callSid))
      .first();
    if (existing) return existing._id;

    return await ctx.db.insert("activeCalls", {
      callSid: args.callSid,
      orderId: args.orderId,
      callerId: args.callerId,
      startedAt: Date.now(),
      maxSeconds: args.maxSeconds,
    });
  },
});

// المكالمة الجارية للطلب — الصفحة بتقرأها عشان تعرض العدّاد التنازلي
// بترجّع المكالمة اللي لسه مفتوحة (آخر 10 دقايق) للطرفين بس
export const current = query({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    const order = await ctx.db.get(args.orderId);
    if (!order) return null;
    if (order.customerId !== userId && order.courierId !== userId) return null;

    const since = Date.now() - 10 * 60 * 1000;
    const rows = await ctx.db
      .query("activeCalls")
      .withIndex("by_startedAt", (q) => q.gte("startedAt", since))
      .take(50);

    const mine = rows
      .filter((r) => r.orderId === args.orderId && !r.endedAt)
      .sort((a, b) => b.startedAt - a.startedAt)[0];

    if (!mine) return null;

    return {
      startedAt: mine.startedAt,
      maxSeconds: mine.maxSeconds,
      endsAt: mine.startedAt + mine.maxSeconds * 1000,
    };
  },
});

// إغلاق سجل المكالمة — بيتنادى لما المكالمة تخلص أو تتقطع
export const finish = mutation({
  args: { callSid: v.string(), reason: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("activeCalls")
      .withIndex("by_callSid", (q) => q.eq("callSid", args.callSid))
      .first();
    if (!row || row.endedAt) return { ok: true };
    await ctx.db.patch(row._id, {
      endedAt: Date.now(),
      endedReason: args.reason ?? "ended",
    });
    return { ok: true };
  },
});

// تنظيف السجلات القديمة (أقدم من ساعة) — بيتنادى من المهام الدورية
export const cleanup = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - 60 * 60 * 1000;
    const rows = await ctx.db.query("activeCalls").take(200);
    let deleted = 0;
    for (const r of rows) {
      if (r.startedAt < cutoff) {
        await ctx.db.delete(r._id);
        deleted++;
      }
    }
    return { deleted };
  },
});
