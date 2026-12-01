import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

// التنبيهات اللي المستخدم شافها خلاص — بنقراها من سجل واحد صغير
// (بدل ما نقرأ مئات السجلات كل مرة، ده بيقلل استهلاك البيانات)
async function loadSeen(ctx: any, userId: any): Promise<Set<string>> {
  const state = await ctx.db
    .query("alertState")
    .withIndex("by_user", (q: any) => q.eq("userId", userId))
    .first();
  return new Set<string>(state?.keys ?? []);
}

// أقصى عدد مفاتيح بنحتفظ بيه — الأحدث بس
// (التنبيهات القديمة أصلاً مش بترجع لأنها أقدم من نص ساعة أو الطلب اتغيّر)
const MAX_KEYS = 400;

// تنبيهات الشاشة — كل دور بياخد تنبيهاته هو بس، ومفيش أي تنبيه متكرر.
// الأدمن: طلب جديد + طلب إلغاء بانتظار موافقته (مش تنبيهات المناديب ولا العملاء)
// المندوب: طلب جديد في مناطقه + طلب محوّل له + رسالة من العميل
// العميل: تغيّر حالة طلبه + رسالة من المندوب
// بنرجّع مصفوفة صغيرة جداً (آخر 5 بس) عشان استهلاك البيانات يقل.
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const user = await ctx.db.get(userId);
    if (!user) return [];

    // حساب محذوف من لوحة التحكم — مفيش أي تنبيهات
    if (!user.isAdmin) {
      if (user.role === "courier") {
        const c = await ctx.db
          .query("couriers")
          .withIndex("by_user", (q) => q.eq("userId", userId))
          .first();
        if (!c) return [];
      } else if (user.role === "customer") {
        const acc = await ctx.db
          .query("authAccounts")
          .withIndex("userIdAndProvider", (q) => q.eq("userId", userId))
          .first();
        if (!acc) return [];
      } else {
        return [];
      }
    }

    // أي تنبيه ظهر قبل كده مش بيرجع تاني — حتى لو قفل الصفحة ودخل من جديد
    const seen = await loadSeen(ctx, userId);

    const now = Date.now();
    const SIXTY_MIN = 60 * 60 * 1000;
    const items: {
      id: string;
      title: string;
      body: string;
      url: string;
      kind: "message" | "order";
      at: number;
    }[] = [];

    // ===== الأدمن =====
    if (user.isAdmin) {
      // أي تنبيه عدّى عليه نص ساعة مش بيرن تاني — عشان مفيش تنبيهات قديمة
      const THIRTY_MIN = 30 * 60 * 1000;
      const fresh = (at: number) => now - at <= THIRTY_MIN;
      // طلب الإلغاء بيفضل مستني موافقة الإدارة لحد ما تتحل — مش بيختفي بعد نص ساعة
      const freshCancel = (at: number) => now - at <= 24 * 60 * 60 * 1000;

      // طلبات لسه محتاجة مندوب
      const pending = await ctx.db
        .query("orders")
        .withIndex("by_status", (q) => q.eq("status", "بانتظار مندوب"))
        .order("desc")
        .take(5);
      for (const o of pending) {
        if (!fresh(o.createdAt)) continue;
        const id = `admin-new-${o._id}`;
        if (seen.has(id)) continue;
        items.push({
          id,
          title: "طلب جديد",
          body: `${o.area} — ${o.total.toLocaleString("ar-EG")} ج.م`,
          url: "/admin",
          kind: "order",
          at: o.createdAt,
        });
      }

      // طلبات إلغاء بانتظار موافقة الإدارة
      const activeStatuses = [
        "بانتظار مندوب",
        "بانتظار قبول المندوب",
        "تم التجهيز",
        "جاري التوصيل",
        "وصل المندوب",
      ];
      for (const st of activeStatuses) {
        const rows = await ctx.db
          .query("orders")
          .withIndex("by_status", (q) => q.eq("status", st))
          .take(50);
        for (const o of rows) {
          if (!o.cancelRequested) continue;
          const at = o.cancelRequestedAt ?? o.createdAt;
          if (!freshCancel(at)) continue;
          const id = `admin-cancel-${o._id}`;
          if (seen.has(id)) continue;
          items.push({
            id,
            title: "طلب إلغاء بانتظار موافقتك",
            body: `${o.area} — ${o.total.toLocaleString("ar-EG")} ج.م`,
            url: "/admin",
            kind: "order",
            at,
          });
        }
      }

      return items.sort((a, b) => b.at - a.at).slice(0, 5);
    }

    // ===== المندوب =====
    if (user.role === "courier") {
      const courier = await ctx.db
        .query("couriers")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();
      // حساب مندوب اتحذف من لوحة التحكم — مفيش أي تنبيهات ليه
      if (!courier) return [];
      const myAreaIds = courier?.areaIds ?? [];
      const myAreaNames = courier?.areas ?? (courier?.area ? [courier.area] : []);

      // أي تنبيه عدّى عليه نص ساعة مش بيرن تاني
      const THIRTY_MIN = 30 * 60 * 1000;
      const fresh = (at: number) => now - at <= THIRTY_MIN;

      // طلبات جديدة متاحة في مناطقي
      const pending = await ctx.db
        .query("orders")
        .withIndex("by_status", (q) => q.eq("status", "بانتظار مندوب"))
        .order("desc")
        .take(30);
      for (const o of pending) {
        if (!fresh(o.createdAt)) continue;
        const inArea =
          (o.areaId && myAreaIds.includes(o.areaId)) ||
          myAreaNames.includes(o.area);
        if (!inArea) continue;
        const id = `courier-new-${o._id}`;
        if (seen.has(id)) continue;
        items.push({
          id,
          title: "طلب جديد متاح",
          body: `${o.area} — ${o.total.toLocaleString("ar-EG")} ج.م`,
          url: "/courier",
          kind: "order",
          at: o.createdAt,
        });
      }

      // طلبات محوّلة لي بانتظار قبولي
      const assigned = await ctx.db
        .query("orders")
        .withIndex("by_courier", (q) => q.eq("courierId", userId))
        .order("desc")
        .take(20);
      for (const o of assigned) {
        if (o.status !== "بانتظار قبول المندوب") continue;
        if (!fresh(o.createdAt)) continue;
        const id = `courier-assigned-${o._id}`;
        if (seen.has(id)) continue;
        items.push({
          id,
          title: "طلب محوّل إليك",
          body: `${o.area} — ${o.total.toLocaleString("ar-EG")} ج.م`,
          url: "/courier",
          kind: "order",
          at: o.createdAt,
        });
      }

      // رسائل العملاء في طلباتي الجارية
      for (const o of assigned) {
        if (o.status === "تم التسليم" || o.status === "ملغي") continue;
        const last = await ctx.db
          .query("messages")
          .withIndex("by_order", (q) => q.eq("orderId", o._id))
          .order("desc")
          .first();
        if (!last || last.senderId === userId) continue;
        if (!fresh(last.createdAt)) continue;
        const id = `courier-msg-${last._id}`;
        if (seen.has(id)) continue;
        items.push({
          id,
          title: "رسالة من عميل بيرجو",
          body: last.text.length > 90 ? `${last.text.slice(0, 90)}…` : last.text,
          url: "/courier",
          kind: "message",
          at: last.createdAt,
        });
      }

      return items.sort((a, b) => b.at - a.at).slice(0, 5);
    }

    // ===== العميل =====
    // أي تنبيه عدّى عليه نص ساعة مش بيرن تاني
    const THIRTY_MIN_C = 30 * 60 * 1000;
    const freshC = (at: number) => now - at <= THIRTY_MIN_C;

    const myOrders = await ctx.db
      .query("orders")
      .withIndex("by_customer", (q) => q.eq("customerId", userId))
      .order("desc")
      .take(10);

    for (const o of myOrders) {
      // الطلبات المسلّمة بتختفي بعد 60 دقيقة
      if (o.status === "تم التسليم") {
        const done = o.confirmedAt ?? o.deliveredAt;
        if (done && now - done > SIXTY_MIN) continue;
      }
      if (o.status === "ملغي") continue;

      if (o.status === "وصل المندوب") {
        const id = `cust-arrived-${o._id}`;
        if (!seen.has(id) && freshC(o.createdAt)) {
          items.push({
            id,
            title: "المندوب وصل عندك",
            body: "المندوب في انتظارك — اخرج لاستلام طلبك",
            url: "/portal",
            kind: "order",
            at: o.createdAt,
          });
        }
      } else if (o.status === "جاري التوصيل") {
        const id = `cust-way-${o._id}`;
        if (!seen.has(id) && freshC(o.createdAt)) {
          items.push({
            id,
            title: "المندوب قبل طلبك",
            body: "طلبك جاري توصيله لك الآن",
            url: "/portal",
            kind: "order",
            at: o.createdAt,
          });
        }
      }

      // رسائل المندوب
      const last = await ctx.db
        .query("messages")
        .withIndex("by_order", (q) => q.eq("orderId", o._id))
        .order("desc")
        .first();
      if (last && last.senderId !== userId && freshC(last.createdAt)) {
        const id = `cust-msg-${last._id}`;
        if (!seen.has(id)) {
          items.push({
            id,
            title: "رسالة جديدة",
            body: last.text.length > 90 ? `${last.text.slice(0, 90)}…` : last.text,
            url: "/portal",
            kind: "message",
            at: last.createdAt,
          });
        }
      }
    }

    return items.sort((a, b) => b.at - a.at).slice(0, 5);
  },
});

