import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

// وقت التسليم الفعلي للطلب:
// 1) deliveredAt — يُسجَّل لحظة تحويل الطلب لـ"تم التسليم" (المصدر الأساسي)
// 2) وإلا confirmedAt (للطلبات القديمة اللي اتسجلت قبل إضافة deliveredAt)
// 3) وإلا آخر تعديل على الطلب
// 4) وإلا وقت إنشاء الطلب
// ملاحظة مهمة: عند تحويل الطلب لمندوب جديد بنصفّر deliveredAt و confirmedAt،
// فالفلوس بتتحسب للمندوب الجديد بس من لحظة تسليمه هو للطلب.
function deliveredAt(o: any): number {
  return (
    o.deliveredAt ??
    o.confirmedAt ??
    o.updatedAt ??
    o._creationTime ??
    o.createdAt ??
    0
  );
}

// استخراج عدد الباكتات الحقيقي من نص المنتجات
// نص المنتجات محفوظ بالشكل: "اسم المنتج × 3، منتج تاني × 2"
// فبناخد الأرقام اللي بعد علامة الضرب ونجمعها = عدد الباكتات الفعلي
export function countBuckets(itemsText: string | undefined): number {
  const text = (itemsText ?? "").trim();
  if (!text) return 0;

  let total = 0;
  let found = false;

  // 1) الصيغة الأساسية: اسم × كمية
  const re = /[×xX*]\s*(\d+(?:[.,]\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const n = Number(m[1].replace(",", "."));
    if (Number.isFinite(n)) {
      total += n;
      found = true;
    }
  }
  if (found) return Math.round(total);

  // 2) صيغة بديلة: كمية ثم اسم (مثال: "3 × منتج")
  const re2 = /(\d+(?:[.,]\d+)?)\s*[×xX*]/g;
  while ((m = re2.exec(text)) !== null) {
    const n = Number(m[1].replace(",", "."));
    if (Number.isFinite(n)) {
      total += n;
      found = true;
    }
  }
  if (found) return Math.round(total);

  // 3) مفيش كمية مكتوبة — نعتبر كل منتج مذكور باكت واحد
  const parts = text
    .split(/[،,\n]/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length;
}

// تصحيح الطلبات القديمة: أي طلب "تم التسليم" من غير وقت تسليم مسجّل
// بنسجّل له وقت التسليم من آخر تعديل عليه (أو وقت إنشائه كحل أخير)
export const fixDeliveredTimestamps = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    const orders = await ctx.db.query("orders").order("desc").take(1000);
    let fixed = 0;

    for (const o of orders) {
      if (o.status !== "تم التسليم") continue;
      if (o.deliveredAt) continue;
      const at = o.confirmedAt ?? o._creationTime ?? o.createdAt;
      await ctx.db.patch(o._id, {
        deliveredAt: at,
        confirmedAt: o.confirmedAt ?? at,
      });
      fixed += 1;
    }

    return { fixed };
  },
});

