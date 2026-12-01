import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

// جلب إعدادات العرض الحالية (متاح للجميع — العميل يحتاجه لحساب الخصم)
export const get = query({
  args: {},
  handler: async (ctx) => {
    const promo = await ctx.db.query("promotions").first();
    if (!promo) {
      // إعدادات افتراضية: كل 10 باكت = خصم 10,000 جنيه (موقوف افتراضياً)
      return {
        enabled: false,
        threshold: 10,
        discountAmount: 10000,
      };
    }
    return {
      enabled: promo.enabled,
      threshold: promo.threshold,
      discountAmount: promo.discountAmount,
    };
  },
});

// تحديث إعدادات العرض (للأدمن فقط)
export const update = mutation({
  args: {
    enabled: v.boolean(),
    threshold: v.number(),
    discountAmount: v.number(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية لتعديل العروض");

    if (args.threshold <= 0) throw new Error("عدد الباكتات يجب أن يكون أكبر من صفر");
    if (args.discountAmount < 0) throw new Error("مبلغ الخصم لا يمكن أن يكون سالباً");

    const existing = await ctx.db.query("promotions").first();
    if (existing) {
      await ctx.db.patch(existing._id, {
        enabled: args.enabled,
        threshold: args.threshold,
        discountAmount: args.discountAmount,
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.insert("promotions", {
        enabled: args.enabled,
        threshold: args.threshold,
        discountAmount: args.discountAmount,
        updatedAt: Date.now(),
      });
    }
  },
});
