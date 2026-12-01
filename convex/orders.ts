import { query, mutation, action } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { haversineKm } from "./areas";
import { normalizePhone } from "./phone";
import { internal } from "./_generated/api";

// تحويل الساعة من صيغة 24 إلى صيغة 12 بالعربية
// 22 → "10 مساءً"، 12 → "12 ظهراً"، 9 → "9 صباحاً"
function formatHour12(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return "12 منتصف الليل";
  if (h === 12) return "12 ظهراً";
  if (h < 12) return `${h} صباحاً`;
  return `${h - 12} مساءً`;
}

// إرجاع الساعة الحالية بتوقيت مصر (Africa/Cairo)
// الخادم بيشتغل بتوقيت UTC، فلو استخدمنا getHours() مباشرة هتطلع الساعة غلط
// وده كان سبب رفض الطلبات رغم إن الوقت جوه المواعيد
function getCairoHour(): number {
  const now = new Date();
  // توقيت مصر UTC+2 (أو +3 في التوقيت الصيفي) — نستخدم Intl عشان يحسبها صح تلقائياً
  const cairoTime = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Cairo",
    hour: "numeric",
    hour12: false,
  }).format(now);
  return parseInt(cairoTime, 10) % 24;
}

// مفتاح اليوم بتوقيت مصر — رقم واحد بيمثل تاريخ اليوم (سنة/شهر/يوم)
// بنستخدمه عشان نعرف هل الطلب اتعمل النهاردة ولا يوم تاني
function cairoDayKey(ms: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(ms));
}

// ===== يوم شغل المناديب =====
// يوم شغل المندوب بيبدأ 2 صباحاً (مش منتصف الليل) — يعني الطلبات اللي
// اتعملت قبل 2 صباحاً بتتحسب على يوم الشغل اللي فات، فبتفضل ظاهرة عند
// المندوب لحد 2 صباحاً اليوم اللي بعده. قبل كده كانت بتختفي الساعة 12 بالليل.
const COURIER_DAY_START_HOUR = 2;

function cairoHourOf(ms: number): number {
  const h = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Cairo",
    hour: "numeric",
    hour12: false,
  }).format(new Date(ms));
  return parseInt(h, 10) % 24;
}

// مفتاح يوم شغل المندوب — نفس اليوم بتوقيت مصر، بس اللي قبل 2 صباحاً
// بيتحسب على اليوم اللي فات
function courierWorkDayKey(ms: number): string {
  const shifted = ms - COURIER_DAY_START_HOUR * 60 * 60 * 1000;
  return cairoDayKey(shifted);
}

// جلب بيانات الطلب للمكالمة الهاتفية (داخلي — يستخدمه twilio action)
// نجلب الأرقام من المصدر الصحيح (جدول المستخدمين والمناديب) وليس من الطلب
// لأن أرقام الطلب قد تكون قديمة أو فارغة أو متطابقة
export async function resolveCallPhones(
  ctx: any,
  orderId: any,
): Promise<{
  customerId: any;
  courierId: any;
  customerPhone: string;
  courierPhone: string;
  status: string;
} | null> {
  const order = await ctx.db.get(orderId);
  if (!order) return null;

  // رقم العميل: بنجرّب كل المصادر بالترتيب لحد ما نلاقي رقم صالح
  // (حساب المستخدم → رقم الطلب) — عشان لو حساب العميل من غير رقم
  // المكالمة مترجعش فاضية وتفشل
  const customer = order.customerId ? await ctx.db.get(order.customerId) : null;
  const customerPhone =
    normalizePhone(customer?.phone ?? "") ||
    normalizePhone(order.customerPhone ?? "") ||
    "";

  // رقم المندوب: المصدر الأساسي هو جدول المناديب (هناك بيتسجل رقمه وقت الإضافة)
  // لو مش موجود، نجيب من حساب المستخدم، وأخيراً من رقم الطلب نفسه
  let courierPhone = "";
  if (order.courierId) {
    const courier = await ctx.db
      .query("couriers")
      .withIndex("by_user", (q: any) => q.eq("userId", order.courierId))
      .first();
    if (courier?.phone) courierPhone = courier.phone;

    if (!courierPhone) {
      const courierUser = await ctx.db.get(order.courierId);
      if (courierUser?.phone) courierPhone = courierUser.phone;
    }
  }
  if (!courierPhone) courierPhone = order.courierPhone ?? "";
  courierPhone = normalizePhone(courierPhone) || "";

  return {
    customerId: order.customerId,
    courierId: order.courierId,
    customerPhone,
    courierPhone,
    status: order.status,
  };
}

export const getForCall = query({
  args: { id: v.id("orders") },
  handler: async (ctx, args) => {
    return await resolveCallPhones(ctx, args.id);
  },
});

// جلب طلب كامل بالمعرّف (داخلي — يستخدمه support action)
export const getById = query({
  args: { id: v.id("orders") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

// الحقول اللي الشاشات محتاجاها بس — بنستبعد أي حقول تقيلة أو غير مستخدمة
// عشان حجم البيانات المنقولة يقل بشكل كبير
function slimOrder(o: any) {
  return {
    _id: o._id,
    _creationTime: o._creationTime,
    customerId: o.customerId,
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    area: o.area,
    areaId: o.areaId,
    courierId: o.courierId,
    courierName: o.courierName,
    courierPhone: o.courierPhone,
    items: o.items,
    total: o.total,
    location: o.location,
    locationLat: o.locationLat,
    locationLng: o.locationLng,
    status: o.status,
    confirmedAt: o.confirmedAt,
    customerRespondedAt: o.customerRespondedAt,
    cancelReason: o.cancelReason,
    cancelledAt: o.cancelledAt,
    cancelRequested: o.cancelRequested,
    cancelRequestedAt: o.cancelRequestedAt,
    cancelRejectedAt: o.cancelRejectedAt,
    cancelRejectReason: o.cancelRejectReason,
    pendingAcceptance: o.pendingAcceptance,
    acceptedAt: o.acceptedAt,
    deliveredAt: o.deliveredAt,
    paymentMethod: o.paymentMethod,
    transferAmount: o.transferAmount,
    cashAmount: o.cashAmount,
    hiddenForCourierAt: o.hiddenForCourierAt,
    createdAt: o.createdAt,
  };
}

// أقصى مدة بنرجّع فيها بيانات: أسبوع واحد بس
// أي طلب أقدم من كده مش بيتحمّل على الشاشات — توفير كبير في استهلاك البيانات
export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// كل الطلبات الجارية للأدمن — من غير ترقيم صفحات
// (الطلبات اللي لسه مخلصتش: بانتظار مندوب / بانتظار قبول / تجهيز / توصيل / وصل)
// السبب: لوحة التحكم كانت بتقرا صفحة واحدة بس (20 طلب) فطلبات مندوب عنده 15
// طلب جاري توصيل كانت بتتقص. الاستعلام ده بيرجّع كل الطلبات الجارية مهما كان عددها.
export const adminActiveOrders = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const user = await ctx.db.get(userId);
    if (!user || !user.isAdmin) return [];

    const activeStatuses = [
      "بانتظار مندوب",
      "بانتظار قبول المندوب",
      "تم التجهيز",
      "جاري التوصيل",
      "وصل المندوب",
    ];

    // الحد الزمني: النهاردة وأمس بس — مفيش أي طلب أقدم بيتحمّل خالص
    // (توفير في استهلاك البيانات + مفيش طلبات قديمة تلخبط الشاشة)
    // يوم العمل بيبدأ 11 صباحاً — نفس فلتر الشاشة بالظبط
    const now = new Date();
    const since = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
      11,
    ).getTime();

    // بنقرا الطلبات من فهرس المندوب (by_courier) لكل مندوب على حدة، مش من
    // فهرس الحالة. السبب: فهرس الحالة بيرجّع أول 2000 طلب بس، فلو فيه طلبات
    // قديمة عالقة في نفس الحالة كان ممكن طلبات مندوب حديثة تتقص وتختفي.
    const all: any[] = [];
    const seen = new Set<string>();

    const push = (o: any) => {
      if (seen.has(o._id)) return;
      if (o.createdAt < since) return;
      seen.add(o._id);
      all.push(o);
    };

    // 1) طلبات كل مندوب من فهرسه
    const couriers = await ctx.db.query("couriers").take(1000);
    for (const c of couriers) {
      if (!c.userId) continue;
      const rows: any[] = await ctx.db
        .query("orders")
        .withIndex("by_courier", (q) => q.eq("courierId", c.userId!))
        .take(1000);
      for (const o of rows) {
        if (o.status === "تم التسليم" || o.status === "ملغي") continue;
        if (o.status === "بانتظار مندوب") continue;
        push(o);
      }
    }

    // 2) الطلبات اللي لسه محتاجة مندوب أو مستنية قبول — من فهرس الحالة
    for (const st of ["بانتظار مندوب", "بانتظار قبول المندوب"]) {
      const rows: any[] = await ctx.db
        .query("orders")
        .withIndex("by_status", (q) => q.eq("status", st))
        .order("desc")
        .take(2000);
      for (const o of rows) push(o);
    }

    // 3) أي طلب شغال مالوش مندوب مسجّل (حالات نادرة) — من فهرس الحالة
    for (const st of activeStatuses) {
      const rows: any[] = await ctx.db
        .query("orders")
        .withIndex("by_status", (q) => q.eq("status", st))
        .take(2000);
      for (const o of rows) push(o);
    }

    return all
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(slimOrder);
  },
});

