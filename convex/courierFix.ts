import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

// أدوات إصلاح حسابات المناديب من لوحة التحكم:
// - كشف الحساب اللي دوره "عميل" وهو في الحقيقة مندوب (عنده سجل في جدول المناديب)
// - تحويله لمندوب صح + ربطه بمناطقه
// - إخفاء الطلبات الجارية اللي ظاهرة عنده بالغلط (من غير حذف أي بيانات)

// قائمة الحسابات اللي محتاجة تصحيح — للأدمن فقط
export const listMismatched = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const me = await ctx.db.get(userId);
    if (!me?.isAdmin) return [];

    const couriers = await ctx.db.query("couriers").take(200);
    const rows: {
      userId: string;
      name: string;
      username: string;
      role: string;
      courierName: string;
      activeOrders: number;
    }[] = [];

    for (const c of couriers) {
      if (!c.userId) continue;
      const u = await ctx.db.get(c.userId);
      if (!u) continue;
      // الحساب اللي دوره مش مندوب رغم إنه مسجّل في جدول المناديب
      if (u.role === "courier") continue;

      const active = await ctx.db
        .query("orders")
        .withIndex("by_courier", (q) => q.eq("courierId", c.userId))
        .take(200);

      rows.push({
        userId: c.userId,
        name: u.name ?? c.name,
        username: u.email ?? "",
        role: u.role ?? "بدون دور",
        courierName: c.name,
        activeOrders: active.filter(
          (o) => o.status !== "تم التسليم" && o.status !== "ملغي",
        ).length,
      });
    }

    return rows;
  },
});

// تصحيح دور الحساب لمندوب + إخفاء طلباته الجارية من شاشته
export const fixCourierAccount = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) throw new Error("يجب تسجيل الدخول أولاً");
    const admin = await ctx.db.get(adminId);
    if (!admin?.isAdmin) throw new Error("ليس لديك صلاحية");

    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error("الحساب غير موجود");

    // 1) الدور الصحيح: مندوب + ربطه بمناطقه من سجل المندوب
    const courier = await ctx.db
      .query("couriers")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();

    const areas = courier?.areas ?? (courier?.area ? [courier.area] : []);
    await ctx.db.patch(args.userId, {
      role: "courier",
      area: areas[0] ?? target.area,
      areaId: courier?.areaIds?.[0] ?? target.areaId,
    });

    // 2) إخفاء الطلبات الجارية من شاشته (بدون حذف — التقارير تفضل سليمة)
    const now = Date.now();
    const orders = await ctx.db
      .query("orders")
      .withIndex("by_courier", (q) => q.eq("courierId", args.userId))
      .take(200);

    let hidden = 0;
    for (const o of orders) {
      if (o.status === "تم التسليم" || o.status === "ملغي") continue;
      if (o.hiddenForCourierAt) continue;
      await ctx.db.patch(o._id, { hiddenForCourierAt: now });
      hidden++;
    }

    return { hidden };
  },
});
