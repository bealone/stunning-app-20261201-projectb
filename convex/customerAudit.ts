import { query } from "./_generated/server";
import { v } from "convex/values";

// فحص سريع لعدد العملاء الحقيقي في قاعدة البيانات
// بيعدّ كل المستخدمين ويقسّمهم حسب الدور، ويبيّن كام عميل عنده رقم وكام لأ
export const audit = query({
  args: { run: v.optional(v.number()) },
  handler: async (ctx) => {
    let total = 0;
    let customers = 0;
    let withPhone = 0;
    let withGroup = 0;
    let withSearchText = 0;
    const roles: Record<string, number> = {};
    const roleList: { name: string; count: number }[] = [];
    const groups: Record<string, number> = {};
    const groupList: { name: string; count: number }[] = [];

    // قراءة على دفعات بـ take + تخطي آخر معرّف (مسموح استعلام واحد بس)
    let lastId: any = null;
    for (let i = 0; i < 200; i++) {
      const batch: any[] = await ctx.db.query("users").order("asc").take(500);
      const fresh = lastId
        ? batch.filter((u) => String(u._id) > String(lastId))
        : batch;
      if (fresh.length === 0) break;
      for (const u of fresh) {
        total++;
        const role = u.role ?? "none";
        roles[role] = (roles[role] ?? 0) + 1;
        if (u.role === "customer") {
          customers++;
          if (u.phone) withPhone++;
          if (u.dataGroup) {
            withGroup++;
            const g = String(u.dataGroup);
            groups[g] = (groups[g] ?? 0) + 1;
          }
          if (u.searchText) withSearchText++;
        }
      }
      lastId = fresh[fresh.length - 1]._id;
      if (batch.length < 500) break;
    }

    for (const [name, count] of Object.entries(groups)) {
      groupList.push({ name, count });
    }
    for (const [name, count] of Object.entries(roles)) {
      roleList.push({ name, count });
    }

    return {
      totalUsers: total,
      customers,
      withPhone,
      withGroup,
      withSearchText,
      roles: roleList,
      groups: groupList,
    };
  },
});
