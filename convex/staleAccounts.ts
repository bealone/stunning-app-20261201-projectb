import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { applyCustomerCountDelta, normalizeGroup } from "./customerCounts";

// تنظيف الحسابات اليتيمة: حسابات لسه بتفتح رغم إنها اتحذفت من لوحة التحكم
// (مندوب اتشال سجله من صفحة المناديب، أو عميل اتشال من صفحة العملاء،
// أو موظف دعم اتشال من تبويب الدعم — لكن حساب الدخول بتاعه فضل شغال)

async function wipeAccount(ctx: any, userId: any) {
  const target = await ctx.db.get(userId);
  if (!target || target.isAdmin) return false;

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

  const subs = await ctx.db
    .query("pushSubscriptions")
    .withIndex("by_user", (q: any) => q.eq("userId", userId))
    .collect();
  for (const s of subs) await ctx.db.delete(s._id);

  await ctx.db.delete(userId);
  if (target.role === "customer") {
    await applyCustomerCountDelta(ctx, [
      { group: normalizeGroup(target.dataGroup), delta: -1 },
    ]);
  }
  return true;
}

// نجيب الحسابات اليتيمة — من الفهارس بس (دور/حساب دخول) بدل قراءة كل المستخدمين
// قراءة كل العملاء (ألف+) كانت بتخلي الفحص يعلّق ويرجّع خطأ
async function findStale(ctx: any) {
  const couriers = await ctx.db.query("couriers").collect();
  const agents = await ctx.db.query("supportAgents").collect();

  const linkedCouriers = new Set(
    couriers.map((c: any) => c.userId).filter(Boolean) as string[],
  );
  const linkedAgents = new Set(
    agents.map((a: any) => a.userId).filter(Boolean) as string[],
  );

  const rows: {
    userId: string;
    name: string;
    username: string;
    role: string;
  }[] = [];

  // 1) حسابات المناديب اللي ملهاش سجل في صفحة المناديب
  const courierUsers = await ctx.db
    .query("users")
    .withIndex("by_role", (q: any) => q.eq("role", "courier"))
    .take(500);
  for (const u of courierUsers) {
    if (u.isAdmin) continue;
    if (linkedCouriers.has(u._id)) continue;
    rows.push({
      userId: u._id,
      name: u.name ?? "",
      username: u.email ?? "",
      role: "مندوب",
    });
  }

  // 2) حسابات الدعم اللي ملهاش سجل في تبويب الدعم
  const supportUsers = await ctx.db
    .query("users")
    .withIndex("by_role", (q: any) => q.eq("role", "support"))
    .take(500);
  for (const u of supportUsers) {
    if (u.isAdmin) continue;
    if (linkedAgents.has(u._id)) continue;
    rows.push({
      userId: u._id,
      name: u.name ?? "",
      username: u.email ?? "",
      role: "دعم",
    });
  }

  // 3) حسابات من غير دور معروف
  const allUsers = await ctx.db.query("users").take(3000);
  for (const u of allUsers) {
    if (u.isAdmin) continue;
    const role = u.role ?? "";
    if (role === "courier" || role === "support" || role === "customer") {
      continue;
    }
    rows.push({
      userId: u._id,
      name: u.name ?? "",
      username: u.email ?? "",
      role: role || "بدون دور",
    });
  }

  return rows;
}

// قائمة الحسابات اليتيمة اللي لسه بتفتح
export const listStaleAccounts = query({
  args: {},
  handler: async (ctx) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) return [];
    const admin = await ctx.db.get(adminId);
    if (!admin?.isAdmin) return [];

    return await findStale(ctx);
  },
});

// حذف كل الحسابات اليتيمة مرة واحدة
export const removeAllStaleAccounts = mutation({
  args: {},
  handler: async (ctx) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) throw new Error("يجب تسجيل الدخول أولاً");
    const admin = await ctx.db.get(adminId);
    if (!admin?.isAdmin) throw new Error("ليس لديك صلاحية");

    const rows = await findStale(ctx);
    let removed = 0;
    for (const row of rows) {
      const ok = await wipeAccount(ctx, row.userId);
      if (ok) removed++;
    }

    return { removed };
  },
});

// حذف حساب واحد يتيم
export const removeStaleAccount = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) throw new Error("يجب تسجيل الدخول أولاً");
    const admin = await ctx.db.get(adminId);
    if (!admin?.isAdmin) throw new Error("ليس لديك صلاحية");

    const target = await ctx.db.get(args.userId);
    if (!target) return;
    if (target.isAdmin) throw new Error("لا يمكن حذف حساب الأدمن");

    await wipeAccount(ctx, args.userId);
  },
});
