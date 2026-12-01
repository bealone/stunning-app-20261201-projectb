import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

export const list = query({
  args: {},
  handler: async (ctx) => {
    const couriers = await ctx.db.query("couriers").order("desc").take(200);
    // نضيف اسم المستخدم (اليوزر) لكل مندوب من جدول المستخدمين
    return await Promise.all(
      couriers.map(async (c) => {
        let username: string | null = null;
        if (c.userId) {
          const user = await ctx.db.get(c.userId);
          username = user?.email ?? null;
        }
        return { ...c, username };
      }),
    );
  },
});

// قائمة خفيفة للمناديب (اسم + رقم + مناطق بس) — للقوائم المنسدلة
// بترجّع الحقول اللي الشاشة محتاجاها فقط، بدون قراءة حساب كل مندوب
export const listLite = query({
  args: {},
  handler: async (ctx) => {
    const couriers = await ctx.db.query("couriers").order("desc").take(200);
    return couriers.map((c) => ({
      _id: c._id,
      userId: c.userId ?? null,
      name: c.name,
      phone: c.phone,
      area: c.area ?? "",
      areas: c.areas ?? [],
      areaIds: c.areaIds ?? [],
      status: c.status,
    }));
  },
});

// هل الحساب ده لسه مندوب فعلاً في صفحة المناديب؟
// بوابة المندوب بتسأل السؤال ده قبل ما تفتح — فلو المندوب اتحذف من لوحة التحكم
// الحساب بيتقفل فوراً حتى لو لسه مسجّل دخول على جهازه
export const isActiveCourier = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return false;
    const user = await ctx.db.get(userId);
    if (!user) return false;
    if (user.isAdmin) return true;
    if (user.role !== "courier") return false;
    const courier = await ctx.db
      .query("couriers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    return courier !== null;
  },
});

// جلب مندوب بمعرّف حسابه — يستخدمه فحص الاتصال
export const getByUser = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("couriers")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    phone: v.string(),
    area: v.string(),
    areaId: v.optional(v.id("areas")),
    status: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية لإضافة مناديب");
    await ctx.db.insert("couriers", { ...args, createdAt: Date.now() });
  },
});

export const update = mutation({
  args: {
    id: v.id("couriers"),
    name: v.string(),
    phone: v.string(),
    area: v.string(),
    areaId: v.optional(v.id("areas")),
    status: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية لتعديل المندوب");
    const { id, ...rest } = args;
    await ctx.db.patch(id, rest);
  },
});

// تغيير رقم مندوب — بيحدّث سجل المندوب وحساب الدخول وكل طلباته الشغالة
// عشان المكالمات تروح للرقم الجديد على طول من غير ما حد يعدّل حاجة تانية.
export const updatePhone = mutation({
  args: {
    courierId: v.id("couriers"),
    phone: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const me = await ctx.db.get(userId);
    if (!me?.isAdmin) throw new Error("ليس لديك صلاحية لتعديل رقم المندوب");

    const courier = await ctx.db.get(args.courierId);
    if (!courier) throw new Error("المندوب غير موجود");

    const clean = args.phone.trim();
    if (!clean) throw new Error("اكتب رقم صحيح");

    // 1) سجل المندوب
    await ctx.db.patch(args.courierId, { phone: clean });

    // 2) حساب الدخول بتاعه (لو مربوط)
    if (courier.userId) {
      await ctx.db.patch(courier.userId, { phone: clean });
    }

    // 3) الطلبات الشغالة بس — عشان المكالمات تروح للرقم الجديد
    // (الطلبات القديمة المسلّمة مش محتاجة تتعدّل)
    let ordersUpdated = 0;
    const active = await ctx.db
      .query("orders")
      .withIndex("by_courier", (q: any) => q.eq("courierId", args.courierId))
      .take(500);

    for (const o of active) {
      if (o.status === "تم التسليم" || o.status === "ملغي") continue;
      if (o.courierPhone === clean) continue;
      await ctx.db.patch(o._id, { courierPhone: clean });
      ordersUpdated++;
    }

    return { ok: true, ordersUpdated };
  },
});

