import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

// حذف حساب الدخول بالكامل (اسم المستخدم + كلمة المرور + الجلسات + الإشعارات)
// بنستخدمه في حذف المندوب وفي تصليح الحسابات القديمة اللي اتحذفت سجلاتها بس
async function wipeAccount(ctx: any, userId: any) {
  const target = await ctx.db.get(userId);
  if (!target || target.isAdmin) return false;

  // سجلات المصادقة (اسم المستخدم وكلمة المرور)
  const authAccounts = await ctx.db
    .query("authAccounts")
    .withIndex("userIdAndProvider", (q: any) => q.eq("userId", userId))
    .collect();
  for (const acc of authAccounts) {
    const codes = await ctx.db
      .query("authVerificationCodes")
      .withIndex("accountId", (q: any) => q.eq("accountId", acc._id))
      .collect();
    for (const c of codes) await ctx.db.delete(c._id);
    await ctx.db.delete(acc._id);
  }

  // الجلسات المفتوحة — خروج فوري من أي جهاز
  const sessions = await ctx.db
    .query("authSessions")
    .withIndex("userId", (q: any) => q.eq("userId", userId))
    .collect();
  for (const s of sessions) {
    const tokens = await ctx.db
      .query("authRefreshTokens")
      .withIndex("sessionId", (q: any) => q.eq("sessionId", s._id))
      .collect();
    for (const t of tokens) await ctx.db.delete(t._id);
    await ctx.db.delete(s._id);
  }

  // اشتراكات الإشعارات
  const subs = await ctx.db
    .query("pushSubscriptions")
    .withIndex("by_user", (q: any) => q.eq("userId", userId))
    .collect();
  for (const s of subs) await ctx.db.delete(s._id);

  await ctx.db.delete(userId);
  return true;
}

// حسابات مناديب اتحذفت من صفحة المناديب لكن حساب الدخول بتاعها لسه شغال
export const listOrphanCourierAccounts = query({
  args: {},
  handler: async (ctx) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) return [];
    const admin = await ctx.db.get(adminId);
    if (!admin?.isAdmin) return [];

    // حسابات المناديب بس (من فهرس الدور) بدل قراءة كل المستخدمين والعملاء
    const users = await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "courier"))
      .collect();
    const couriers = await ctx.db.query("couriers").collect();
    const linked = new Set(
      couriers.map((c) => c.userId).filter(Boolean) as string[],
    );

    const orphans = users.filter(
      (u) => u.role === "courier" && !u.isAdmin && !linked.has(u._id),
    );

    return orphans.map((u) => ({
      userId: u._id,
      name: u.name ?? "",
      username: u.email ?? "",
      phone: u.phone ?? "",
    }));
  },
});

// حذف حساب دخول مندوب مش موجود في صفحة المناديب
export const removeOrphanCourierAccount = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) throw new Error("يجب تسجيل الدخول أولاً");
    const admin = await ctx.db.get(adminId);
    if (!admin?.isAdmin) throw new Error("ليس لديك صلاحية");

    const target = await ctx.db.get(args.userId);
    if (!target) return;
    if (target.role !== "courier") {
      throw new Error("هذا الحساب ليس حساب مندوب");
    }

    const courier = await ctx.db
      .query("couriers")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();
    if (courier) {
      throw new Error("المندوب لسه موجود في صفحة المناديب — احذفه من هناك");
    }

    await wipeAccount(ctx, args.userId);
  },
});

// حذف كل حسابات المناديب اليتيمة مرة واحدة
export const removeAllOrphanCourierAccounts = mutation({
  args: {},
  handler: async (ctx) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) throw new Error("يجب تسجيل الدخول أولاً");
    const admin = await ctx.db.get(adminId);
    if (!admin?.isAdmin) throw new Error("ليس لديك صلاحية");

    const users = await ctx.db.query("users").collect();
    const couriers = await ctx.db.query("couriers").collect();
    const linked = new Set(
      couriers.map((c) => c.userId).filter(Boolean) as string[],
    );

    let removed = 0;
    for (const u of users) {
      if (u.role !== "courier" || u.isAdmin) continue;
      if (linked.has(u._id)) continue;
      const ok = await wipeAccount(ctx, u._id);
      if (ok) removed++;
    }
    return { removed };
  },
});
