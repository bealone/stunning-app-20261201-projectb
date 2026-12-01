import { internalQuery, internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

// اشتراكات الإشعارات لمستخدم معيّن
export const listByUser = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
  },
});

// حذف اشتراك منتهي
export const removeByEndpoint = internalMutation({
  args: { endpoint: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", args.endpoint))
      .collect();
    for (const e of existing) await ctx.db.delete(e._id);
  },
});

// الأدمن بس — إشعارات الإدارة متوصلش للمناديب ولا العملاء
// (موظفي الدعم ليهم شاشتهم الخاصة، مش بياخدوا إشعارات الإدارة)
export const listAdmins = internalQuery({
  args: {},
  handler: async (ctx) => {
    const ids: any[] = [];
    const rows = await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "admin"))
      .take(100);
    for (const u of rows) ids.push(u._id);

    // الأدمن ممكن يكون مسجّل بـ isAdmin من غير دور "admin" — نضيفه برضه
    const flagged = await ctx.db
      .query("users")
      .filter((q) => q.eq(q.field("isAdmin"), true))
      .take(50);
    for (const u of flagged) {
      if (!ids.includes(u._id)) ids.push(u._id);
    }
    return ids;
  },
});

// كل المناديب — من فهرس الدور
export const listCouriers = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "courier"))
      .take(200);
    return rows.map((u) => u._id);
  },
});

// دور المستخدم — عشان نعرف إشعارات أنهي دور مفعّلة
export const userRole = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const u = await ctx.db.get(args.userId);
    if (!u) return "unknown";
    if (u.isAdmin) return "admin";
    return u.role ?? "unknown";
  },
});

// هل إشعارات الدور ده مفعّلة؟ (سجل واحد في notifySettings)
export const roleEnabled = internalQuery({
  args: { role: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db.query("notifySettings").first();
    if (!row) return true;
    if (args.role === "admin") return row.adminEnabled ?? true;
    if (args.role === "courier") return row.courierEnabled ?? true;
    if (args.role === "customer") return row.customerEnabled ?? true;
    if (args.role === "support") return row.supportEnabled ?? true;
    return true;
  },
});

// تسجيل اشتراك إشعارات للجهاز الحالي
export const subscribe = mutation({
  args: {
    endpoint: v.string(),
    p256dh: v.string(),
    auth: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("لازم تسجل دخول الأول");

    // لو نفس الجهاز مسجّل قبل كده، نحدّثه
    const existing = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", args.endpoint))
      .collect();

    for (const e of existing) {
      if (e.userId === userId) {
        await ctx.db.patch(e._id, {
          keys: { p256dh: args.p256dh, auth: args.auth },
        });
        return e._id;
      }
      // الاشتراك ده كان لمستخدم تاني على نفس الجهاز — نحذفه
      await ctx.db.delete(e._id);
    }

    return await ctx.db.insert("pushSubscriptions", {
      userId,
      endpoint: args.endpoint,
      keys: { p256dh: args.p256dh, auth: args.auth },
      createdAt: Date.now(),
    });
  },
});

// هل الجهاز الحالي مسجّل للإشعارات؟
export const mySubscriptions = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    return await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .take(20);
  },
});

// إلغاء تسجيل الجهاز
export const unsubscribe = mutation({
  args: { endpoint: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", args.endpoint))
      .collect();
    for (const e of existing) await ctx.db.delete(e._id);
  },
});
