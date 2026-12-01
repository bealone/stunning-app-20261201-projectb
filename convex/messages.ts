import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";

export const listByOrder = query({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const user = await ctx.db.get(userId);
    if (!user) return [];

    const order = await ctx.db.get(args.orderId);
    if (!order) return [];

    // حساب محذوف من لوحة التحكم — مفيش محادثات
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

    // المحادثة خاصة بين العميل والمندوب المسؤول عن الطلب فقط.
    // الأدمن لا يرى رسائل العملاء نهائياً.
    const isParticipant =
      order.customerId === userId || order.courierId === userId;
    if (!isParticipant) return [];

    const list = await ctx.db
      .query("messages")
      .withIndex("by_order", (q) => q.eq("orderId", args.orderId))
      .order("desc")
      .take(100);

    // نرجّعهم بالترتيب الصحيح (الأقدم أولاً) عشان الشات يظهر صح
    list.reverse();

    // إخفاء اسم العميل الحقيقي في الرسائل القديمة كمان
    return list.map((m) =>
      m.senderRole === "customer"
        ? { ...m, senderName: "عميل بيرجو" }
        : m.senderRole === "admin"
          ? { ...m, senderName: "إدارة بيرجو" }
          : m,
    );
  },
});

// آخر رسالة في كل محادثة تخص المستخدم الحالي — للتنبيه على الشاشة
export const inbox = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const user = await ctx.db.get(userId);
    if (!user) return [];

    // بنقرا طلبات المستخدم بس (من الفهرس) — الأدمن مالوش محادثات
    const asCustomer = await ctx.db
      .query("orders")
      .withIndex("by_customer", (q) => q.eq("customerId", userId))
      .order("desc")
      .take(40);
    const asCourier = await ctx.db
      .query("orders")
      .withIndex("by_courier", (q) => q.eq("courierId", userId))
      .order("desc")
      .take(40);
    const seen = new Set<string>();
    const mine = [...asCustomer, ...asCourier].filter((o) => {
      if (seen.has(o._id)) return false;
      seen.add(o._id);
      return true;
    });

    const result: {
      _id: string;
      orderId: string;
      senderId: string;
      senderRole: string;
      text: string;
      createdAt: number;
    }[] = [];

    for (const o of mine) {
      const last = await ctx.db
        .query("messages")
        .withIndex("by_order", (q) => q.eq("orderId", o._id))
        .order("desc")
        .first();
      if (!last) continue;
      result.push({
        _id: last._id,
        orderId: last.orderId,
        senderId: last.senderId,
        senderRole: last.senderRole,
        text: last.text,
        createdAt: last.createdAt,
      });
    }

    return result;
  },
});

export const send = mutation({
  args: { orderId: v.id("orders"), text: v.string() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user) throw new Error("المستخدم غير موجود");

    const order = await ctx.db.get(args.orderId);
    if (!order) throw new Error("الطلب غير موجود");

    // الأدمن لا يشارك في محادثات العملاء — المحادثة بين العميل والمندوب فقط
    const isParticipant =
      order.customerId === userId || order.courierId === userId;
    if (!isParticipant) throw new Error("ليس لديك صلاحية للمراسلة");

    // منع كتابة أرقام الموبايل (10 أو 11 رقم متتالي) — عربي أو إنجليزي
    // بنحوّل الأرقام العربية لإنجليزية ونشيل الفواصل قبل الفحص
    const normalized = args.text
      .replace(/[٠-٩]/g, (ch) => String("٠١٢٣٤٥٦٧٨٩".indexOf(ch)))
      .replace(/[۰-۹]/g, (ch) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(ch)))
      .replace(/[\s\-_.()\u200c\u200f\u200e]/g, "");
    if (/\d{10,}/.test(normalized)) {
      throw new Error(
        "ممنوع كتابة أرقام موبايل في المحادثة — حفاظاً على خصوصيتك التواصل بيتم من خلال النظام فقط",
      );
    }

    const role = order.courierId === userId ? "courier" : "customer";

    // اسم العميل لا يظهر أبداً في المحادثة — يظهر باسم مستعار
    const senderName =
      role === "customer"
        ? "عميل بيرجو"
        : role === "courier"
          ? (user.name ?? "مندوب بيرجو")
          : "إدارة بيرجو";

    await ctx.db.insert("messages", {
      orderId: args.orderId,
      senderId: userId,
      senderName,
      senderRole: role,
      text: args.text.trim(),
      createdAt: Date.now(),
    });

    // إشعار حقيقي للطرف التاني — الجرس يرن حتى لو الموقع مقفول
    const preview =
      args.text.trim().length > 80
        ? `${args.text.trim().slice(0, 80)}…`
        : args.text.trim();

    const targets: string[] = [];
    if (order.customerId && order.customerId !== userId) {
      targets.push(order.customerId);
    }
    if (order.courierId && order.courierId !== userId) {
      targets.push(order.courierId);
    }

    // إشعارات المحادثة للعميل والمندوب بس — الأدمن مالوش محادثات
    // (عشان ميتكررش عنده إشعارات مش بتخصه)
    for (const target of targets) {
      const targetUser = await ctx.db.get(target as any);
      if (!targetUser || (targetUser as any).isAdmin) continue;
      await ctx.scheduler.runAfter(0, internal.push.sendToUser, {
        userId: target as any,
        title: role === "customer" ? "رسالة من عميل بيرجو" : "رسالة جديدة في الشات",
        body: preview,
        url: order.courierId === userId ? "/courier" : "/portal",
        tag: `msg-${args.orderId}`,
      });
    }
  },
});
