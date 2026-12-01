import {
  internalAction,
  internalMutation,
  internalQuery,
  MutationCtx,
  QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

// عدّاد العملاء المحفوظ — بدل ما نعدّ كل العملاء (آلاف المستندات) مع كل فتح لصفحة العملاء
// العدد بيتحدّث مع كل إضافة/حذف/نقل مجموعة، وبيتعاد حسابه بالكامل مرة يومياً للتأكيد

const KEY = "customers";

// توحيد أسماء المجموعات القديمة (داتا ١/٢/٣) مع الأسماء الجديدة
export function normalizeGroup(raw: string | undefined | null): string {
  const g = (raw ?? "").trim();
  if (!g) return "بدون مجموعة";
  if (g === "داتا ١" || g === "داتا 1") return "واتس مصطفي";
  if (g === "داتا ٢" || g === "داتا 2") return "واتس MK";
  if (g === "داتا ٣" || g === "داتا 3") return "واتس كريم";
  return g;
}

export type CountDelta = { group: string; delta: number };

const deltaValidator = v.array(
  v.object({ group: v.string(), delta: v.number() }),
);

// تعديل العدّاد داخل نفس العملية (mutation) اللي غيّرت العملاء
export async function applyCustomerCountDelta(
  ctx: MutationCtx,
  deltas: CountDelta[],
) {
  if (deltas.length === 0) return;
  const doc = await ctx.db
    .query("customerCounts")
    .withIndex("by_key", (q) => q.eq("key", KEY))
    .unique();
  // لسه ماتعملش أول عدّ — إعادة العدّ هي اللي هتحسب كل حاجة
  if (!doc) return;
  const groups = new Map(doc.groups.map((g) => [g.group, g.count]));
  let total = doc.total;
  for (const d of deltas) {
    groups.set(d.group, Math.max(0, (groups.get(d.group) ?? 0) + d.delta));
    total += d.delta;
  }
  await ctx.db.patch(doc._id, {
    total: Math.max(0, total),
    groups: [...groups]
      .filter(([, count]) => count > 0)
      .map(([group, count]) => ({ group, count })),
    // أي تغيير بيرفع الإصدار — عشان إعادة العدّ الجارية تعرف إن فيه تغيير حصل
    version: doc.version + 1,
    updatedAt: Date.now(),
  });
}

// قراءة العدد المحفوظ (null لو لسه ماتحسبش)
export async function readCustomerCount(
  ctx: QueryCtx,
  group: string,
): Promise<number | null> {
  const doc = await ctx.db
    .query("customerCounts")
    .withIndex("by_key", (q) => q.eq("key", KEY))
    .unique();
  if (!doc?.ready) return null;
  if (group === "الكل") return doc.total;
  return doc.groups.find((g) => g.group === group)?.count ?? 0;
}

// للاستخدام من الـ actions (الإضافة الجماعية وإنشاء عميل)
export const applyDelta = internalMutation({
  args: { deltas: deltaValidator },
  handler: async (ctx, args) => {
    await applyCustomerCountDelta(ctx, args.deltas);
  },
});

// صفحة واحدة من العملاء — بنعدّهم حسب المجموعة بس من غير ما نرجّع بياناتهم
export const countPage = internalQuery({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "customer"))
      .paginate({ numItems: 2000, cursor: args.cursor });
    const counts: Record<string, number> = {};
    for (const c of page.page) {
      const g = normalizeGroup(c.dataGroup);
      counts[g] = (counts[g] ?? 0) + 1;
    }
    return {
      counts: Object.entries(counts).map(([group, count]) => ({ group, count })),
      isDone: page.isDone,
      continueCursor: page.continueCursor,
    };
  },
});

export const beginRecount = internalMutation({
  args: {},
  handler: async (ctx) => {
    const doc = await ctx.db
      .query("customerCounts")
      .withIndex("by_key", (q) => q.eq("key", KEY))
      .unique();
    if (doc) return doc.version;
    await ctx.db.insert("customerCounts", {
      key: KEY,
      total: 0,
      groups: [],
      version: 0,
      ready: false,
      updatedAt: Date.now(),
    });
    return 0;
  },
});

export const finishRecount = internalMutation({
  args: {
    expectedVersion: v.number(),
    total: v.number(),
    groups: v.array(v.object({ group: v.string(), count: v.number() })),
  },
  handler: async (ctx, args) => {
    const doc = await ctx.db
      .query("customerCounts")
      .withIndex("by_key", (q) => q.eq("key", KEY))
      .unique();
    // حصل تغيير أثناء العدّ — نعيد المحاولة بدل ما نحفظ رقم ناقص
    if (!doc || doc.version !== args.expectedVersion) return false;
    await ctx.db.patch(doc._id, {
      total: args.total,
      groups: args.groups,
      version: doc.version + 1,
      ready: true,
      updatedAt: Date.now(),
      recountedAt: Date.now(),
    });
    return true;
  },
});

// إعادة عدّ كل العملاء (مرة يومياً + أول مرة) على دفعات
export const recount = internalAction({
  args: {},
  handler: async (ctx) => {
    for (let attempt = 1; attempt <= 5; attempt++) {
      const version: number = await ctx.runMutation(
        internal.customerCounts.beginRecount,
        {},
      );
      const totals: Record<string, number> = {};
      let total = 0;
      let cursor: string | null = null;
      for (;;) {
        const page: {
          counts: { group: string; count: number }[];
          isDone: boolean;
          continueCursor: string;
        } = await ctx.runQuery(internal.customerCounts.countPage, { cursor });
        for (const { group, count } of page.counts) {
          totals[group] = (totals[group] ?? 0) + count;
          total += count;
        }
        if (page.isDone) break;
        cursor = page.continueCursor;
      }
      const saved: boolean = await ctx.runMutation(
        internal.customerCounts.finishRecount,
        {
          expectedVersion: version,
          total,
          groups: Object.entries(totals).map(([group, count]) => ({
            group,
            count,
          })),
        },
      );
      if (saved) return { total, attempt };
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
    return { total: null, attempt: 5 };
  },
});
