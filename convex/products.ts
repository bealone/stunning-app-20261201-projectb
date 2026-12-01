import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("products").order("desc").take(200);
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    description: v.string(),
    price: v.number(),
    category: v.string(),
    image: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("يجب تسجيل الدخول أولاً");
    }
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) {
      throw new Error("ليس لديك صلاحية لإضافة منتجات");
    }
    await ctx.db.insert("products", {
      ...args,
      createdAt: Date.now(),
    });
  },
});

export const update = mutation({
  args: {
    id: v.id("products"),
    name: v.string(),
    description: v.string(),
    price: v.number(),
    category: v.string(),
    image: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("يجب تسجيل الدخول أولاً");
    }
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) {
      throw new Error("ليس لديك صلاحية لتعديل المنتجات");
    }
    const { id, ...rest } = args;
    await ctx.db.patch(id, rest);
  },
});

export const setUnavailable = mutation({
  args: { id: v.id("products"), unavailable: v.boolean() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");
    await ctx.db.patch(args.id, { unavailable: args.unavailable });
  },
});

export const remove = mutation({
  args: { id: v.id("products") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("يجب تسجيل الدخول أولاً");
    }
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) {
      throw new Error("ليس لديك صلاحية لحذف المنتجات");
    }
    await ctx.db.delete(args.id);
  },
});
