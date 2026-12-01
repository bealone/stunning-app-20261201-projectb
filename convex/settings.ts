import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

// إعدادات مواعيد استقبال الطلبات الجديدة
// openHour: الساعة التي يبدأ فيها استقبال الطلبات (0-23)
// closeHour: الساعة التي يتوقف عندها استقبال الطلبات (0-23)
// القيم الافتراضية: من 12 ظهراً حتى 10 مساءً

// جلب الإعدادات الحالية (متاح للجميع — العميل يحتاجه لمعرفة المواعيد)
export const get = query({
  args: {},
  handler: async (ctx) => {
    const settings = await ctx.db.query("orderSettings").first();
    if (!settings) {
      return {
        openHour: 12,
        closeHour: 22,
        ordersPaused: false,
        deliveryFee: 250,
      };
    }
    return {
      openHour: settings.openHour,
      closeHour: settings.closeHour,
      ordersPaused: settings.ordersPaused ?? false,
      deliveryFee: settings.deliveryFee ?? 250,
    };
  },
});

// تحديث الإعدادات (للأدمن فقط)
export const update = mutation({
  args: {
    openHour: v.number(),
    closeHour: v.number(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية لتعديل الإعدادات");

    if (args.openHour < 0 || args.openHour > 23) {
      throw new Error("ساعة الفتح يجب أن تكون بين 0 و 23");
    }
    if (args.closeHour < 0 || args.closeHour > 23) {
      throw new Error("ساعة الإغلاق يجب أن تكون بين 0 و 23");
    }
    if (args.openHour === args.closeHour) {
      throw new Error("ساعة الفتح والإغلاق لا يمكن أن تكونا متطابقتين");
    }

    const existing = await ctx.db.query("orderSettings").first();
    if (existing) {
      await ctx.db.patch(existing._id, {
        openHour: args.openHour,
        closeHour: args.closeHour,
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.insert("orderSettings", {
        openHour: args.openHour,
        closeHour: args.closeHour,
        ordersPaused: false,
        updatedAt: Date.now(),
      });
    }
  },
});

// تحديث ثمن التوصيل (للأدمن فقط)
export const updateDeliveryFee = mutation({
  args: { deliveryFee: v.number() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية لتعديل ثمن التوصيل");

    if (args.deliveryFee < 0) {
      throw new Error("ثمن التوصيل لا يمكن أن يكون سالباً");
    }

    const existing = await ctx.db.query("orderSettings").first();
    if (existing) {
      await ctx.db.patch(existing._id, {
        deliveryFee: args.deliveryFee,
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.insert("orderSettings", {
        openHour: 12,
        closeHour: 22,
        ordersPaused: false,
        deliveryFee: args.deliveryFee,
        updatedAt: Date.now(),
      });
    }
  },
});

// إيقاف/تشغيل استقبال الطلبات مؤقتاً (للأدمن فقط)
export const togglePause = mutation({
  args: { paused: v.boolean() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية لتعديل الإعدادات");

    const existing = await ctx.db.query("orderSettings").first();
    if (existing) {
      await ctx.db.patch(existing._id, {
        ordersPaused: args.paused,
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.insert("orderSettings", {
        openHour: 12,
        closeHour: 22,
        ordersPaused: args.paused,
        updatedAt: Date.now(),
      });
    }
  },
});
