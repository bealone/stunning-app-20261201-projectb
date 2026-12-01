import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const track = query({
  args: { trackingNumber: v.string() },
  handler: async (ctx, args) => {
    const shipment = await ctx.db
      .query("shipments")
      .withIndex("by_tracking", (q) =>
        q.eq("trackingNumber", args.trackingNumber),
      )
      .first();
    return shipment ?? null;
  },
});

export const create = mutation({
  args: {
    trackingNumber: v.string(),
    senderName: v.string(),
    senderPhone: v.string(),
    receiverName: v.string(),
    receiverPhone: v.string(),
    origin: v.string(),
    destination: v.string(),
    weight: v.string(),
    status: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("shipments", {
      ...args,
      createdAt: Date.now(),
    });
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("shipments").order("desc").take(200);
  },
});