// عدد الطلبات الجارية لكل مندوب — أرقام بس (بدون تحميل أي بيانات)
// بنستخدمه في لوحة التحكم عشان الرقم اللي الأدمن شايفه يطابق اللي المندوب شايفه
// بالظبط: كل طلب مخصص للمندوب ولسه ما اتسلّمش ولسه ما اتلغاش.
//
// مهم: بنلف على المناديب ونقرا طلبات كل مندوب من فهرسه هو (by_courier).
// قبل كده كنا بنقرا أول 2000 طلب من كل حالة، فمندوب عنده طلبات كتير
// (أو طلبات قديمة عالقة في نفس الحالة) كان عدّاده بيطلع ناقص.
export const activeCountsByCourier = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) return [];

    // كل المناديب المسجّلين
    const couriers = await ctx.db.query("couriers").take(1000);

    // نفس الحد الزمني بتاع شاشة الطلبات: النهاردة وأمس بس (من 11 صباحاً)
    const now = new Date();
    const since = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
      11,
    ).getTime();

    // بنجمع معرّفات المناديب (حساب الدخول) — ونضمّ أي مندوب ظاهر في طلب
    // حتى لو سجله اتشال، عشان مفيش طلبات تختفي من العدّاد
    const ids = new Map<string, string>();
    for (const c of couriers) {
      if (!c.userId) continue;
      ids.set(String(c.userId), c.name);
    }

    const result: { courierId: string; name: string; count: number }[] = [];

    for (const [courierId, name] of ids) {
      // طلبات المندوب من فهرسه — بنقرا اللي لسه ما اتسلّمش بس
      const rows: any[] = await ctx.db
        .query("orders")
        .withIndex("by_courier", (q) => q.eq("courierId", courierId as any))
        .take(1000);

      let count = 0;
      let displayName = name;
      for (const o of rows) {
        if (o.status === "تم التسليم" || o.status === "ملغي") continue;
        if (o.status === "بانتظار مندوب") continue;
        if (o.createdAt < since) continue;
        count += 1;
        if (o.courierName) displayName = o.courierName;
      }
      if (count > 0) {
        result.push({ courierId, name: displayName, count });
      }
    }

    return result;
  },
});

