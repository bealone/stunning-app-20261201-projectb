import { query } from "./_generated/server";
import { v } from "convex/values";

// تشخيص حساب مندوب: دوره، سجله في جدول المناديب، وطلباته الجارية
export const inspect = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const u = await ctx.db.get(args.userId);
    if (!u) return null;

    const courier = await ctx.db
      .query("couriers")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();

    const asCourier = await ctx.db
      .query("orders")
      .withIndex("by_courier", (q) => q.eq("courierId", args.userId))
      .take(100);

    const asCustomer = await ctx.db
      .query("orders")
      .withIndex("by_customer", (q) => q.eq("customerId", args.userId))
      .take(100);

    return {
      userId: u._id,
      name: u.name ?? "",
      username: u.email ?? "",
      role: u.role ?? "",
      isAdmin: u.isAdmin ?? false,
      courierRecord: courier
        ? {
            name: courier.name,
            areas: courier.areas ?? [],
            area: courier.area ?? "",
          }
        : null,
      courierOrders: asCourier.map((o) => ({
        id: o._id,
        status: o.status,
        customer: o.customerName,
        hidden: Boolean(o.hiddenForCourierAt),
      })),
      customerOrders: asCustomer.map((o) => ({
        id: o._id,
        status: o.status,
        items: o.items,
      })),
    };
  },
});
