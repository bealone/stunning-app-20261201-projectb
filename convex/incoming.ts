import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

// نظام "رسائل واتساب الواردة" — لما عميل من مجموعة معينة (واتس مصطفي / واتس MK / ٣)
// يضغط زرار "كلمنا على واتساب" من الموقع، يتسجل طلب تواصل مع مجموعته.
// الأدمن يرى هذه الطلبات فوراً في تبويب "رسائل واردة" مع زر رد جاهز
// برسالة الترحيب (بالاسم واليوزر والباسورد).

// تسجيل طلب تواصل وارد من عميل (يُستدعى من صفحة العميل)
export const register = mutation({
  args: {
    customerId: v.id("users"),
    customerName: v.string(),
    customerPhone: v.string(),
    dataGroup: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // نتجنب التكرار: لو العميل سجّل طلب تواصل خلال آخر 5 دقائق، نحدّث الوقت فقط
    const recent = await ctx.db
      .query("incomingRequests")
      .withIndex("by_customer", (q) => q.eq("customerId", args.customerId))
      .first();

    if (recent && Date.now() - recent.createdAt < 5 * 60 * 1000) {
      await ctx.db.patch(recent._id, { createdAt: Date.now() });
      return;
    }

    await ctx.db.insert("incomingRequests", {
      customerId: args.customerId,
      customerName: args.customerName,
      customerPhone: args.customerPhone,
      dataGroup: args.dataGroup,
      createdAt: Date.now(),
    });
  },
});

// جلب قائمة طلبات التواصل الواردة (للأدمن فقط) — الأحدث أولاً
export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) return [];

    return await ctx.db
      .query("incomingRequests")
      .withIndex("by_createdAt")
      .order("desc")
      .take(200);
  },
});

// حذف طلب تواصل (للأدمن) — بعد ما يرد على العميل
export const remove = mutation({
  args: { id: v.id("incomingRequests") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    await ctx.db.delete(args.id);
  },
});

// حذف كل طلبات التواصل الواردة (للأدمن)
export const clearAll = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    const all = await ctx.db.query("incomingRequests").order("desc").take(300);
    for (const r of all) {
      await ctx.db.delete(r._id);
    }
  },
});
