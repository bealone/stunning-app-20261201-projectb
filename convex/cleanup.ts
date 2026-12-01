import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { applyCustomerCountDelta, normalizeGroup } from "./customerCounts";

// حذف جميع العملاء (role = "customer") مع كل السجلات المرتبطة بهم
export const deleteAllCustomers = mutation({
  args: {},
  handler: async (ctx) => {
    // نقرأ العملاء بس من فهرس الدور — على دفعات بدل تحميل كل المستخدمين
    const customers = await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "customer"))
      .take(200);

    let deleted = 0;

    for (const customer of customers) {
      // حذف سجلات المصادقة المرتبطة بالحساب
      const authAccounts = await ctx.db
        .query("authAccounts")
        .withIndex("userIdAndProvider", (q) => q.eq("userId", customer._id))
        .collect();

      for (const acc of authAccounts) {
        const codes = await ctx.db
          .query("authVerificationCodes")
          .withIndex("accountId", (q) => q.eq("accountId", acc._id))
          .collect();
        for (const c of codes) {
          await ctx.db.delete(c._id);
        }
        await ctx.db.delete(acc._id);
      }

      // حذف الجلسات ورموز التحديث
      const authSessions = await ctx.db
        .query("authSessions")
        .withIndex("userId", (q) => q.eq("userId", customer._id))
        .collect();
      for (const s of authSessions) {
        const tokens = await ctx.db
          .query("authRefreshTokens")
          .withIndex("sessionId", (q) => q.eq("sessionId", s._id))
          .collect();
        for (const t of tokens) {
          await ctx.db.delete(t._id);
        }
        await ctx.db.delete(s._id);
      }

      // حذف اشتراكات الإشعارات
      const subs = await ctx.db
        .query("pushSubscriptions")
        .withIndex("by_user", (q) => q.eq("userId", customer._id))
        .collect();
      for (const s of subs) {
        await ctx.db.delete(s._id);
      }

      // حذف حساب المستخدم
      await ctx.db.delete(customer._id);
      deleted++;
    }

    await applyCustomerCountDelta(
      ctx,
      customers.map((c) => ({ group: normalizeGroup(c.dataGroup), delta: -1 })),
    );

    return { deleted };
  },
});
