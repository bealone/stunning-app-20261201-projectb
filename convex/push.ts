"use node";

import { action, internalAction } from "./_generated/server";
import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import webpush from "web-push";

// إعداد مفاتيح الإشعارات (VAPID) من متغيرات البيئة
function setupVapid() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "mailto:admin@birgo.app";
  if (!publicKey || !privateKey) {
    throw new Error(
      "إشعارات الموبايل مش مفعّلة — لازم تضيف VAPID_PUBLIC_KEY و VAPID_PRIVATE_KEY في إعدادات المشروع",
    );
  }
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return publicKey;
}

// إرجاع المفتاح العام للمتصفح عشان يسجّل نفسه
export const publicKey = action({
  args: {},
  handler: async () => {
    return process.env.VAPID_PUBLIC_KEY ?? null;
  },
});

// إرسال إشعار لمستخدم معيّن (كل أجهزته المسجّلة)
export const sendToUser = internalAction({
  args: {
    userId: v.id("users"),
    title: v.string(),
    body: v.string(),
    url: v.optional(v.string()),
    tag: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let publicKey: string;
    try {
      publicKey = setupVapid();
    } catch {
      // الإشعارات مش مفعّلة — نتجاهل بهدوء
      return { sent: 0 };
    }
    void publicKey;

    // لو الإدارة قافلة إشعارات دور المستخدم ده، مفيش إرسال خالص
    const target = await ctx.runQuery(internal.pushData.userRole, {
      userId: args.userId,
    });
    const allowed = await ctx.runQuery(internal.pushData.roleEnabled, {
      role: target,
    });
    if (!allowed) return { sent: 0 };

    const subs = await ctx.runQuery(internal.pushData.listByUser, {
      userId: args.userId,
    });

    const payload = JSON.stringify({
      title: args.title,
      body: args.body,
      url: args.url ?? "/portal",
      tag: args.tag ?? "birgo-alert",
    });

    let sent = 0;
    for (const sub of subs) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
          },
          payload,
          { TTL: 3600, urgency: "high" },
        );
        sent++;
      } catch (err: any) {
        // لو الاشتراك انتهى أو بقى غير صالح، نحذفه
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          await ctx.runMutation(internal.pushData.removeByEndpoint, {
            endpoint: sub.endpoint,
          });
        }
      }
    }
    return { sent };
  },
});

// إرسال إشعار لكل موظفي الدعم والأدمن (مثلاً طلب جديد)
export const notifyAdmins = internalAction({
  args: {
    title: v.string(),
    body: v.string(),
    url: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    try {
      setupVapid();
    } catch {
      return { sent: 0 };
    }
    const admins = await ctx.runQuery(internal.pushData.listAdmins, {});
    let sent = 0;
    for (const a of admins) {
      const res = await ctx.runAction(internal.push.sendToUser, {
        userId: a,
        title: args.title,
        body: args.body,
        url: args.url,
        // نفس الوسم لكل الأدمن — إشعار واحد بدل ما يتكرر على كل جهاز
        tag: "birgo-admin",
      });
      sent += res.sent;
    }
    return { sent };
  },
});

// إرسال إشعار لكل المناديب (طلب جديد متاح)
export const notifyCouriers = internalAction({
  args: {
    title: v.string(),
    body: v.string(),
    url: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    try {
      setupVapid();
    } catch {
      return { sent: 0 };
    }
    const couriers = await ctx.runQuery(internal.pushData.listCouriers, {});
    let sent = 0;
    for (const c of couriers) {
      const res = await ctx.runAction(internal.push.sendToUser, {
        userId: c,
        title: args.title,
        body: args.body,
        url: args.url,
        // نفس الوسم لكل المناديب — إشعار واحد بدل التكرار
        tag: "birgo-courier",
      });
      sent += res.sent;
    }
    return { sent };
  },
});

// إرسال إشعار تجريبي للمستخدم الحالي (للتأكد إن الإشعارات شغالة)
export const testPush = action({
  args: {},
  handler: async (ctx): Promise<{ sent: number }> => {
    const me = await ctx.runQuery(api.auth.loggedInUser, {});
    if (!me) return { sent: 0 };
    const res = await ctx.runAction(internal.push.sendToUser, {
      userId: me._id,
      title: "الإشعارات مفعّلة",
      body: "هيوصلك إشعار هنا حتى لو الموقع مقفول",
      url: "/portal",
    });
    return { sent: res.sent };
  },
});
