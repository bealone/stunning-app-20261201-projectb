import { query, mutation, action } from "./_generated/server";
import { v } from "convex/values";
import {
  getAuthUserId,
  createAccount,
} from "@convex-dev/auth/server";
import { api } from "./_generated/api";

// ====== حسابات الدعم ======

// قائمة موظفي الدعم (للأدمن فقط)
export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) return [];
    const rows = await ctx.db.query("supportAgents").order("desc").take(100);
    // نستبعد أي موظف دعم اتحذف حسابه
    const alive: typeof rows = [];
    for (const a of rows) {
      if (!a.userId) continue;
      const u = await ctx.db.get(a.userId);
      if (u) alive.push(a);
    }
    return alive;
  },
});

// التحقق من أن المستخدم الحالي موظف دعم
export const isSupport = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return false;
    const agent = await ctx.db
      .query("supportAgents")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    return agent !== null;
  },
});

// إنشاء حساب دعم (للأدمن) — يوزر + باسورد + اسم + رقم موبايل
export const createAgent = action({
  args: {
    name: v.string(),
    username: v.string(),
    password: v.string(),
    phone: v.string(),
  },
  handler: async (ctx, args) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) throw new Error("يجب تسجيل الدخول أولاً");
    const admin = await ctx.runQuery(api.auth.loggedInUser);
    if (!admin?.isAdmin) throw new Error("ليس لديك صلاحية لإنشاء حسابات الدعم");

    const username = args.username.trim().toLowerCase();
    if (!username) throw new Error("اسم المستخدم مطلوب");
    if (/[\u0600-\u06FF]/.test(username)) {
      throw new Error("اسم المستخدم يجب أن يكون بالإنجليزية فقط");
    }
    if (!/^[a-z0-9._-]+$/.test(username)) {
      throw new Error(
        "اسم المستخدم يجب أن يحتوي على حروف إنجليزية وأرقام فقط (بدون مسافات أو رموز)",
      );
    }
    if (!args.password) throw new Error("كلمة المرور مطلوبة");
    if (!args.phone.trim()) throw new Error("رقم الموبايل مطلوب");

    const exists = await ctx.runQuery(api.users.emailExists, { email: username });
    if (exists) throw new Error("يوجد حساب مسجل بهذا الاسم بالفعل");

    // إنشاء حساب المستخدم بدور دعم
    const { user } = await createAccount(ctx, {
      provider: "password",
      account: { id: username, secret: args.password },
      profile: {
        name: args.name.trim(),
        email: username,
        phone: args.phone.trim(),
        role: "support",
      },
    });

    // إنشاء سجل موظف الدعم المرتبط بالحساب
    await ctx.runMutation(api.support.insertAgent, {
      userId: user._id,
      name: args.name.trim(),
      phone: args.phone.trim(),
    });
  },
});

// إدراج سجل موظف دعم (mutation داخلي)
export const insertAgent = mutation({
  args: {
    userId: v.id("users"),
    name: v.string(),
    phone: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("supportAgents", {
      userId: args.userId,
      name: args.name,
      phone: args.phone,
      createdAt: Date.now(),
    });
  },
});

// حذف موظف دعم (للأدمن)
export const removeAgent = mutation({
  args: { id: v.id("supportAgents") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    const agent = await ctx.db.get(args.id);
    if (!agent) throw new Error("موظف الدعم غير موجود");

    await ctx.db.delete(args.id);
    // حذف حساب المستخدم المرتبط بالكامل (اسم المستخدم + كلمة المرور + الجلسات)
    if (agent.userId) {
      const target = await ctx.db.get(agent.userId);
      if (target && !target.isAdmin) {
        const authAccounts = await ctx.db
          .query("authAccounts")
          .withIndex("userIdAndProvider", (q) => q.eq("userId", agent.userId))
          .collect();
        for (const acc of authAccounts) {
          const codes = await ctx.db
            .query("authVerificationCodes")
            .withIndex("accountId", (q) => q.eq("accountId", acc._id))
            .collect();
          for (const c of codes) await ctx.db.delete(c._id);
          await ctx.db.delete(acc._id);
        }
        const sessions = await ctx.db
          .query("authSessions")
          .withIndex("userId", (q) => q.eq("userId", agent.userId))
          .collect();
        for (const s of sessions) {
          const tokens = await ctx.db
            .query("authRefreshTokens")
            .withIndex("sessionId", (q) => q.eq("sessionId", s._id))
            .collect();
          for (const t of tokens) await ctx.db.delete(t._id);
          await ctx.db.delete(s._id);
        }
        await ctx.db.delete(agent.userId);
      }
    }
  },
});

// ====== الطلبات المتأخرة (أكثر من 60 دقيقة بدون تسليم) ======

