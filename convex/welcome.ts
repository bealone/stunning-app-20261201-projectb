import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

// إعدادات رسالة الترحيب على واتساب
// الرسالة تحتوي على متغيرات تُستبدل تلقائياً:
// {name} = اسم العميل
// {username} = اسم المستخدم (للدخول)
// {password} = كلمة المرور
// {video} = رابط فيديو الشرح

const DEFAULT_MESSAGE =
  "أهلاً {name}\n\n" +
  "أهلاً بيك في بيرجو! دي بيانات الدخول لحسابك:\n\n" +
  "اسم المستخدم: {username}\n" +
  "كلمة المرور: {password}\n\n" +
  "شاهد فيديو شرح الموقع: {video}";

// جلب الإعدادات الحالية (للأدمن فقط)
export const get = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) return null;

    const settings = await ctx.db.query("welcomeSettings").first();
    if (!settings) {
      return {
        message: DEFAULT_MESSAGE,
        videoUrl: "",
        voiceUrl: "",
      };
    }
    return {
      message: settings.message,
      videoUrl: settings.videoUrl,
      voiceUrl: settings.voiceUrl ?? "",
    };
  },
});

// حفظ الإعدادات (للأدمن فقط)
export const save = mutation({
  args: {
    message: v.string(),
    videoUrl: v.string(),
    voiceUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية لتعديل الإعدادات");

    const existing = await ctx.db.query("welcomeSettings").first();
    if (existing) {
      await ctx.db.patch(existing._id, {
        message: args.message,
        videoUrl: args.videoUrl,
        voiceUrl: args.voiceUrl,
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.insert("welcomeSettings", {
        message: args.message,
        videoUrl: args.videoUrl,
        voiceUrl: args.voiceUrl,
        updatedAt: Date.now(),
      });
    }
  },
});

// توليد نص الرسالة النهائي لعميل معين (للأدمن فقط)
// يستبدل المتغيرات بالبيانات الحقيقية للعميل
export const buildMessage = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) return null;
    const admin = await ctx.db.get(adminId);
    if (!admin?.isAdmin) return null;

    const customer = await ctx.db.get(args.userId);
    if (!customer) return null;

    const settings = await ctx.db.query("welcomeSettings").first();
    const message = settings?.message ?? DEFAULT_MESSAGE;
    const videoUrl = settings?.videoUrl ?? "";

    const username = customer.email ?? "";
    // كلمة المرور الافتراضية للعملاء المرفوعين جماعياً هي 123123
    // لكن لا يمكننا قراءتها من قاعدة البيانات (مشفرة) — نعرضها كمتغير
    const password = "123123";

    const text = message
      .replace(/\{name\}/g, customer.name ?? username ?? "عميل")
      .replace(/\{username\}/g, username)
      .replace(/\{password\}/g, password)
      .replace(/\{video\}/g, videoUrl);

    return { text, phone: customer.phone ?? "" };
  },
});

// تسجيل إرسال رسالة ترحيب لعميل (للأدمن فقط)
// يُستدعى عند الضغط على زر واتساب الذهبي لعميل معين
export const markSent = mutation({
  args: {
    customerId: v.id("users"),
    customerName: v.string(),
    customerPhone: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    // نتجنب التكرار: لو العميل موجود بالفعل في القائمة نحدّث الوقت فقط
    const existing = await ctx.db
      .query("welcomeSent")
      .withIndex("by_customer", (q) => q.eq("customerId", args.customerId))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        sentAt: Date.now(),
      });
    } else {
      await ctx.db.insert("welcomeSent", {
        customerId: args.customerId,
        customerName: args.customerName,
        customerPhone: args.customerPhone,
        sentAt: Date.now(),
      });
    }
  },
});

// جلب قائمة العملاء الذين استلموا رسالة الترحيب (للأدمن فقط)
export const listSent = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) return [];

    const rows = await ctx.db
      .query("welcomeSent")
      .withIndex("by_sentAt")
      .order("desc")
      .take(500);

    // نستبعد العملاء اللي اتحذفوا من لوحة التحكم
    const alive: typeof rows = [];
    for (const s of rows) {
      const customer = await ctx.db.get(s.customerId);
      if (!customer) continue;
      const acc = await ctx.db
        .query("authAccounts")
        .withIndex("userIdAndProvider", (q) => q.eq("userId", s.customerId))
        .first();
      if (acc) alive.push(s);
    }
    return alive;
  },
});

// حذف عميل من قائمة المستلمين (للأدمن فقط)
export const removeSent = mutation({
  args: { id: v.id("welcomeSent") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    await ctx.db.delete(args.id);
  },
});
