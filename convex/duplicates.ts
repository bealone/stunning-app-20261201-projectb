import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { normalizePhone } from "./phone";
import { applyCustomerCountDelta, normalizeGroup } from "./customerCounts";

// مفتاح مقارنة الرقم: بنحوّل الرقم للصيغة الدولية عشان
// "01012345678" و "+201012345678" يتحسبوا نفس الرقم
function phoneKey(raw: string | undefined | null): string {
  const p = (raw ?? "").trim();
  if (!p) return "";
  const normalized = normalizePhone(p);
  const digits = normalized.replace(/\D/g, "");
  // أقل من 7 أرقام مش رقم حقيقي — نتجاهله
  if (digits.length < 7) return "";
  return digits;
}

// بنلف على كل العملاء بالترتيب ونرجّع أول عدد مطلوب
// (مفيش skip في Convex، فبنعدّ بالترتيب من غير أي حد أقصى)
async function scanCustomers(
  ctx: any,
  skip: number,
  limit: number,
): Promise<{ rows: any[]; hasMore: boolean }> {
  const rows: any[] = [];
  let seen = 0;
  let hasMore = false;

  const cursor = ctx.db
    .query("users")
    .withIndex("by_role", (q: any) => q.eq("role", "customer"))
    .order("desc");

  for await (const c of cursor) {
    if (seen < skip) {
      seen++;
      continue;
    }
    if (rows.length < limit) {
      rows.push(c);
    } else {
      hasMore = true;
      break;
    }
  }

  return { rows, hasMore };
}

// معاينة سريعة: بنشوف أول 3000 عميل ونطلع الأرقام المتكررة فيهم
export const previewDuplicates = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return { groups: [], duplicateCount: 0, totalCustomers: 0 };
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin)
      return { groups: [], duplicateCount: 0, totalCustomers: 0 };

    const { rows: customers } = await scanCustomers(ctx, 0, 3000);

    const map = new Map<string, any[]>();
    for (const c of customers) {
      const key = phoneKey(c.phone);
      if (!key) continue;
      const list = map.get(key);
      if (list) list.push(c);
      else map.set(key, [c]);
    }

    const groups: {
      phone: string;
      keepName: string;
      keepUsername: string;
      keepCreatedAt: number;
      removeCount: number;
      removeNames: string[];
    }[] = [];

    let duplicateCount = 0;
    for (const [, list] of map) {
      if (list.length < 2) continue;
      const sorted = [...list].sort((a, b) => a._creationTime - b._creationTime);
      const keep = sorted[0];
      const remove = sorted.slice(1);
      duplicateCount += remove.length;
      groups.push({
        phone: keep.phone ?? "",
        keepName: keep.name ?? keep.email ?? "بدون اسم",
        keepUsername: keep.email ?? "—",
        keepCreatedAt: keep._creationTime,
        removeCount: remove.length,
        removeNames: remove.map((c) => c.name ?? c.email ?? "بدون اسم"),
      });
    }

    groups.sort((a, b) => b.removeCount - a.removeCount);

    return {
      groups: groups.slice(0, 200),
      duplicateCount,
      totalCustomers: customers.length,
    };
  },
});

// حذف الحسابات الأحدث المكررة — بنسيب أقدم حساب لكل رقم
// بيشتغل على دفعة صغيرة كل مرة (batch) عشان الطلب ميعلقش مع الألف+ عميل
export const deleteDuplicates = mutation({
  args: { batch: v.optional(v.number()), skip: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) throw new Error("يجب تسجيل الدخول أولاً");
    const admin = await ctx.db.get(adminId);
    if (!admin?.isAdmin) throw new Error("ليس لديك صلاحية");

    const batchSize = Math.min(Math.max(args.batch ?? 400, 50), 600);
    const skip = Math.max(args.skip ?? 0, 0);

    const { rows: customers, hasMore } = await scanCustomers(
      ctx,
      skip,
      batchSize,
    );

    // نجمع الأرقام المتكررة في الدفعة دي
    const map = new Map<string, any[]>();
    for (const c of customers) {
      const key = phoneKey(c.phone);
      if (!key) continue;
      const list = map.get(key);
      if (list) list.push(c);
      else map.set(key, [c]);
    }

    let deleted = 0;
    let phonesFixed = 0;
    const removedGroups: { group: string; delta: number }[] = [];

    for (const [, list] of map) {
      if (list.length < 2) continue;
      const sorted = [...list].sort((a, b) => a._creationTime - b._creationTime);
      const keep = sorted[0];
      const remove = sorted.slice(1);

      // نأكد إن الرقم المحفوظ للقديم بالصيغة الدولية
      const fixedPhone = normalizePhone(keep.phone ?? "");
      if (fixedPhone && fixedPhone !== keep.phone) {
        await ctx.db.patch(keep._id, { phone: fixedPhone });
        phonesFixed++;
      }

      for (const dup of remove) {
        // حذف سجلات المصادقة المرتبطة بالحساب المكرر
        const authAccounts = await ctx.db
          .query("authAccounts")
          .withIndex("userIdAndProvider", (q: any) => q.eq("userId", dup._id))
          .collect();
        for (const acc of authAccounts) {
          const codes = await ctx.db
            .query("authVerificationCodes")
            .withIndex("accountId", (q: any) => q.eq("accountId", acc._id))
            .collect();
          for (const c of codes) await ctx.db.delete(c._id);
          await ctx.db.delete(acc._id);
        }

        // حذف الجلسات ورموز التحديث
        const sessions = await ctx.db
          .query("authSessions")
          .withIndex("userId", (q: any) => q.eq("userId", dup._id))
          .collect();
        for (const s of sessions) {
          const tokens = await ctx.db
            .query("authRefreshTokens")
            .withIndex("sessionId", (q: any) => q.eq("sessionId", s._id))
            .collect();
          for (const t of tokens) await ctx.db.delete(t._id);
          await ctx.db.delete(s._id);
        }

        // ننقل طلبات الحساب المكرر للحساب القديم عشان تاريخه يفضل موجود
        const orders = await ctx.db
          .query("orders")
          .withIndex("by_customer", (q: any) => q.eq("customerId", dup._id))
          .collect();
        for (const o of orders) {
          await ctx.db.patch(o._id, { customerId: keep._id });
        }

        // ننقل سجل رسالة الترحيب لو موجود
        const sent = await ctx.db
          .query("welcomeSent")
          .withIndex("by_customer", (q: any) => q.eq("customerId", dup._id))
          .collect();
        for (const s of sent) {
          await ctx.db.patch(s._id, { customerId: keep._id });
        }

        // حذف اشتراكات الإشعارات
        const subs = await ctx.db
          .query("pushSubscriptions")
          .withIndex("by_user", (q: any) => q.eq("userId", dup._id))
          .collect();
        for (const s of subs) await ctx.db.delete(s._id);

        await ctx.db.delete(dup._id);
        deleted++;
        removedGroups.push({ group: normalizeGroup(dup.dataGroup), delta: -1 });
      }
    }
    await applyCustomerCountDelta(ctx, removedGroups);

    return {
      deleted,
      phonesFixed,
      scanned: customers.length,
      hasMore,
    };
  },
});
