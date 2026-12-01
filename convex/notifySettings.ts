import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

// ===== التحكم في إشعارات الموقع =====
// سجل واحد بس في الجدول — بيحدد هل إشعارات الموقع شغالة ولا مقفولة،
// ولكل دور على حدة (أدمن / مندوب / عميل / دعم).
// لو مقفولة: مفيش أي إشعار بيتبعت لأصحاب الدور ده خالص.

const DEFAULT_SETTINGS = {
  adminEnabled: true,
  courierEnabled: true,
  customerEnabled: true,
  supportEnabled: true,
};

async function requireAdmin(ctx: any) {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
  const me = await ctx.db.get(userId);
  if (!me?.isAdmin) throw new Error("ليس لديك صلاحية لتعديل الإشعارات");
  return me;
}

// قراءة الإعدادات الحالية — للأدمن فقط
export const get = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return DEFAULT_SETTINGS;
    const me = await ctx.db.get(userId);
    if (!me?.isAdmin) return DEFAULT_SETTINGS;

    const row = await ctx.db.query("notifySettings").first();
    if (!row) return DEFAULT_SETTINGS;
    return {
      adminEnabled: row.adminEnabled ?? true,
      courierEnabled: row.courierEnabled ?? true,
      customerEnabled: row.customerEnabled ?? true,
      supportEnabled: row.supportEnabled ?? true,
    };
  },
});

// حفظ الإعدادات — للأدمن فقط
export const save = mutation({
  args: {
    adminEnabled: v.boolean(),
    courierEnabled: v.boolean(),
    customerEnabled: v.boolean(),
    supportEnabled: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.query("notifySettings").first();
    const data = {
      adminEnabled: args.adminEnabled,
      courierEnabled: args.courierEnabled,
      customerEnabled: args.customerEnabled,
      supportEnabled: args.supportEnabled,
      updatedAt: Date.now(),
    };
    if (existing) {
      await ctx.db.patch(existing._id, data);
    } else {
      await ctx.db.insert("notifySettings", data);
    }
    return { ok: true };
  },
});

// إيقاف كل الإشعارات بضغطة واحدة
export const muteAll = mutation({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.query("notifySettings").first();
    const data = {
      adminEnabled: false,
      courierEnabled: false,
      customerEnabled: false,
      supportEnabled: false,
      updatedAt: Date.now(),
    };
    if (existing) {
      await ctx.db.patch(existing._id, data);
    } else {
      await ctx.db.insert("notifySettings", data);
    }
    return { ok: true };
  },
});

// هل الإشعارات مفعّلة لدور معيّن؟ (بتُستخدم من push.ts قبل أي إرسال)
export const isEnabledForRole = query({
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
