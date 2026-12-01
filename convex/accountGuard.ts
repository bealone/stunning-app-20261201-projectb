import { query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";

// فحص حساب المستخدم الحالي: هل حسابه لسه مسجّل فعلاً في النظام؟
// - الأدمن: دايماً شغال
// - المندوب: لازم يكون عنده سجل في جدول المناديب (لو اتحذف من لوحة التحكم يبقى مقفول)
// - العميل: لازم يكون عنده حساب دخول فعلاً (لو اتحذف من لوحة التحكم يبقى مقفول)
// - موظف الدعم: لازم يكون عنده سجل في جدول الدعم
// البوابات بتسأل السؤال ده قبل ما تفتح أي حاجة — فالحساب المحذوف بيتقفل فوراً
// حتى لو لسه مسجّل دخول على جهازه.
export const myAccount = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return { state: "signedOut" as const };

    const user = await ctx.db.get(userId);
    if (!user) return { state: "removed" as const };

    if (user.isAdmin) {
      return { state: "active" as const, role: "admin" as const };
    }

    if (user.role === "courier") {
      const courier = await ctx.db
        .query("couriers")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();
      if (!courier) return { state: "removed" as const };
      return { state: "active" as const, role: "courier" as const };
    }

    if (user.role === "support") {
      const agent = await ctx.db
        .query("supportAgents")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();
      if (!agent) return { state: "removed" as const };
      return { state: "active" as const, role: "support" as const };
    }

    if (user.role === "customer") {
      // العميل لازم يكون عنده حساب دخول (اسم مستخدم + كلمة مرور) لسه موجود
      const account = await ctx.db
        .query("authAccounts")
        .withIndex("userIdAndProvider", (q) => q.eq("userId", userId))
        .first();
      if (!account) return { state: "removed" as const };
      return { state: "active" as const, role: "customer" as const };
    }

    // حساب بدون دور معروف — مش مسجّل في النظام
    return { state: "removed" as const };
  },
});
