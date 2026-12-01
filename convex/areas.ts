import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

// حساب المسافة بين نقطتين بالكيلومتر (صيغة هافرساين)
export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371; // نصف قطر الأرض بالكيلومتر
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("areas").order("asc").take(300);
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    centerLat: v.optional(v.number()),
    centerLng: v.optional(v.number()),
    radiusKm: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية لإضافة مناطق");

    const name = args.name.trim();
    const existing = await ctx.db
      .query("areas")
      .withIndex("by_name", (q) => q.eq("name", name))
      .first();
    if (existing) throw new Error("هذه المنطقة موجودة بالفعل");

    await ctx.db.insert("areas", {
      name,
      centerLat: args.centerLat,
      centerLng: args.centerLng,
      radiusKm: args.radiusKm,
      createdAt: Date.now(),
    });
  },
});

// تحديث نطاق المنطقة (المركز + نصف القطر) من الأدمن
export const updateBounds = mutation({
  args: {
    id: v.id("areas"),
    centerLat: v.optional(v.number()),
    centerLng: v.optional(v.number()),
    radiusKm: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية لتعديل المناطق");

    await ctx.db.patch(args.id, {
      centerLat: args.centerLat,
      centerLng: args.centerLng,
      radiusKm: args.radiusKm,
    });
  },
});

// إغلاق/فتح منطقة مؤقتاً (أو كذا منطقة مع بعض) — للأدمن فقط
// المنطقة المقفولة: العميل ميقدرش يطلب فيها، وبتظهرله رسالة إنها غير متاحة مؤقتاً
export const setClosed = mutation({
  args: { ids: v.array(v.id("areas")), closed: v.boolean() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية لتعديل المناطق");

    const now = Date.now();
    let changed = 0;
    for (const id of args.ids) {
      const area = await ctx.db.get(id);
      if (!area) continue;
      await ctx.db.patch(id, {
        closed: args.closed,
        closedAt: args.closed ? now : undefined,
      });
      changed++;
    }
    return { changed, closed: args.closed };
  },
});

export const remove = mutation({
  args: { id: v.id("areas") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية لحذف المناطق");
    await ctx.db.delete(args.id);
  },
});