// قائمة الطلبات حسب دور المستخدم — بتحميل على دفعات (صفحات)
// - الأدمن: كل الطلبات (الأحدث أولاً) صفحة صفحة
// - المندوب: طلباته + الطلبات المعلّقة في مناطقه
// - العميل: طلباته فقط
// الطلبات المؤكدة (تم التسليم) تختفي بعد 60 دقيقة
export const list = query({
  args: {
    limit: v.optional(v.number()),
    cursor: v.optional(v.union(v.number(), v.null())),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return { orders: [], nextCursor: null };
    const user = await ctx.db.get(userId);
    if (!user) return { orders: [], nextCursor: null };

    // حساب محذوف من لوحة التحكم — مفيش أي طلبات تظهر له
    if (!user.isAdmin) {
      if (user.role === "courier") {
        const c = await ctx.db
          .query("couriers")
          .withIndex("by_user", (q) => q.eq("userId", userId))
          .first();
        if (!c) return { orders: [], nextCursor: null };
      } else if (user.role === "customer") {
        const acc = await ctx.db
          .query("authAccounts")
          .withIndex("userIdAndProvider", (q) => q.eq("userId", userId))
          .first();
        if (!acc) return { orders: [], nextCursor: null };
      } else {
        return { orders: [], nextCursor: null };
      }
    }

    const SIXTY_MIN = 60 * 60 * 1000;
    const now = Date.now();
    const limit = Math.min(Math.max(args.limit ?? 20, 1), 100);
    const cursor = args.cursor ?? null;
    // حد الأسبوع — مفيش أي طلب أقدم من كده بيرجع للشاشة
    const weekStart = now - WEEK_MS;

    // الأدمن: نقرأ صفحة واحدة بس من الأحدث للأقدم (آخر أسبوع بس)
    if (user.isAdmin) {
      const page = await ctx.db
        .query("orders")
        .withIndex("by_createdAt", (q) => {
          const base = q.gte("createdAt", weekStart);
          return cursor === null ? base : base.lt("createdAt", cursor);
        })
        .order("desc")
        .take(limit + 1);

      const hasMore = page.length > limit;
      const rows = hasMore ? page.slice(0, limit) : page;

      // طلبات الإلغاء بانتظار موافقة الإدارة لازم تظهر دايماً في لوحة التحكم،
      // حتى لو الطلب أقدم من الصفحة الحالية — بنقراها من فهرس الحالة مباشرة.
      const activeStatuses = [
        "بانتظار مندوب",
        "بانتظار قبول المندوب",
        "تم التجهيز",
        "جاري التوصيل",
        "وصل المندوب",
      ];
      const cancelRows: any[] = [];
      // الطلبات اللي لسه المندوب مقبلهاش (مُسندة/محوّلة) — لازم تظهر دايماً
      // في لوحة التحكم مهما كان تاريخها، عشان الأدمن يعرف مين لسه مقبلش
      const awaitingRows: any[] = [];
      for (const st of activeStatuses) {
        const list = await ctx.db
          .query("orders")
          .withIndex("by_status", (q) => q.eq("status", st))
          .take(200);
        for (const o of list) {
          if (o.cancelRequested) cancelRows.push(o);
          if (st === "بانتظار قبول المندوب") awaitingRows.push(o);
        }
      }

      const seenIds = new Set(rows.map((o) => o._id));
      const extra = cancelRows
        .filter((o) => !seenIds.has(o._id))
        .sort((a, b) => (b.cancelRequestedAt ?? 0) - (a.cancelRequestedAt ?? 0));

      // الطلبات المُسندة اللي لسه بانتظار قبول المندوب — بنضيفها فوق الصفحة
      // (الأحدث أولاً) عشان متختفيش لو الصفحة الأولى مليانة طلبات أحدث منها
      const awaitingExtra = awaitingRows
        .filter((o) => !seenIds.has(o._id))
        .sort((a, b) => b.createdAt - a.createdAt);
      for (const o of awaitingExtra) seenIds.add(o._id);

      return {
        orders: [
          ...awaitingExtra.map(slimOrder),
          ...extra.map(slimOrder),
          ...rows.map(slimOrder),
        ],
        nextCursor: hasMore ? rows[rows.length - 1].createdAt : null,
      };
    }

    let orders;
    if (user.role === "courier") {
      // المندوب يشوف: طلباته المخصصة له + الطلبات المعلّقة في مناطقه فقط
      const courier = await ctx.db
        .query("couriers")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();

      // حساب مندوب اتحذف من لوحة التحكم — مفيش أي طلبات تظهر له
      if (!courier) return { orders: [], nextCursor: null };

      // مناطق المندوب: نستخدم المعرفات (areaIds) لو موجودة، ولو لأ نرجع للأسماء (areas) أو المنطقة الواحدة (area)
      const myAreaIds = courier?.areaIds ?? [];
      const myAreaNames = courier?.areas ?? (courier?.area ? [courier.area] : []);

      // طلباتي المخصصة لي — من الفهرس مباشرة (بدون قراءة كل الطلبات)
      // بنقرأ عدد أكبر عشان الطلبات المخفية (اللي خلصت في يوم سابق) متاكلش
      // مكان الطلبات الجارية الحقيقية
      // بنقرأ اللي ممكن يظهر بس: طلباته اللي لسه مخلصتش (كل الحالات غير «تم التسليم»)
      // + اللي اتسلّم في آخر ساعة — بدل ما نقرأ كل طلباته من أول يوم مع كل تحديث
      const notDelivered = async (range: "before" | "after") =>
        await ctx.db
          .query("orders")
          .withIndex("by_courier_and_status", (q) =>
            range === "before"
              ? q.eq("courierId", userId).lt("status", "تم التسليم")
              : q.eq("courierId", userId).gt("status", "تم التسليم"),
          )
          .order("desc")
          .take(300);
      const recentlyDelivered = await ctx.db
        .query("orders")
        .withIndex("by_courier_status_deliveredAt", (q) =>
          q
            .eq("courierId", userId)
            .eq("status", "تم التسليم")
            .gte("deliveredAt", now - SIXTY_MIN),
        )
        .take(300);
      const mine = [
        ...(await notDelivered("before")),
        ...(await notDelivered("after")),
        ...recentlyDelivered,
      ];

      // الطلبات المعلّقة في مناطقي — من فهرس الحالة فقط
      const pending = await ctx.db
        .query("orders")
        .withIndex("by_status", (q) => q.eq("status", "بانتظار مندوب"))
        .order("desc")
        .take(60);

      const pendingMine = pending.filter((o) => {
        if (o.areaId && myAreaIds.includes(o.areaId)) return true;
        if (myAreaNames.includes(o.area)) return true;
        return false;
      });

      const seen = new Set<string>();
      orders = [...mine, ...pendingMine]
        .filter((o) => {
          if (seen.has(o._id)) return false;
          seen.add(o._id);
          return true;
        })
        .sort((a, b) => b.createdAt - a.createdAt);
    } else {
      // عميل
      orders = await ctx.db
        .query("orders")
        .withIndex("by_customer", (q) => q.eq("customerId", userId))
        .order("desc")
        .take(60);
    }

    // إخفاء الطلبات المنتهية (تم التسليم / ملغي) بعد ساعة من انتهائها
    // - العميل: مفيش سجل طلبات نهائي — الطلب بيختفي بعد ساعة من التسليم أو الإلغاء
    // - المندوب: نفس القاعدة + الطلبات اللي خلّصها في يوم سابق
    const visible = orders.filter((o) => {
      // أقدم من أسبوع — مش بنحمّله أصلاً
      if (o.createdAt < weekStart) return false;
      // الطلبات اللي المندوب خلّصها (تم التسليم / وصل المندوب) بتختفي من شاشته
      // بعد 2 صباحاً — نهاية يوم شغل المندوب — والإدارة بتفضل شايفاها في التقارير
      if (user.role === "courier" && o.hiddenForCourierAt) return false;

      // أي طلب اتعمل في يوم شغل قبل النهاردة بيتمسح خالص من عند المناديب —
      // حتى لو لسه جاري التوصيل. يوم شغل المندوب بيبدأ 2 صباحاً،
      // فالطلب بيفضل ظاهر لحد 2 صباحاً اليوم اللي بعده
      if (
        user.role === "courier" &&
        courierWorkDayKey(o.createdAt) !== courierWorkDayKey(now)
      )
        return false;

      // الطلب الملغي بيختفي بعد ساعة من الإلغاء
      if (o.status === "ملغي") {
        const cancelledAt = o.cancelledAt ?? o.createdAt;
        return now - cancelledAt <= SIXTY_MIN;
      }

      // الطلب المسلّم بيختفي بعد ساعة من التسليم
      if (o.status === "تم التسليم") {
        const done = o.deliveredAt ?? o.confirmedAt;
        if (!done) return true;
        return now - done <= SIXTY_MIN;
      }

      return true;
    });

    // ترقيم الصفحات للمندوب والعميل (بالوقت)
    const startIndex =
      cursor === null
        ? 0
        : visible.findIndex((o) => o.createdAt < cursor);
    const from = startIndex === -1 ? visible.length : startIndex;
    const rows = visible.slice(from, from + limit);
    const hasMore = from + limit < visible.length;

    return {
      orders: rows.map(slimOrder),
      nextCursor: hasMore && rows.length > 0 ? rows[rows.length - 1].createdAt : null,
    };
  },
});

// عدّادات خفيفة للجرس والشارات — بترجّع أرقام بس بدون تحميل أي طلب
export const counters = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get(userId);
    if (!user) return null;

    // حساب محذوف من لوحة التحكم — مفيش عدّادات
    if (!user.isAdmin) {
      if (user.role === "courier") {
        const c = await ctx.db
          .query("couriers")
          .withIndex("by_user", (q) => q.eq("userId", userId))
          .first();
        if (!c) return null;
      } else if (user.role === "customer") {
        const acc = await ctx.db
          .query("authAccounts")
          .withIndex("userIdAndProvider", (q) => q.eq("userId", userId))
          .first();
        if (!acc) return null;
      } else {
        return null;
      }
    }

    const SIXTY_MIN = 60 * 60 * 1000;
    const now = Date.now();
    const weekStart = now - WEEK_MS;

    // نفس حد شاشة الطلبات: النهاردة وأمس بس (من 11 صباحاً لـ 11 صباحاً)
    // عشان العدّاد يطابق اللي الأدمن شايفه بالظبط — مفيش طلبات قديمة تتعد
    const dayStart = new Date(
      new Date().getFullYear(),
      new Date().getMonth(),
      new Date().getDate() - 1,
      11,
    ).getTime();

    if (user.isAdmin) {
      // الأدمن: بنقرأ الطلبات النشطة بس (مش المسلّمة ولا الملغية)
      // بدل ما نقرأ 300 طلب كامل كل ما يحصل أي تغيير
      const activeStatuses = [
        "بانتظار مندوب",
        "بانتظار قبول المندوب",
        "تم التجهيز",
        "جاري التوصيل",
        "وصل المندوب",
      ];
      let active = 0;
      let cancelRequests = 0;
      let pending = 0;
      for (const st of activeStatuses) {
        // سقف عالي عشان العدّاد يطابق اللي ظاهر في الشاشة بالظبط
        const rows = await ctx.db
          .query("orders")
          .withIndex("by_status", (q) => q.eq("status", st))
          .take(2000);
        // الطلبات الأقدم من أمس مش بتتحسب خالص
        const fresh = rows.filter((o) => o.createdAt >= dayStart);
        active += fresh.length;
        if (st === "بانتظار مندوب") pending = fresh.length;
        // طلبات الإلغاء بتتفحص في حالة «بانتظار مندوب» بس — الباقي نادر جداً
        // (توفير: بدل ما نلف على كل طلبات كل حالة كل مرة)
        if (st === "بانتظار مندوب") {
          cancelRequests += fresh.filter((o) => o.cancelRequested).length;
        }
      }
      return { cancelRequests, pending, active };
    }

    if (user.role === "courier") {
      const courier = await ctx.db
        .query("couriers")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();
      // حساب مندوب اتحذف — مفيش عدّادات ولا طلبات
      if (!courier) {
        return { pending: 0, awaitingAcceptance: 0, cancelRequests: 0, active: 0 };
      }
      const myAreaIds = courier?.areaIds ?? [];
      const myAreaNames = courier?.areas ?? (courier?.area ? [courier.area] : []);

      const pending = await ctx.db
        .query("orders")
        .withIndex("by_status", (q) => q.eq("status", "بانتظار مندوب"))
        .take(100);

      const pendingMine = pending.filter((o) => {
        if (o.areaId && myAreaIds.includes(o.areaId)) return true;
        if (myAreaNames.includes(o.area)) return true;
        return false;
      });

      const assigned = await ctx.db
        .query("orders")
        .withIndex("by_status", (q) => q.eq("status", "بانتظار قبول المندوب"))
        .take(100);

      return {
        pending: pendingMine.length,
        awaitingAcceptance: assigned.filter((o) => o.courierId === userId).length,
        cancelRequests: 0,
        active: 0,
      };
    }

    // العميل: عدد طلباته الجارية
    const mine = await ctx.db
      .query("orders")
      .withIndex("by_customer", (q) => q.eq("customerId", userId))
      .order("desc")
      .take(40);

    return {
      pending: 0,
      awaitingAcceptance: 0,
      cancelRequests: 0,
      active: mine.filter((o) => {
        if (o.createdAt < weekStart) return false;
        // الملغي والمسلّم بيتشالوا بعد ساعة — مفيش سجل طلبات للعميل
        if (o.status === "ملغي") {
          const cancelledAt = o.cancelledAt ?? o.createdAt;
          return now - cancelledAt <= SIXTY_MIN;
        }
        if (o.status !== "تم التسليم") return true;
        const done = o.deliveredAt ?? o.confirmedAt;
        if (!done) return true;
        return now - done <= SIXTY_MIN;
      }).length,
    };
  },
});