// تسجيل إن المستخدم شاف التنبيه — عشان ميرجعش تاني حتى لو قفل الصفحة
// بنحفظ المفاتيح في سجل واحد صغير لكل مستخدم (أسرع وأوفر في البيانات)
export const markSeen = mutation({
  args: { keys: v.array(v.string()) },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return;
    const now = Date.now();

    const state = await ctx.db
      .query("alertState")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    const merged = new Set<string>(state?.keys ?? []);
    for (const key of args.keys) merged.add(key);
    // بنحتفظ بأحدث المفاتيح بس — الأقدم بيتشال عشان السجل ميكبرش
    const all = Array.from(merged);
    const keys = all.length > MAX_KEYS ? all.slice(all.length - MAX_KEYS) : all;

    if (state) {
      await ctx.db.patch(state._id, { keys, updatedAt: now });
    } else {
      await ctx.db.insert("alertState", { userId, keys, updatedAt: now });
    }
  },
});

// بننشئ سجل التنبيهات المشاهدة لأول ما المستخدم يفتح التطبيق
// (حتى لو لسه مفيش تنبيه اتشاف) — عشان السجل يبقى موجود من الأول
export const ensureState = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return;
    const state = await ctx.db
      .query("alertState")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (state) return;
    await ctx.db.insert("alertState", {
      userId,
      keys: [],
      updatedAt: Date.now(),
    });
  },
});
