import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

// ===== مفتاح إيقاف/تشغيل المكالمات داخل الموقع =====
// حساب واحد بس (vsrohost) عنده الزرار ده — بيوقف كل مكالمات الموقع
// (مندوب ↔ عميل) ويظهر رسالة مكتوبة لكل واحد فيهم.
// باقي الأدمنز مش شايفين الزرار ومش قادرين يستخدموه.

const MASTER_USERNAME = "vsrohost";

const DEFAULT_MESSAGE =
  "المكالمات داخل الموقع متوقفة مؤقتاً من الإدارة — استخدم الشات للتواصل مع الطرف الآخر، وهنرجّع المكالمات في أقرب وقت.";

// هل الحساب الحالي هو صاحب صلاحية إيقاف المكالمات؟
export const isMaster = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return false;
    const me = await ctx.db.get(userId);
    if (!me?.isAdmin) return false;
    return (me.email ?? "").trim().toLowerCase() === MASTER_USERNAME;
  },
});

// حالة المكالمات — متاحة للجميع عشان المندوب والعميل يشوفوا الرسالة
export const status = query({
  args: {},
  handler: async (ctx) => {
    const row = await ctx.db.query("callSwitch").first();
    return {
      closed: row?.closed ?? false,
      message: (row?.message ?? "").trim() || DEFAULT_MESSAGE,
      closedAt: row?.closedAt,
    };
  },
});

// إيقاف / تشغيل المكالمات — لصاحب الصلاحية بس
export const setClosed = mutation({
  args: {
    closed: v.boolean(),
    message: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const me = await ctx.db.get(userId);
    if (!me?.isAdmin) throw new Error("ليس لديك صلاحية");
    if ((me.email ?? "").trim().toLowerCase() !== MASTER_USERNAME) {
      throw new Error("الصلاحية دي لحساب واحد بس — مش متاحة لحسابك");
    }

    const message = (args.message ?? "").trim();
    const existing = await ctx.db.query("callSwitch").first();
    if (existing) {
      await ctx.db.patch(existing._id, {
        closed: args.closed,
        message,
        closedAt: args.closed ? Date.now() : undefined,
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.insert("callSwitch", {
        closed: args.closed,
        message,
        closedAt: args.closed ? Date.now() : undefined,
        updatedAt: Date.now(),
      });
    }
    return { ok: true, closed: args.closed };
  },
});