// إنشاء طلب من العميل — يظهر لكل مناديب المنطقة كطلب معلّق
export const create = mutation({
  args: {
    area: v.string(),
    areaId: v.optional(v.id("areas")),
    items: v.string(),
    total: v.number(),
    location: v.string(),
    locationLat: v.optional(v.number()),
    locationLng: v.optional(v.number()),
    cashAccepted: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user) throw new Error("المستخدم غير موجود");

    // الحساب المحذوف من لوحة التحكم ممنوع يطلب — لازم يكون عميل مسجّل فعلاً
    if (user.role !== "customer") {
      throw new Error(
        "حسابك غير مسجّل كعميل — تواصل مع إدارة بيرجو لإعادة تفعيل حسابك",
      );
    }

    // موافقة الدفع كاش إجبارية — مفيش طلب من غير موافقة العميل
    if (args.cashAccepted !== true) {
      throw new Error(
        "لازم توافق على الدفع كاش فقط للمندوب قبل إرسال الطلب — التحويل ممنوع نهائياً",
      );
    }

    // المنطقة والموقع إجباريان — حماية إضافية على مستوى الخادم
    if (!args.area.trim()) throw new Error("اختر منطقتك أولاً");
    if (!args.location.trim()) throw new Error("حدد موقع الاستلام أولاً");

    // ===== حماية المنتجات المقفولة =====
    // الفلترة في الشاشة مش كفاية: أي طلب بيوصل هنا لازم يتأكد إن كل منتج
    // فيه لسه مفتوح، وإن السعر المبعوت هو سعر المنتج الحقيقي.
    // لو منتج اتقفل بعد ما العميل حطّه في السلة، الطلب بيترفض برسالة واضحة.
    const allProducts = await ctx.db.query("products").take(500);
    const byName = new Map(allProducts.map((p) => [p.name.trim(), p]));

    const lines = args.items
      .split("،")
      .map((s) => s.trim())
      .filter(Boolean);
    if (lines.length === 0) throw new Error("أضف منتجات إلى السلة أولاً");

    let expectedTotal = 0;
    const closedNames: string[] = [];
    for (const line of lines) {
      const match = line.match(/^(.*?)\s*×\s*(\d+)$/);
      if (!match) throw new Error("صيغة الطلب غير صحيحة — أعد تحميل الصفحة وحاول تاني");
      const name = match[1].trim();
      const qty = parseInt(match[2], 10);
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new Error("عدد المنتجات غير صحيح — أعد تحميل الصفحة وحاول تاني");
      }
      const product = byName.get(name);
      if (!product) {
        throw new Error(`المنتج «${name}» لم يعد متاحاً — احذفه من السلة وحاول تاني`);
      }
      if (product.unavailable) {
        closedNames.push(product.name);
        continue;
      }
      expectedTotal += product.price * qty;
    }

    if (closedNames.length > 0) {
      throw new Error(
        `المنتج «${closedNames.join("، ")}» غير متوفر حالياً — احذفه من السلة عشان تقدر ترسل الطلب`,
      );
    }

    // السعر لازم يطابق أسعار المنتجات الحالية (مفيش تعديل من المتصفح)
    if (Math.abs(expectedTotal - args.total) > 0.5) {
      throw new Error(
        "أسعار المنتجات اتغيرت — أعد تحميل الصفحة وراجع سلتك قبل إرسال الطلب",
      );
    }

    // المنطقة المقفولة مؤقتاً من الإدارة — مفيش طلبات فيها خالص
    const chosenArea = await ctx.db
      .query("areas")
      .withIndex("by_name", (q) => q.eq("name", args.area))
      .first();
    if (chosenArea?.closed) {
      throw new Error(
        "المنطقة المختارة غير متاحة حالياً مؤقتاً — تقدر تختار لوكيشن تاني",
      );
    }

    // الإشعارات اختيارية تماماً — مفيش أي شرط عليها عشان العميل يطلب.
    // الشرط الوحيد هو المنطقة + الموقع.

    // التحقق من أن موقع العميل داخل نطاق المنطقة المختارة
    // لو المنطقة ليها نطاق محدد (مركز + نصف قطر) والعميل حدد إحداثيات، نتحقق من المسافة
    if (args.locationLat !== undefined && args.locationLng !== undefined) {
      const area = await ctx.db
        .query("areas")
        .withIndex("by_name", (q) => q.eq("name", args.area))
        .first();
      if (
        area &&
        area.centerLat !== undefined &&
        area.centerLng !== undefined &&
        area.radiusKm !== undefined &&
        area.radiusKm > 0
      ) {
        const distance = haversineKm(
          args.locationLat,
          args.locationLng,
          area.centerLat,
          area.centerLng,
        );
        if (distance > area.radiusKm) {
          throw new Error(
            `الموقع الذي حددته خارج نطاق منطقة ${args.area}. يرجى اختيار المنطقة الصحيحة أو تحديد موقع داخل النطاق.`,
          );
        }
      }
    }

    // قيد مواعيد التوصيل: حسب الإعدادات المحددة من لوحة التحكم
    const settings = await ctx.db.query("orderSettings").first();
    const openHour = settings?.openHour ?? 12;
    const closeHour = settings?.closeHour ?? 22;

    // الإيقاف المؤقت: لو مفعّل، نرفض أي طلب جديد فوراً
    if (settings?.ordersPaused) {
      throw new Error(
        "نعتذر، تم إيقاف استقبال الطلبات الجديدة مؤقتاً. يرجى المحاولة لاحقاً.",
      );
    }

    // نستخدم توقيت مصر (Africa/Cairo) بدل توقيت الخادم (UTC)
    // عشان المواعيد تتحسب صح بالنسبة للعميل في مصر
    const hour = getCairoHour();

    // التعامل مع الحالة التي يكون فيها الفتح بعد الإغلاق (فترة تمتد عبر منتصف الليل)
    const isOpen =
      openHour < closeHour
        ? hour >= openHour && hour < closeHour
        : hour >= openHour || hour < closeHour;

    if (!isOpen) {
      throw new Error(
        `نعتذر، مواعيد استقبال الطلبات من ${formatHour12(openHour)} حتى ${formatHour12(closeHour)} فقط. يرجى العودة خلال هذه الفترة.`,
      );
    }

    // الطلب يبدأ "بانتظار مندوب" — كل مناديب المنطقة يشوفونه
    const orderId = await ctx.db.insert("orders", {
      customerId: userId,
      customerName: user.name ?? user.email ?? "عميل",
      customerPhone: user.phone ?? "",
      area: args.area,
      areaId: args.areaId,
      items: args.items,
      total: args.total,
      location: args.location,
      locationLat: args.locationLat,
      locationLng: args.locationLng,
      status: "بانتظار مندوب",
      createdAt: Date.now(),
      cashOnlyAccepted: true,
    });

    return orderId;
  },
});