// حذف طلب من تقرير الباكت المتسلمة (للأدمن فقط)
// بيحذف الطلب نهائياً من النظام — فيختفي من عند الأدمن والمندوب والعميل
export const deleteDeliveredOrder = mutation({
  args: { id: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    const order = await ctx.db.get(args.id);
    if (!order) throw new Error("الطلب غير موجود");

    // حذف رسائل المحادثة المرتبطة بالطلب
    const msgs = await ctx.db
      .query("messages")
      .withIndex("by_order", (q) => q.eq("orderId", args.id))
      .collect();
    for (const m of msgs) await ctx.db.delete(m._id);

    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

// تعديل مبلغ التحصيل اللي اتاخد من العميل (للأدمن فقط)
// التعديل بيظهر فوراً عند الأدمن وعند المندوب والعميل لأن كلهم بيقروا نفس الطلب
export const updateOrderTotal = mutation({
  args: { id: v.id("orders"), total: v.number() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    if (!Number.isFinite(args.total) || args.total < 0) {
      throw new Error("المبلغ غير صحيح");
    }

    const order = await ctx.db.get(args.id);
    if (!order) throw new Error("الطلب غير موجود");

    await ctx.db.patch(args.id, { total: Math.round(args.total) });
    return { ok: true };
  },
});

// أقصى مدة بنرجّع فيها بيانات: أسبوع واحد بس (توفير استهلاك البيانات)
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// تقرير الباكت المتسلمة خلال فترة زمنية محددة (للأدمن فقط)
// بيفرّق بين:
// - عدد المشاوير = عدد الطلبات المسلّمة
// - عدد الباكت = مجموع الكميات الحقيقية جوه كل طلب
// - الفلوس = إجمالي التحصيل، وخصم التوصيل بيتحسب على عدد المشاوير
export const deliveredReport = query({
  args: {
    from: v.number(),
    to: v.number(),
    courierId: v.optional(v.id("users")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) return null;

    const settings = await ctx.db.query("orderSettings").first();
    const deliveryFee = settings?.deliveryFee ?? 250;

    // حد الأسبوع — أي طلب أقدم من أسبوع مش بيرجع في التقرير
    const weekStart = Date.now() - WEEK_MS;
    const from = Math.max(args.from, weekStart);

    // نقرأ الطلبات المسلّمة بس من الفهرس المركّب (بدل 1000 طلب كامل)
    const orders = await ctx.db
      .query("orders")
      .withIndex("by_status_and_deliveredAt", (q) =>
        q
          .eq("status", "تم التسليم")
          .gte("deliveredAt", from)
          .lte("deliveredAt", args.to),
      )
      .take(1000);

    const delivered = orders
      .filter((o) => {
        const at = deliveredAt(o);
        if (at < from || at > args.to) return false;
        if (args.courierId && o.courierId !== args.courierId) return false;
        return true;
      })
      .sort((a, b) => deliveredAt(b) - deliveredAt(a));

    // كل طلب = مشوار، وجواه عدد باكتات حقيقي
    const trips = delivered.map((o) => {
      const buckets = countBuckets(o.items);
      // تفصيل الدفع: الطلبات القديمة (قبل إضافة طريقة الدفع) بتتحسب كاش
      const cash =
        o.cashAmount ?? (o.paymentMethod === "تحويل" ? 0 : (o.total ?? 0));
      const transfer =
        o.transferAmount ?? (o.paymentMethod === "تحويل" ? (o.total ?? 0) : 0);
      return {
        _id: o._id,
        customerName: o.customerName,
        customerPhone: o.customerPhone ?? "",
        area: o.area,
        courierName: o.courierName ?? "بدون مندوب",
        courierId: o.courierId ?? null,
        items: o.items,
        buckets,
        total: o.total ?? 0,
        cash,
        transfer,
        paymentMethod: o.paymentMethod ?? "كاش",
        at: deliveredAt(o),
      };
    });

    const tripCount = trips.length;
    const bucketCount = trips.reduce((s, t) => s + t.buckets, 0);
    const collected = trips.reduce((s, t) => s + t.total, 0);
    const cashTotal = trips.reduce((s, t) => s + t.cash, 0);
    const transferTotal = trips.reduce((s, t) => s + t.transfer, 0);
    // خصم التوصيل بيتحسب على عدد المشاوير مش على عدد الباكتات
    const deliveryTotal = tripCount * deliveryFee;
    const net = collected - deliveryTotal;

    // تجميع حسب المندوب
    const map = new Map<
      string,
      {
        name: string;
        trips: number;
        buckets: number;
        collected: number;
        cash: number;
        transfer: number;
      }
    >();
    trips.forEach((t) => {
      const key = t.courierId ?? t.courierName ?? "بدون مندوب";
      const existing = map.get(key) ?? {
        name: t.courierName ?? "بدون مندوب",
        trips: 0,
        buckets: 0,
        collected: 0,
        cash: 0,
        transfer: 0,
      };
      existing.trips += 1;
      existing.buckets += t.buckets;
      existing.collected += t.total;
      existing.cash += t.cash;
      existing.transfer += t.transfer;
      map.set(key, existing);
    });

    const couriers = Array.from(map.values())
      .map((c) => ({
        ...c,
        deliveryTotal: c.trips * deliveryFee,
        net: c.collected - c.trips * deliveryFee,
      }))
      .sort((a, b) => b.buckets - a.buckets);

    return {
      deliveryFee,
      tripCount,
      bucketCount,
      collected,
      cashTotal,
      transferTotal,
      deliveryTotal,
      net,
      couriers,
      trips,
    };
  },
});