// قائمة الطلبات المتأخرة لموظف الدعم
export const lateOrders = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const user = await ctx.db.get(userId);
    if (!user) return [];

    // الأدمن أو موظف الدعم فقط
    const isAgent = await ctx.db
      .query("supportAgents")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (!user.isAdmin && !isAgent) return [];

    const SIXTY_MIN = 60 * 60 * 1000;
    const now = Date.now();

    // الطلبات المتأخرة = الطلبات النشطة اللي عدّت ساعة
    // بنقرأ الطلبات النشطة بس من فهرس الحالة (مش كل الطلبات)
    const activeStatuses = [
      "بانتظار مندوب",
      "بانتظار قبول المندوب",
      "تم التجهيز",
      "جاري التوصيل",
      "وصل المندوب",
    ];
    const late: any[] = [];
    for (const st of activeStatuses) {
      const rows = await ctx.db
        .query("orders")
        .withIndex("by_status", (q) => q.eq("status", st))
        .take(200);
      for (const o of rows) {
        if (now - o.createdAt > SIXTY_MIN) late.push(o);
      }
    }
    return late.sort((a, b) => a.createdAt - b.createdAt);
  },
});

// ====== مكالمات الدعم ======

// موظف الدعم يتصل بالعميل أو المندوب في أي وقت
export const callParty = action({
  args: {
    orderId: v.id("orders"),
    party: v.union(v.literal("customer"), v.literal("courier")),
  },
  handler: async (ctx, args): Promise<{ success: boolean; callSid?: string }> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");

    // التحقق من أن المتصل موظف دعم أو أدمن
    const user = await ctx.runQuery(api.auth.loggedInUser);
    const isAgent = await ctx.runQuery(api.support.isSupport);
    if (!user?.isAdmin && !isAgent) {
      throw new Error("ليس لديك صلاحية لإجراء هذه المكالمة");
    }

    const order = await ctx.runQuery(api.orders.getForCall, { id: args.orderId });
    if (!order) throw new Error("الطلب غير موجود");

    // رقم موظف الدعم (المتصل)
    const agent = await ctx.runQuery(api.support.getMyAgent);
    const callerPhone = agent?.phone ?? user?.phone ?? "";
    if (!callerPhone) throw new Error("رقم هاتف الدعم غير متاح");

    // رقم الطرف الآخر
    const calleePhone =
      args.party === "customer" ? order.customerPhone : order.courierPhone;
    if (!calleePhone) throw new Error("رقم هاتف الطرف الآخر غير متاح");

    return await ctx.runAction(api.twilio.makeCall, {
      callerPhone,
      calleePhone,
    });
  },
});

// جلب بيانات موظف الدعم الحالي
export const getMyAgent = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    return await ctx.db
      .query("supportAgents")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
  },
});

// العميل أو المندوب يتصل بالدعم (بعد 60 دقيقة من الطلب بدون تسليم)
export const callSupport = action({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args): Promise<{ success: boolean; callSid?: string }> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");

    const order = await ctx.runQuery(api.orders.getForCall, { id: args.orderId });
    if (!order) throw new Error("الطلب غير موجود");

    // التحقق من أن المتصل هو العميل أو المندوب الخاص بالطلب
    const isCustomer = order.customerId === userId;
    const isCourier = order.courierId === userId;
    if (!isCustomer && !isCourier) {
      throw new Error("ليس لديك صلاحية لهذه المكالمة");
    }

    // التحقق من مرور 60 دقيقة على الطلب بدون تسليم
    const orderFull = await ctx.runQuery(api.orders.getById, { id: args.orderId });
    if (!orderFull) throw new Error("الطلب غير موجود");
    const SIXTY_MIN = 60 * 60 * 1000;
    if (Date.now() - orderFull.createdAt <= SIXTY_MIN) {
      throw new Error("الاتصال بالدعم متاح فقط بعد مرور ساعة على الطلب");
    }
    if (orderFull.status === "تم التسليم" || orderFull.status === "ملغي") {
      throw new Error("هذا الطلب تم تسليمه أو إلغاؤه");
    }

    // رقم المتصل (العميل أو المندوب)
    const callerPhone = isCustomer ? order.customerPhone : order.courierPhone;
    if (!callerPhone) throw new Error("رقم هاتفك غير متاح");

    // رقم موظف الدعم (الطرف الآخر) — أول موظف دعم متاح
    const agent = await ctx.runQuery(api.support.getFirstAgent);
    if (!agent?.phone) {
      throw new Error("لا يوجد موظف دعم متاح حالياً — حاول لاحقاً");
    }

    return await ctx.runAction(api.twilio.makeCall, {
      callerPhone,
      calleePhone: agent.phone,
    });
  },
});

// جلب أول موظف دعم متاح
export const getFirstAgent = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("supportAgents").order("asc").first();
  },
});