// تقرير طلبات مندوب محدد خلال فترة زمنية (للأدمن)
// يعرض الطلبات المكتملة (تم التسليم) للمندوب خلال الفترة المحددة
export const courierReport = query({
  args: {
    courierId: v.id("users"),
    from: v.number(),
    to: v.number(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) return null;

    // طلبات المندوب المسلّمة بس — من الفهرس المركّب (آخر أسبوع بس)
    const weekStart = Date.now() - WEEK_MS;
    const orders = await ctx.db
      .query("orders")
      .withIndex("by_courier_and_status", (q) =>
        q.eq("courierId", args.courierId).eq("status", "تم التسليم"),
      )
      .order("desc")
      .take(500);

    // فلترة حسب الفترة الزمنية (بحد أقصى أسبوع للخلف)
    const from = Math.max(args.from, weekStart);
    const filtered = orders
      .filter((o) => o.createdAt >= from && o.createdAt <= args.to)
      .sort((a, b) => b.createdAt - a.createdAt);

    const total = filtered.reduce((s, o) => s + o.total, 0);

    return {
      orders: filtered,
      count: filtered.length,
      total,
    };
  },
});

// التقرير اليومي لكل مندوب: عدد المشاوير + إجمالي التحصيل + خصم التوصيل + الصافي
// يحسب الطلبات المسلّمة اليوم فقط (من بداية اليوم الحالي)
export const dailyCourierReport = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) return null;

    // بداية اليوم الحالي (منتصف الليل)
    const now = new Date();
    const startOfDay = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();

    // ثمن التوصيل الحالي
    const settings = await ctx.db.query("orderSettings").first();
    const deliveryFee = settings?.deliveryFee ?? 250;

    // نقرأ الطلبات المسلّمة النهاردة بس من الفهرس المركّب
    // (وبحد أقصى أسبوع للخلف — توفير استهلاك البيانات)
    const weekStart = Date.now() - WEEK_MS;
    const orders = await ctx.db
      .query("orders")
      .withIndex("by_status_and_deliveredAt", (q) =>
        q.eq("status", "تم التسليم").gte("deliveredAt", Math.max(startOfDay, weekStart)),
      )
      .take(1000);
    const deliveredToday = orders.filter(
      (o) =>
        (o.deliveredAt ?? o.confirmedAt) &&
        (o.deliveredAt ?? o.confirmedAt)! >= startOfDay,
    );

    // تجميع حسب المندوب
    const map = new Map<
      string,
      { courierId?: string; name: string; trips: number; collected: number }
    >();

    deliveredToday.forEach((o) => {
      const key = o.courierId ?? o.courierName ?? "بدون مندوب";
      const existing = map.get(key) ?? {
        courierId: o.courierId,
        name: o.courierName ?? "بدون مندوب",
        trips: 0,
        collected: 0,
      };
      existing.trips += 1;
      existing.collected += o.total;
      map.set(key, existing);
    });

    const couriers = Array.from(map.values())
      .map((c) => ({
        ...c,
        deliveryTotal: c.trips * deliveryFee,
        net: c.collected - c.trips * deliveryFee,
      }))
      .sort((a, b) => b.trips - a.trips);

    return {
      deliveryFee,
      couriers,
      totalTrips: deliveredToday.length,
      totalCollected: deliveredToday.reduce((s, o) => s + o.total, 0),
    };
  },
});

// ملخص اليوم للمندوب الحالي: عدد مشاويره + تحصيلاته + خصم التوصيل + الصافي
// يظهر للمندوب في آخر اليوم (الطلبات المسلّمة اليوم فقط)
export const myDailySummary = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get(userId);
    if (!user) return null;

    // حساب محذوف من لوحة التحكم — مفيش ملخص
    if (!user.isAdmin) {
      if (user.role === "courier") {
        const c = await ctx.db
          .query("couriers")
          .withIndex("by_user", (q) => q.eq("userId", userId))
          .first();
        if (!c) return null;
      } else if (user.role === "customer") {
        const acc = await ctx.db
          .query("authAccounts")
          .withIndex("userIdAndProvider", (q) => q.eq("userId", userId))
          .first();
        if (!acc) return null;
      } else {
        return null;
      }
    }

    // بداية اليوم الحالي (منتصف الليل)
    const now = new Date();
    const startOfDay = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();

    // ثمن التوصيل الحالي
    const settings = await ctx.db.query("orderSettings").first();
    const deliveryFee = settings?.deliveryFee ?? 250;

    // طلبات هذا المندوب المسلّمة اليوم — من الفهرس المركّب مباشرة
    // (وبحد أقصى أسبوع للخلف — توفير استهلاك البيانات)
    const weekStart = Date.now() - WEEK_MS;
    // بنقرأ المسلّم النهاردة بس من الفهرس (بوقت التسليم) بدل كل طلباته المسلّمة
    const orders = await ctx.db
      .query("orders")
      .withIndex("by_courier_status_deliveredAt", (q) =>
        q
          .eq("courierId", userId)
          .eq("status", "تم التسليم")
          .gte("deliveredAt", startOfDay),
      )
      .take(300);
    const recentOrders = orders.filter(
      (o) => (o.deliveredAt ?? o.confirmedAt ?? o.createdAt) >= weekStart,
    );

    const deliveredToday = recentOrders.filter(
      (o) =>
        (o.deliveredAt ?? o.confirmedAt) &&
        (o.deliveredAt ?? o.confirmedAt)! >= startOfDay,
    );

    const trips = deliveredToday.length;
    const collected = deliveredToday.reduce((s, o) => s + o.total, 0);
    const deliveryTotal = trips * deliveryFee;
    const net = collected - deliveryTotal;

    // تفصيل التحصيل: كاش و تحويل
    // الطلبات القديمة (قبل إضافة طريقة الدفع) بنحسبها كاش لأن ده الافتراضي
    let cash = 0;
    let transfer = 0;
    let cashCount = 0;
    let transferCount = 0;
    deliveredToday.forEach((o) => {
      const c = o.cashAmount ?? (o.paymentMethod === "تحويل" ? 0 : o.total);
      const t = o.transferAmount ?? (o.paymentMethod === "تحويل" ? o.total : 0);
      cash += c;
      transfer += t;
      if (c > 0) cashCount += 1;
      if (t > 0) transferCount += 1;
    });

    return {
      deliveryFee,
      trips,
      collected,
      deliveryTotal,
      net,
      cash,
      transfer,
      cashCount,
      transferCount,
    };
  },
});

// إحصائيات مالية للأدمن (الدخل + أداء المناديب)
export const stats = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) return null;

    // نقرأ الطلبات المسلّمة بس (اللي ليها مندوب) من الفهرس المركّب
    // بدل قراءة 1000 طلب كامل وتصفيتهم في الذاكرة
    // وبنحدّد آخر أسبوع بس — أي حاجة أقدم مش بتتحمّل
    const weekStart = Date.now() - WEEK_MS;
    const orders = await ctx.db
      .query("orders")
      .withIndex("by_status_and_deliveredAt", (q) =>
        q.eq("status", "تم التسليم").gte("deliveredAt", weekStart),
      )
      .order("desc")
      .take(1000);
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const week = 7 * day;
    const month = 30 * day;
    const year = 365 * day;

    // الطلبات المسلّمة فقط، وليها مندوب فعلاً (نتجاهل أي طلب بدون مندوب)
    const delivered = orders.filter((o) => o.courierId);

    const sumIn = (ms: number) =>
      delivered
        .filter((o) => now - (o.deliveredAt ?? o.confirmedAt ?? o.createdAt) <= ms)
        .reduce((s, o) => s + o.total, 0);

    const countIn = (ms: number) =>
      delivered.filter(
        (o) => now - (o.deliveredAt ?? o.confirmedAt ?? o.createdAt) <= ms,
      ).length;

    // تجميع حسب المندوب
    const courierMap = new Map<
      string,
      { name: string; orders: number; revenue: number }
    >();

    delivered.forEach((o) => {
      const key = o.courierName ?? "مندوب";
      const existing = courierMap.get(key) ?? {
        name: key,
        orders: 0,
        revenue: 0,
      };
      existing.orders += 1;
      existing.revenue += o.total;
      courierMap.set(key, existing);
    });

    const couriers = Array.from(courierMap.values()).sort(
      (a, b) => b.revenue - a.revenue,
    );

    return {
      total: {
        day: sumIn(day),
        week: sumIn(week),
        month: sumIn(month),
        year: sumIn(year),
      },
      counts: {
        day: countIn(day),
        week: countIn(week),
        month: countIn(month),
        year: countIn(year),
      },
      couriers,
    };
  },
});

