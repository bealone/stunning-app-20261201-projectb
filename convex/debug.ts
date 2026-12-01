import { query } from "./_generated/server";
import { v } from "convex/values";
import { normalizePhone } from "./phone";

// فحص شامل لبيانات الاتصال الخاصة بمندوب معيّن (للتشخيص فقط)
// بيرجّع: رقم المندوب في جدول المناديب، رقمه في حساب المستخدم،
// وأرقام العملاء في طلباته، وهل الأرقام صحيحة بعد التصحيح أم لا.
export const inspectCourier = query({
  args: { username: v.string() },
  handler: async (ctx, args) => {
    const uname = args.username.trim().toLowerCase();

    // 1) حساب المستخدم — بحث مباشر بالفهرس بدل تحميل كل المستخدمين
    const user =
      (await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", uname))
        .first()) ?? null;

    // 2) سجل المندوب
    const courier = user
      ? await ctx.db
          .query("couriers")
          .withIndex("by_user", (q) => q.eq("userId", user._id))
          .first()
      : null;

    // 3) طلباته — من فهرس المندوب مباشرة
    const myOrders = courier?.userId
      ? await ctx.db
          .query("orders")
          .withIndex("by_courier", (q) => q.eq("courierId", courier.userId))
          .order("desc")
          .take(10)
      : [];

    const settings = await ctx.db.query("orderSettings").first();

    return {
      found: Boolean(user || courier),
      user: user
        ? {
            id: user._id,
            email: user.email ?? null,
            name: user.name ?? null,
            role: user.role ?? null,
            phoneRaw: user.phone ?? null,
            phoneNormalized: user.phone ? normalizePhone(user.phone) : null,
          }
        : null,
      courier: courier
        ? {
            id: courier._id,
            name: courier.name,
            phoneRaw: courier.phone ?? null,
            phoneNormalized: courier.phone ? normalizePhone(courier.phone) : null,
            userId: courier.userId ?? null,
            status: courier.status ?? null,
          }
        : null,
      ordersCount: myOrders.length,
      orders: myOrders.slice(0, 10).map((o) => ({
        id: o._id,
        status: o.status,
        customerName: o.customerName,
        customerPhoneRaw: o.customerPhone ?? null,
        customerPhoneNormalized: o.customerPhone
          ? normalizePhone(o.customerPhone)
          : null,
        courierPhoneRaw: o.courierPhone ?? null,
      })),
      twilioNumber: process.env.TWILIO_PHONE_NUMBER ?? null,
      hasTwilioSid: Boolean(process.env.TWILIO_ACCOUNT_SID),
      hasTwilioToken: Boolean(process.env.TWILIO_AUTH_TOKEN),
      siteUrl: process.env.CONVEX_SITE_URL ?? null,
      deliveryFee: settings?.deliveryFee ?? null,
    };
  },
});
