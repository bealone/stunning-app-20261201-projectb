import { query, mutation, action } from "./_generated/server";
import { v } from "convex/values";
import {
  getAuthUserId,
  createAccount,
  modifyAccountCredentials,
} from "@convex-dev/auth/server";
import { api } from "./_generated/api";

// ===== صلاحية إدارة حسابات الأدمن =====
// صفحة حسابات الأدمن لحساب واحد بس (vsrohost) — مش لأي أدمن تاني.
const MASTER_USERNAME = "vsrohost";

function isMasterAccount(u: { email?: string | null; isAdmin?: boolean } | null) {
  if (!u?.isAdmin) return false;
  return (u.email ?? "").trim().toLowerCase() === MASTER_USERNAME;
}

// قائمة حسابات الأدمن — لصاحب الصلاحية فقط
export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const me = await ctx.db.get(userId);
    if (!isMasterAccount(me)) return [];

    // حسابات الأدمن بس — بالدور أو بعلامة الأدمن
    const rows = await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "admin"))
      .take(100);

    return rows.map((u) => ({
      _id: u._id,
      name: u.name ?? "",
      username: u.email ?? "",
      phone: u.phone ?? "",
      isMe: u._id === userId,
    }));
  },
});

// إنشاء حساب أدمن جديد بكل الصلاحيات — للأدمن فقط
export const createAdminAccount = action({
  args: {
    name: v.string(),
    username: v.string(),
    password: v.string(),
    phone: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const meId = await getAuthUserId(ctx);
    if (!meId) throw new Error("يجب تسجيل الدخول أولاً");
    const me = await ctx.runQuery(api.users.getUserById, { userId: meId });
    if (!isMasterAccount(me)) {
      throw new Error("إدارة حسابات الأدمن متاحة لحساب واحد بس — مش متاحة لحسابك");
    }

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
    if (!args.password || args.password.length < 4) {
      throw new Error("كلمة المرور يجب أن تكون 4 أحرف على الأقل");
    }

    const exists = await ctx.runQuery(api.users.emailExists, {
      email: username,
    });
    if (exists) throw new Error("يوجد حساب مسجل بهذا الاسم بالفعل");

    const name = args.name.trim() || "أدمن";
    const phone = args.phone?.trim() ?? "";

    await createAccount(ctx, {
      provider: "password",
      account: { id: username, secret: args.password },
      profile: {
        name,
        email: username,
        phone: phone || undefined,
        role: "admin",
        isAdmin: true,
        searchText: [name, phone, username].filter(Boolean).join(" "),
      },
    });

    return { ok: true };
  },
});

// إنشاء حساب الأدمن المخصوص (vsrohost) اللي عنده زرار إيقاف الموقع
// بيشتغل مرة واحدة بس — لو الحساب موجود بالفعل بيرجع موجود
export const ensureMasterAdmin = action({
  args: {},
  handler: async (ctx) => {
    const username = "vsrohost";
    const exists = await ctx.runQuery(api.users.emailExists, {
      email: username,
    });
    if (exists) return { created: false };

    await createAccount(ctx, {
      provider: "password",
      account: { id: username, secret: "Vsrohost@123" },
      profile: {
        name: "vsrohost",
        email: username,
        role: "admin",
        isAdmin: true,
        searchText: "vsrohost",
      },
    });
    return { created: true };
  },
});

// تغيير كلمة مرور أي حساب أدمن — للأدمن فقط
export const changeAdminPassword = action({
  args: {
    userId: v.id("users"),
    newPassword: v.string(),
  },
  handler: async (ctx, args) => {
    const meId = await getAuthUserId(ctx);
    if (!meId) throw new Error("يجب تسجيل الدخول أولاً");
    const me = await ctx.runQuery(api.users.getUserById, { userId: meId });
    if (!isMasterAccount(me)) {
      throw new Error("إدارة حسابات الأدمن متاحة لحساب واحد بس — مش متاحة لحسابك");
    }

    if (args.newPassword.length < 4) {
      throw new Error("كلمة المرور يجب أن تكون 4 أحرف على الأقل");
    }

    const target = await ctx.runQuery(api.users.getUserById, {
      userId: args.userId,
    });
    if (!target) throw new Error("الحساب غير موجود");
    if (!target.email) throw new Error("هذا الحساب لا يحتوي على اسم مستخدم");

    await modifyAccountCredentials(ctx, {
      provider: "password",
      account: { id: target.email, secret: args.newPassword },
    });

    return { ok: true };
  },
});

// حذف حساب أدمن بالكامل (الحساب + جلساته) — للأدمن فقط
// ممنوع تحذف نفسك أو آخر أدمن موجود
export const removeAdmin = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const meId = await getAuthUserId(ctx);
    if (!meId) throw new Error("يجب تسجيل الدخول أولاً");
    const me = await ctx.db.get(meId);
    if (!isMasterAccount(me)) {
      throw new Error("إدارة حسابات الأدمن متاحة لحساب واحد بس — مش متاحة لحسابك");
    }

    if (args.userId === meId) {
      throw new Error("لا يمكنك حذف حسابك الحالي");
    }

    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error("الحساب غير موجود");
    if (!target.isAdmin && target.role !== "admin") {
      throw new Error("هذا الحساب ليس حساب أدمن");
    }

    // لازم يفضل أدمن واحد على الأقل
    const admins = await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "admin"))
      .take(100);
    if (admins.length <= 1) {
      throw new Error("لا يمكن حذف آخر حساب أدمن في النظام");
    }

    // حذف حسابات الدخول المرتبطة
    const accounts = await ctx.db
      .query("authAccounts")
      .withIndex("userIdAndProvider", (q) => q.eq("userId", args.userId))
      .collect();
    for (const acc of accounts) {
      const codes = await ctx.db
        .query("authVerificationCodes")
        .withIndex("accountId", (q) => q.eq("accountId", acc._id))
        .collect();
      for (const c of codes) await ctx.db.delete(c._id);
      await ctx.db.delete(acc._id);
    }

    // حذف الجلسات ورموز التحديث
    const sessions = await ctx.db
      .query("authSessions")
      .withIndex("userId", (q) => q.eq("userId", args.userId))
      .collect();
    for (const s of sessions) {
      const tokens = await ctx.db
        .query("authRefreshTokens")
        .withIndex("sessionId", (q) => q.eq("sessionId", s._id))
        .collect();
      for (const t of tokens) await ctx.db.delete(t._id);
      await ctx.db.delete(s._id);
    }

    // حذف اشتراكات الإشعارات
    const subs = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
    for (const s of subs) await ctx.db.delete(s._id);

    await ctx.db.delete(args.userId);
    return { ok: true };
  },
});