// تحديث حالة الطلب (المندوب أو الأدمن)
export const updateStatus = mutation({
  args: { id: v.id("orders"), status: v.string() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user) throw new Error("المستخدم غير موجود");

    const order = await ctx.db.get(args.id);
    if (!order) throw new Error("الطلب غير موجود");

    const isCourier = order.courierId === userId;
    const isAdmin = user.isAdmin;
    if (!isCourier && !isAdmin) throw new Error("ليس لديك صلاحية لتعديل الطلب");
    // المندوب المحذوف من لوحة التحكم ممنوع يعدّل أي طلب
    if (isCourier && !isAdmin && user.role !== "courier") {
      throw new Error("حسابك غير مسجّل كمندوب — تواصل مع إدارة بيرجو");
    }

    // عند التحويل إلى "تم التسليم" نسجل وقت التسليم الفعلي
    // (بنصفّر أي وقت تسليم قديم لو الطلب رجع لحالة تانية بعدين)
    const patch: {
      status: string;
      confirmedAt?: number;
      deliveredAt?: number;
    } = {
      status: args.status,
    };
    if (args.status === "تم التسليم") {
      // لو الأدمن بيسلّم طلب قديم (من يوم سابق)، بنسجّل التسليم بتاريخ الطلب
      // الأصلي مش بتاريخ الضغط — عشان الحسابات والتقارير متتلغبطش
      const now = Date.now();
      const isOldOrder = cairoDayKey(order.createdAt) !== cairoDayKey(now);
      const stamp = isAdmin && isOldOrder ? order.createdAt : now;
      patch.confirmedAt = stamp;
      patch.deliveredAt = stamp;
    } else {
      patch.deliveredAt = undefined;
    }

    await ctx.db.patch(args.id, patch);

    // إشعار حقيقي للعميل عند تغيّر حالة طلبه
    if (order.customerId && order.customerId !== userId) {
      const titles: Record<string, string> = {
        "تم التجهيز": "تم تجهيز طلبك",
        "جاري التوصيل": "المندوب قبل طلبك",
        "وصل المندوب": "المندوب وصل عندك",
        "تم التسليم": "تم تسليم طلبك",
        "ملغي": "تم إلغاء طلبك",
      };
      const title = titles[args.status];
      if (title) {
        await ctx.scheduler.runAfter(0, internal.push.sendToUser, {
          userId: order.customerId,
          title,
          body:
            args.status === "وصل المندوب"
              ? "المندوب في انتظارك — اخرج لاستلام طلبك"
              : `حالة طلبك الآن: ${args.status}`,
          url: "/portal",
          tag: `order-${args.id}`,
        });
      }
    }
  },
});

// قبول الطلب من المندوب — أول مندوب يقبل ياخد الطلب، والباقي يتشال منهم
// "تم استلام الأوردر" يتحول مباشرة إلى "جاري التوصيل"
export const acceptOrder = mutation({
  args: { id: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user) throw new Error("المستخدم غير موجود");

    const order = await ctx.db.get(args.id);
    if (!order) throw new Error("الطلب غير موجود");

    // المندوب فقط (أو الأدمن) يقبل الطلب
    if (user.role !== "courier" && !user.isAdmin) {
      throw new Error("ليس لديك صلاحية لقبول الطلب");
    }

    // لازم يكون للمندوب سجل في صفحة المناديب — الحساب المحذوف ميقدرش يقبل
    if (!user.isAdmin) {
      const myCourier = await ctx.db
        .query("couriers")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();
      if (!myCourier) {
        throw new Error(
          "حسابك غير مسجّل في قائمة المناديب — تواصل مع إدارة بيرجو",
        );
      }
    }

    // الطلب لازم يكون معلّق (بانتظار مندوب) أو محوّل/مُسند (بانتظار قبول المندوب)
    const isPending = order.status === "بانتظار مندوب";
    const isAwaitingAcceptance =
      order.status === "بانتظار قبول المندوب" && order.pendingAcceptance === true;

    if (!isPending && !isAwaitingAcceptance) {
      throw new Error("هذا الطلب تم قبوله بالفعل من مندوب آخر");
    }

    // لو الطلب محوّل/مُسند لمندوب محدد، لازم يكون هو نفسه اللي يقبله
    if (isAwaitingAcceptance && order.courierId && order.courierId !== userId) {
      throw new Error("هذا الطلب مُسند لمندوب آخر");
    }

    // جلب بيانات المندوب لتسجيل اسمه ورقمه
    const courier = await ctx.db
      .query("couriers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    // تخصيص الطلب لهذا المندوب + تحويله لجاري التوصيل
    await ctx.db.patch(args.id, {
      courierId: userId,
      courierName: courier?.name ?? user.name ?? "مندوب",
      courierPhone: courier?.phone ?? user.phone ?? "",
      status: "جاري التوصيل",
      pendingAcceptance: false,
      acceptedAt: Date.now(),
    });

    // لو الطلب كان محوّل/مُسند، نسجّل إشعار في المحادثة ليظهر للأدمن
    // إن المندوب الجديد قبل الطلب فعلاً
    if (isAwaitingAcceptance) {
      await ctx.db.insert("messages", {
        orderId: args.id,
        senderId: userId,
        senderName: courier?.name ?? user.name ?? "مندوب",
        senderRole: "courier",
        text: `تم قبول الطلب من قبل المندوب ${courier?.name ?? user.name ?? "المندوب"} وبدأ التوصيل.`,
        createdAt: Date.now(),
      });
    }

    // إشعار حقيقي للعميل إن المندوب قبل طلبه
    if (order.customerId && order.customerId !== userId) {
      await ctx.scheduler.runAfter(0, internal.push.sendToUser, {
        userId: order.customerId,
        title: "المندوب قبل طلبك",
        body: "طلبك جاري توصيله لك الآن",
        url: "/portal",
        tag: `order-${args.id}`,
      });
    }
  },
});

// المندوب يبدأ التوصيل (داس على اللوكيشن)
export const startDelivery = mutation({
  args: { id: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user) throw new Error("المستخدم غير موجود");

    const order = await ctx.db.get(args.id);
    if (!order) throw new Error("الطلب غير موجود");

    const isCourier = order.courierId === userId;
    const isAdmin = user.isAdmin;
    if (!isCourier && !isAdmin) throw new Error("ليس لديك صلاحية");
    if (isCourier && !isAdmin && user.role !== "courier") {
      throw new Error("حسابك غير مسجّل كمندوب — تواصل مع إدارة بيرجو");
    }

    await ctx.db.patch(args.id, { status: "جاري التوصيل" });
  },
});

// المندوب وصل عند العميل
export const arrivedAtLocation = mutation({
  args: { id: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user) throw new Error("المستخدم غير موجود");

    const order = await ctx.db.get(args.id);
    if (!order) throw new Error("الطلب غير موجود");

    const isCourier = order.courierId === userId;
    const isAdmin = user.isAdmin;
    if (!isCourier && !isAdmin) throw new Error("ليس لديك صلاحية");
    if (isCourier && !isAdmin && user.role !== "courier") {
      throw new Error("حسابك غير مسجّل كمندوب — تواصل مع إدارة بيرجو");
    }

    await ctx.db.patch(args.id, { status: "وصل المندوب" });
  },
});

