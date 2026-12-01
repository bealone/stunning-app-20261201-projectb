import { query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";

// قياس حجم البيانات الفعلي — بيعدّ السجلات ويقدّر الحجم بالكيلوبايت
// عشان نعرف إيه اللي واخد المساحة بالظبط (طلبات؟ رسائل؟ صور؟)
export const storageReport = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) return null;

    const tables = [
      "orders",
      "messages",
      "users",
      "couriers",
      "areas",
      "products",
      "pushSubscriptions",
      "welcomeSent",
      "incomingRequests",
      "contactMessages",
      "shipments",
    ] as const;

    const rows: {
      table: string;
      count: number;
      approxKb: number;
    }[] = [];

    for (const t of tables) {
      // بنقرا على دفعات عشان منحملش كل حاجة في الذاكرة مرة واحدة
      let count = 0;
      let bytes = 0;
      let cursor: any = null;
      for (let i = 0; i < 40; i++) {
        const batch: any[] = await (ctx.db.query(t as any) as any)
          .order("asc")
          .paginate({ numItems: 200, cursor });
        for (const doc of batch) {
          count++;
          bytes += JSON.stringify(doc).length;
        }
        cursor = (batch as any).continueCursor;
        if ((batch as any).isDone) break;
      }
      rows.push({
        table: t,
        count,
        approxKb: Math.round(bytes / 1024),
      });
    }

    // أكبر الطلبات من ناحية حجم النص (المنتجات + الموقع)
    const bigOrders = await ctx.db.query("orders").order("desc").take(300);
    const heaviest = bigOrders
      .map((o) => ({
        id: o._id,
        customerName: o.customerName,
        itemsLength: (o.items ?? "").length,
        locationLength: (o.location ?? "").length,
        createdAt: o.createdAt,
      }))
      .sort(
        (a, b) =>
          b.itemsLength + b.locationLength - (a.itemsLength + a.locationLength),
      )
      .slice(0, 10);

    const totalKb = rows.reduce((s, r) => s + r.approxKb, 0);

    return {
      rows: rows.sort((a, b) => b.approxKb - a.approxKb),
      totalKb,
      totalMb: Math.round((totalKb / 1024) * 10) / 10,
      heaviest,
    };
  },
});