export const remove = mutation({
  args: { id: v.id("couriers") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية لحذف المندوب");

    const courier = await ctx.db.get(args.id);
    if (!courier) return;

    // بنشيل حساب الدخول بتاع المندوب كمان — عشان ميقدرش يدخل بوابة المناديب
    // بعد ما اتحذف من صفحة المناديب في لوحة التحكم
    let courierUserId = courier.userId;

    // لو السجل مش مربوط بحساب، بندوّر على حساب المندوب بنفس الاسم أو الرقم
    // (بندوّر في كل المستخدمين — مش أول 2000 بس — عشان الحساب ميفضلش شغال)
    if (!courierUserId) {
      const all = await ctx.db.query("users").collect();
      const byPhone = courier.phone
        ? all.find(
            (u) =>
              u.role === "courier" &&
              !u.isAdmin &&
              (u.phone ?? "").trim() === courier.phone.trim(),
          )
        : undefined;
      if (byPhone) {
        courierUserId = byPhone._id;
      } else {
        const byName = all.find(
          (u) =>
            u.role === "courier" &&
            !u.isAdmin &&
            (u.name ?? "").trim() === courier.name.trim(),
        );
        if (byName) courierUserId = byName._id;
      }
    }

    // لو لسه مفيش حساب مربوط، بندوّر على أي حساب مندوب بنفس الاسم أو الرقم
    // (حتى لو دوره اتغيّر بالغلط) — عشان الحساب ميفضلش شغال بعد الحذف
    if (!courierUserId) {
      const all = await ctx.db.query("users").collect();
      const match = all.find(
        (u) =>
          !u.isAdmin &&
          ((courier.phone && (u.phone ?? "").trim() === courier.phone.trim()) ||
            (courier.name && (u.name ?? "").trim() === courier.name.trim())),
      );
      if (match) courierUserId = match._id;
    }

    if (courierUserId) {
      const target = await ctx.db.get(courierUserId);
      if (target && !target.isAdmin) {
        // حذف سجلات المصادقة (اسم المستخدم وكلمة المرور)
        const authAccounts = await ctx.db
          .query("authAccounts")
          .withIndex("userIdAndProvider", (q) => q.eq("userId", courierUserId))
          .collect();
        for (const acc of authAccounts) {
          const codes = await ctx.db
            .query("authVerificationCodes")
            .withIndex("accountId", (q) => q.eq("accountId", acc._id))
            .collect();
          for (const c of codes) await ctx.db.delete(c._id);
          await ctx.db.delete(acc._id);
        }

        // حذف الجلسات المفتوحة — يعني الخروج فوراً من أي جهاز
        const sessions = await ctx.db
          .query("authSessions")
          .withIndex("userId", (q) => q.eq("userId", courierUserId))
          .collect();
        for (const s of sessions) {
          const tokens = await ctx.db
            .query("authRefreshTokens")
            .withIndex("sessionId", (q) => q.eq("sessionId", s._id))
            .collect();
          for (const t of tokens) await ctx.db.delete(t._id);
          await ctx.db.delete(s._id);
        }

        // حذف اشتراكات الإشعارات عشان ميجيلوش أي تنبيه
        const subs = await ctx.db
          .query("pushSubscriptions")
          .withIndex("by_user", (q) => q.eq("userId", courierUserId))
          .collect();
        for (const s of subs) await ctx.db.delete(s._id);

        // حذف حساب المستخدم نفسه
        await ctx.db.delete(courierUserId);
      }
    }

    // حذف سجل المندوب نفسه
    await ctx.db.delete(args.id);

    // تنظيف أي سجل مناديب تاني مربوط بنفس الحساب (لو كان مكرر)
    if (courierUserId) {
      const leftovers = await ctx.db
        .query("couriers")
        .withIndex("by_user", (q) => q.eq("userId", courierUserId))
        .collect();
      for (const l of leftovers) await ctx.db.delete(l._id);
    }
  },
});