// المندوب سلّم الطرد للعميل — يتحول الطلب إلى "تم التسليم"
export const confirmDelivery = mutation({
  args: {
    id: v.id("orders"),
    paymentMethod: v.optional(v.string()),
    transferAmount: v.optional(v.number()),
    cashAmount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user) throw new Error("المستخدم غير موجود");

    const order = await ctx.db.get(args.id);
    if (!order) throw new Error("الطلب غير موجود");

    // المندوب المخصص له الطلب (أو الأدمن) فقط
    const isCourier = order.courierId === userId;
    const isAdmin = user.isAdmin;
    if (!isCourier && !isAdmin) throw new Error("ليس لديك صلاحية لتسليم الطلب");
    if (isCourier && !isAdmin && user.role !== "courier") {
      throw new Error("حسابك غير مسجّل كمندوب — تواصل مع إدارة بيرجو");
    }

    // حماية من الضغط بالغلط: لا يمكن تسليم الطلب إلا بعد وصول المندوب فعلياً
    // (يجب أن يكون قد ضغط "وصلت عند العميل" أولاً)
    if (!isAdmin && order.status !== "وصل المندوب") {
      throw new Error(
        "يجب عليك التسليم للعميل أولاً — اضغط زر (وصلت عند العميل) بعد ما توصل فعلاً، وبعدها سجّل التسليم",
      );
    }

    // التسليم لازم يكون في نفس يوم شغل الطلب (بيبدأ 2 صباحاً) —
    // التسليم في يوم تاني بيبوّظ الحسابات
    if (
      !isAdmin &&
      courierWorkDayKey(order.createdAt) !== courierWorkDayKey(Date.now())
    ) {
      throw new Error(
        "لا يمكن تسجيل التسليم — هذا الطلب من يوم سابق. التسليم لازم يكون في نفس يوم الطلب. تواصل مع الإدارة.",
      );
    }

    const now = Date.now();

    // طريقة الدفع: كاش أو تحويل — بنسجل المبلغ المدفوع بكل طريقة
    // لو المندوب اختار تحويل، مبلغ التحويل هو اللي بيدخله والباقي كاش (والعكس)
    const method = args.paymentMethod;
    let cashAmount: number | undefined;
    let transferAmount: number | undefined;
    if (method === "كاش") {
      cashAmount = args.cashAmount ?? order.total;
      transferAmount = Math.max(0, order.total - cashAmount);
    } else if (method === "تحويل") {
      transferAmount = args.transferAmount ?? order.total;
      cashAmount = Math.max(0, order.total - transferAmount);
    }

    await ctx.db.patch(args.id, {
      status: "تم التسليم",
      confirmedAt: now,
      deliveredAt: now,
      paymentMethod: method,
      cashAmount,
      transferAmount,
    });
  },
});

// العميل رد "تمام، جاي" — يوقف الجرس عنده ويبعت إشعار للمندوب
export const customerResponded = mutation({
  args: { id: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user) throw new Error("المستخدم غير موجود");

    const order = await ctx.db.get(args.id);
    if (!order) throw new Error("الطلب غير موجود");

    // العميل فقط (أو الأدمن)
    const isCustomer = order.customerId === userId;
    const isAdmin = user.isAdmin;
    if (!isCustomer && !isAdmin) throw new Error("ليس لديك صلاحية");

    await ctx.db.patch(args.id, {
      customerRespondedAt: Date.now(),
    });
  },
});

// طلب إلغاء من العميل — يتطلب سبب الإلغاء
// الطلب لا يُلغى فوراً: يُسجّل "طلب إلغاء" بانتظار موافقة الإدارة
// عشان الإدارة تكلم العميل الأول وتحاول تحل المشكلة
export const cancelOrder = mutation({
  args: { id: v.id("orders"), reason: v.string() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user) throw new Error("المستخدم غير موجود");

    const order = await ctx.db.get(args.id);
    if (!order) throw new Error("الطلب غير موجود");

    // العميل فقط (أو الأدمن) يطلب الإلغاء
    const isCustomer = order.customerId === userId;
    const isAdmin = user.isAdmin;
    if (!isCustomer && !isAdmin) throw new Error("ليس لديك صلاحية لإلغاء الطلب");

    // لا يمكن إلغاء طلب تم تسليمه أو إلغاؤه بالفعل
    if (order.status === "تم التسليم") {
      throw new Error("لا يمكن إلغاء طلب تم تسليمه بالفعل");
    }
    if (order.status === "ملغي") {
      throw new Error("هذا الطلب ملغي بالفعل");
    }
    if (order.cancelRequested) {
      throw new Error("طلب الإلغاء مُرسل بالفعل — بانتظار موافقة الإدارة");
    }

    const reason = args.reason.trim();
    if (!reason) throw new Error("يرجى كتابة سبب الإلغاء");

    // تسجيل طلب الإلغاء فقط — الحالة لا تتغير إلا بموافقة الإدارة
    await ctx.db.patch(args.id, {
      cancelRequested: true,
      cancelRequestedAt: Date.now(),
      cancelReason: reason,
      cancelRejectedAt: undefined,
      cancelRejectReason: undefined,
    });

    // إشعار في محادثة الطلب ليظهر للمندوب والأدمن والدعم
    await ctx.db.insert("messages", {
      orderId: args.id,
      senderId: userId,
      senderName: user.name ?? user.email ?? "عميل",
      senderRole: "customer",
      text: `طلب العميل إلغاء الطلب.\nسبب الإلغاء: ${reason}\nبانتظار موافقة الإدارة.`,
      createdAt: Date.now(),
    });
  },
});

// موافقة الإدارة على طلب الإلغاء — يحوّل الطلب إلى "ملغي"
export const approveCancel = mutation({
  args: { id: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    const order = await ctx.db.get(args.id);
    if (!order) throw new Error("الطلب غير موجود");
    if (order.status === "ملغي") throw new Error("هذا الطلب ملغي بالفعل");

    await ctx.db.patch(args.id, {
      status: "ملغي",
      cancelledAt: Date.now(),
      cancelRequested: false,
    });

    await ctx.db.insert("messages", {
      orderId: args.id,
      senderId: userId,
      senderName: "الإدارة",
      senderRole: "admin",
      text: "تمت الموافقة على إلغاء الطلب من قبل الإدارة.",
      createdAt: Date.now(),
    });
  },
});

// إلغاء الأدمن لأي طلب فوراً — بدون انتظار موافقة
export const adminCancel = mutation({
  args: { id: v.id("orders"), reason: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    const order = await ctx.db.get(args.id);
    if (!order) throw new Error("الطلب غير موجود");
    if (order.status === "ملغي") throw new Error("هذا الطلب ملغي بالفعل");

    const note = (args.reason ?? "").trim();

    await ctx.db.patch(args.id, {
      status: "ملغي",
      cancelledAt: Date.now(),
      cancelRequested: false,
      cancelReason: note || order.cancelReason || "تم الإلغاء من الإدارة",
    });

    await ctx.db.insert("messages", {
      orderId: args.id,
      senderId: userId,
      senderName: "الإدارة",
      senderRole: "admin",
      text: note
        ? `تم إلغاء الطلب من الإدارة.\nالسبب: ${note}`
        : "تم إلغاء الطلب من الإدارة.",
      createdAt: Date.now(),
    });
  },
});

// رفض الإدارة لطلب الإلغاء — الطلب يكمل مساره الطبيعي
export const rejectCancel = mutation({
  args: { id: v.id("orders"), reason: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    const order = await ctx.db.get(args.id);
    if (!order) throw new Error("الطلب غير موجود");

    const note = (args.reason ?? "").trim();

    await ctx.db.patch(args.id, {
      cancelRequested: false,
      cancelRejectedAt: Date.now(),
      cancelRejectReason: note || undefined,
    });

    await ctx.db.insert("messages", {
      orderId: args.id,
      senderId: userId,
      senderName: "الإدارة",
      senderRole: "admin",
      text: note
        ? `تم رفض طلب الإلغاء — الطلب مستمر.\nملاحظة الإدارة: ${note}`
        : "تم رفض طلب الإلغاء — الطلب مستمر.",
      createdAt: Date.now(),
    });
  },
});

// تحويل طلب من مندوب إلى مندوب آخر (للأدمن فقط)
// - يُنقل الطلب للمندوب الجديد مباشرة (مخصص له، مش "بانتظار مندوب" عشان مياخدوش غيره)
// - يُسجّل إشعار اعتذار للعميل في المحادثة
// - يُسجّل إشعار للمندوب الجديد في المحادثة
export const transferOrder = mutation({
  args: {
    id: v.id("orders"),
    newCourierId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية لتحويل الطلب");

    const order = await ctx.db.get(args.id);
    if (!order) throw new Error("الطلب غير موجود");

    // لا يمكن تحويل طلب تم تسليمه أو إلغاؤه
    if (order.status === "تم التسليم") {
      throw new Error("لا يمكن تحويل طلب تم تسليمه بالفعل");
    }
    if (order.status === "ملغي") {
      throw new Error("لا يمكن تحويل طلب ملغي");
    }

    // لا يمكن التحويل لنفس المندوب الحالي
    if (order.courierId === args.newCourierId) {
      throw new Error("الطلب مُسند بالفعل لهذا المندوب");
    }

    // جلب بيانات المندوب الجديد
    const newCourier = await ctx.db
      .query("couriers")
      .withIndex("by_user", (q) => q.eq("userId", args.newCourierId))
      .first();
    const newCourierUser = await ctx.db.get(args.newCourierId);

    const newCourierName =
      newCourier?.name ?? newCourierUser?.name ?? newCourierUser?.email ?? "مندوب";
    const newCourierPhone =
      newCourier?.phone ?? newCourierUser?.phone ?? "";

    // اسم المندوب القديم (للعرض في الإشعارات)
    const oldCourierName = order.courierName ?? "المندوب السابق";

    // نقل الطلب للمندوب الجديد — لكن المندوب لازم يقبله الأول
    // الطلب يتحول لحالة "بانتظار قبول المندوب" (مخصص للمندوب الجديد فقط)
    // ولا يبدأ التوصيل إلا بعد ما يقبله المندوب بنفسه
    await ctx.db.patch(args.id, {
      courierId: args.newCourierId,
      courierName: newCourierName,
      courierPhone: newCourierPhone,
      status: "بانتظار قبول المندوب",
      pendingAcceptance: true,
      acceptedAt: undefined,
      // تصفير وقت التسليم القديم — عشان الفلوس تتحسب للمندوب الجديد بس
      // من لحظة ما هو نفسه يسلّم الطلب
      confirmedAt: undefined,
      deliveredAt: undefined,
    });

    // إشعار اعتذار للعميل في المحادثة
    await ctx.db.insert("messages", {
      orderId: args.id,
      senderId: userId,
      senderName: "الإدارة",
      senderRole: "admin",
      text: `نعتذر لك، تم تغيير المندوب لظروف ما. سيصلك مندوب جديد في أسرع وقت ممكن لوصول طلبك في ميعاده.`,
      createdAt: Date.now(),
    });

    // إشعار للمندوب الجديد في المحادثة
    await ctx.db.insert("messages", {
      orderId: args.id,
      senderId: userId,
      senderName: "الإدارة",
      senderRole: "admin",
      text: `تم تحويل هذا الطلب إليك من ${oldCourierName}. يرجى متابعة التوصيل في أسرع وقت.`,
      createdAt: Date.now(),
    });
  },
});

// إعادة إرسال الطلب لنفس المندوب اللي لسه مقبلوش (للأدمن فقط)
// - الطلب يفضل مخصص لنفس المندوب ونفس الحالة "بانتظار قبول المندوب"
// - بنسجّل وقت إعادة الإرسال عشان يبان للمندوب إن الطلب اتبعتله تاني
// - بنبعت رسالة جديدة في المحادثة كتذكير للمندوب
export const resendToCourier = mutation({
  args: { id: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية لإعادة الإرسال");

    const order = await ctx.db.get(args.id);
    if (!order) throw new Error("الطلب غير موجود");

    if (order.status === "تم التسليم" || order.status === "ملغي") {
      throw new Error("الطلب خلص — مينفعش تبعته تاني");
    }
    if (!order.courierId) {
      throw new Error("الطلب مش مسند لمندوب — استخدم زرار «إسناد» الأول");
    }
    if (order.status !== "بانتظار قبول المندوب") {
      throw new Error("المندوب قبل الطلب بالفعل — مفيش داعي لإعادة الإرسال");
    }

    const now = Date.now();
    await ctx.db.patch(args.id, {
      status: "بانتظار قبول المندوب",
      pendingAcceptance: true,
      acceptedAt: undefined,
      resentAt: now,
    });

    await ctx.db.insert("messages", {
      orderId: args.id,
      senderId: userId,
      senderName: "الإدارة",
      senderRole: "admin",
      text: `تذكير: الطلب ده لسه مستني قبولك. من فضلك افتح الطلب واقبله عشان تبدأ التوصيل.`,
      createdAt: now,
    });

    return { courierName: order.courierName ?? "المندوب" };
  },
});

// تصفير الطلبات القديمة نهائياً (للأدمن فقط)
// - أي طلب أقدم من بداية يوم أمس (11 صباحاً) — بأي حالة — بيتحذف نهائياً
//   مع رسايله، عشان مفيش طلبات قديمة تتخزن ولا تظهر في أي عدّاد
// - بنلف على دفعات (batch) عشان العملية متتجاوزش حد الوقت لو العدد كبير
export const purgeStuckOrders = mutation({
  args: { batch: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية لحذف الطلبات");

    // الحد: بداية يوم أمس (11 صباحاً) — أي طلب أقدم من كده بيتحذف
    const now = new Date();
    const cutoff = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
      11,
    ).getTime();
    const limit = Math.min(Math.max(args.batch ?? 200, 1), 500);
    const allStatuses = [
      "بانتظار مندوب",
      "بانتظار قبول المندوب",
      "تم التجهيز",
      "جاري التوصيل",
      "وصل المندوب",
      "تم التسليم",
      "ملغي",
    ];

    let deleted = 0;
    let hasMore = false;

    for (const st of allStatuses) {
      if (deleted >= limit) {
        hasMore = true;
        break;
      }
      const rows = await ctx.db
        .query("orders")
        .withIndex("by_status", (q) => q.eq("status", st))
        .order("asc")
        .take(2000);
      const old = rows.filter((o) => o.createdAt < cutoff);
      if (old.length === 0) continue;

      for (const o of old) {
        if (deleted >= limit) {
          hasMore = true;
          break;
        }
        // نحذف رسايل الطلب الأول عشان ميفضلش بيانات معلّقة
        const msgs = await ctx.db
          .query("messages")
          .withIndex("by_order", (q) => q.eq("orderId", o._id))
          .take(200);
        for (const m of msgs) await ctx.db.delete(m._id);
        await ctx.db.delete(o._id);
        deleted++;
      }
    }

    return { deleted, hasMore };
  },
});

// تأكيد الاستلام من العميل
export const confirmReceipt = mutation({
  args: { id: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user) throw new Error("المستخدم غير موجود");

    const order = await ctx.db.get(args.id);
    if (!order) throw new Error("الطلب غير موجود");

    // العميل فقط (أو الأدمن) يؤكد الاستلام
    const isCustomer = order.customerId === userId;
    const isAdmin = user.isAdmin;
    if (!isCustomer && !isAdmin) throw new Error("ليس لديك صلاحية لتأكيد الاستلام");

    // لو الأدمن بيأكد استلام طلب قديم، بنسجّل التسليم بتاريخ الطلب الأصلي
    // مش بتاريخ الضغط — عشان الحسابات متتلغبطش
    const now = Date.now();
    const isOldOrder = cairoDayKey(order.createdAt) !== cairoDayKey(now);
    const stamp = isAdmin && isOldOrder ? order.createdAt : now;
    await ctx.db.patch(args.id, {
      status: "تم التسليم",
      confirmedAt: stamp,
      deliveredAt: stamp,
    });
  },
});
