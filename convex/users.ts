import { query, mutation, action } from "./_generated/server";
import { v } from "convex/values";
import {
  getAuthUserId,
  createAccount,
  modifyAccountCredentials,
} from "@convex-dev/auth/server";
import { api, internal } from "./_generated/api";
import * as XLSX from "xlsx";
import {
  applyCustomerCountDelta,
  normalizeGroup as normalizeCountGroup,
  readCustomerCount,
} from "./customerCounts";

// قائمة المستخدمين (للأدمن فقط)
export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) return [];
    // آخر 500 مستخدم بس — القوائم الكبيرة بتستخدم listCustomers المرقّمة
    return await ctx.db.query("users").order("desc").take(500);
  },
});

// قائمة العملاء مع ترقيم صفحات وبحث وفلترة (للأدمن فقط)
// عشان صفحة العملاء تبقى سريعة حتى مع آلاف العملاء — بنجيب 50 عميل بس في المرة
// ملاحظة: حسابات العملاء كلها بتفضل موجودة للأبد — مفيش أي حد زمني عليها
export const listCustomers = query({
  args: {
    page: v.number(),
    pageSize: v.number(),
    search: v.optional(v.string()),
    group: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return { customers: [], total: 0 };
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) return { customers: [], total: 0 };

    const pageSize = Math.min(Math.max(args.pageSize, 1), 50);
    const page = Math.max(args.page, 0);

    // فلترة بالبحث (اسم/هاتف/إيميل) والمجموعة
    const q = (args.search ?? "").trim().toLowerCase();
    const group = args.group ?? "الكل";

    const normalizeGroup = (raw: string | undefined | null): string => {
      const g = (raw ?? "").trim();
      if (!g) return "بدون مجموعة";
      if (g === "داتا ١" || g === "داتا 1") return "واتس مصطفي";
      if (g === "داتا ٢" || g === "داتا 2") return "واتس MK";
      if (g === "داتا ٣" || g === "داتا 3") return "واتس كريم";
      return g;
    };

    const matchesGroup = (c: any) =>
      group === "الكل" || normalizeGroup(c.dataGroup) === group;

    // البحث: بنستخدم فهرس البحث السريع (search_text) بدل اللف على كل العملاء
    // اللف على كل العملاء في طلب واحد كان بيعلّق مع الألف+ عميل
    if (q) {
      const found: any[] = [];
      const seen = new Set<string>();

      const push = (c: any) => {
        if (!c || c.role !== "customer") return;
        if (seen.has(c._id)) return;
        if (!matchesGroup(c)) return;
        seen.add(c._id);
        found.push(c);
      };

      // كل بحث نصي بيتحاسب بحجم فهرس البحث كله (حوالي 700 كيلوبايت للبحث الواحد)
      // فالبحث بالرقم أو باسم المستخدم بيروح لفهرس الهاتف/اليوزر العادي (أرخص بكتير وأدق)
      // والبحث النصي بيفضل للأسماء بس
      const compact = q
        .replace(/[٠-٩]/g, (ch) => String("٠١٢٣٤٥٦٧٨٩".indexOf(ch)))
        .replace(/[۰-۹]/g, (ch) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(ch)))
        .replace(/[\s\-().\u200e\u200f\u202a-\u202e]/g, "");
      // نطاق "يبدأ بـ" على فهرس عادي: من النص نفسه لحد النص بعد آخر حرف
      const after = (prefix: string) =>
        prefix.slice(0, -1) +
        String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1);
      const phoneStartsWith = (prefix: string) =>
        ctx.db
          .query("users")
          .withIndex("phone", (q2) =>
            q2.gte("phone", prefix).lt("phone", after(prefix)),
          )
          .take(300);
      const usernameStartsWith = (prefix: string) =>
        ctx.db
          .query("users")
          .withIndex("email", (q2) =>
            q2.gte("email", prefix).lt("email", after(prefix)),
          )
          .take(300);

      if (/^\+?\d+$/.test(compact)) {
        // رقم هاتف (كامل أو أوله): بالصيغة المحلية والدولية
        const digits = compact.replace(/\D/g, "");
        if (digits.length >= 3) {
          const prefixes = new Set<string>([digits, "+" + digits]);
          if (digits.startsWith("00")) prefixes.add("+" + digits.slice(2));
          else if (digits.startsWith("0")) prefixes.add("+20" + digits.slice(1));
          for (const p of prefixes) {
            if (found.length >= 300) break;
            for (const c of await phoneStartsWith(p)) push(c);
          }
        }
        const start = page * pageSize;
        return {
          customers: found.slice(start, start + pageSize),
          total: found.length,
        };
      }

      if (/^[a-z][a-z0-9._-]*\d[a-z0-9._-]*$/.test(compact)) {
        // اسم مستخدم (زي birgo123456)
        for (const c of await usernameStartsWith(compact)) push(c);
        const start = page * pageSize;
        return {
          customers: found.slice(start, start + pageSize),
          total: found.length,
        };
      }

      // بحث نصي بالاسم — حرفين على الأقل (حرف واحد بيرجّع أي حد وبيتحاسب بالكامل)
      if (q.length >= 2) {
        const hits = await ctx.db
          .query("users")
          .withSearchIndex("search_text", (s) =>
            s.search("searchText", q).eq("role", "customer"),
          )
          .take(300);
        for (const c of hits) push(c);
      }

      // بحث برقم الهاتف بالظبط (بالصيغة المتخزنة وبصيغة + كود مصر)
      const digits = q.replace(/[^\d]/g, "");
      if (digits.length >= 3) {
        const variants = new Set<string>([digits]);
        if (digits.startsWith("0")) variants.add("+20" + digits.slice(1));
        if (digits.startsWith("20")) variants.add("+" + digits);
        if (digits.startsWith("0020")) variants.add("+20" + digits.slice(4));
        for (const v of variants) {
          push(
            await ctx.db
              .query("users")
              .withIndex("phone", (q2) => q2.eq("phone", v))
              .first(),
          );
        }
      }

      // بحث باسم المستخدم بالظبط
      push(
        await ctx.db
          .query("users")
          .withIndex("email", (q2) => q2.eq("email", q))
          .first(),
      );

      const start = page * pageSize;
      return {
        customers: found.slice(start, start + pageSize),
        total: found.length,
      };
    }

    // بدون بحث: بنلف على العملاء بالترتيب ونعدّ لحد ما نوصل لبداية الصفحة المطلوبة
    // (مفيش skip في Convex، فبنعدّ بالترتيب — كده أي صفحة بتجيب عملاءها الحقيقيين)
    const skip = page * pageSize;
    const pageRows: any[] = [];
    let seen = 0;
    let hasMore = false;

    const cursor = ctx.db
      .query("users")
      .withIndex("by_role", (q2) => q2.eq("role", "customer"))
      .order("desc");

    for await (const c of cursor) {
      if (seen < skip) {
        seen++;
        continue;
      }
      if (pageRows.length < pageSize) {
        pageRows.push(c);
      } else {
        // فيه عميل زيادة بعد آخر عنصر في الصفحة — يعني فيه صفحة تالية
        hasMore = true;
        break;
      }
    }

    return { customers: pageRows, total: -1, hasMore };
  },
});

// عدّاد العملاء (لكل مجموعة أو للكل) — بيشتغل على دفعات صغيرة
// عشان صفحة العملاء تعرف العدد الإجمالي من غير ما تعلّق
export const countCustomers = query({
  args: { group: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return 0;
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) return 0;

    const group = args.group ?? "الكل";

    // العدد المحفوظ (مستند واحد) بدل قراءة كل العملاء مع كل فتح للصفحة
    const stored = await readCustomerCount(ctx, group);
    if (stored !== null) return stored;

    const normalizeGroup = normalizeCountGroup;

    // احتياطي لو العدّاد لسه ماتحسبش: بنعدّ كل العملاء بالترتيب
    let count = 0;
    const cursor = ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "customer"));

    for await (const c of cursor) {
      if (group === "الكل" || normalizeGroup(c.dataGroup) === group) {
        count++;
      }
    }
    return count;
  },
});

// بناء نص البحث الموحّد لعميل (الاسم + الرقم + اسم المستخدم)
// بنخزنه في الحقل searchText عشان البحث يبقى فوري عن طريق فهرس البحث
function buildSearchText(
  name?: string | null,
  phone?: string | null,
  email?: string | null,
): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  return [name ?? "", phone ?? "", digits, email ?? ""]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ");
}

// تحديث نص البحث لكل العملاء القدامى (مرة واحدة)
// عشان البحث يشتغل معاهم من غير ما نضطر نعدّل كل عميل بإيدينا
export const backfillSearchText = mutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, args) => {
    let updated = 0;
    const batch: any = await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "customer"))
      .paginate({ numItems: 60, cursor: args.cursor ?? null });
    for (const c of batch.page) {
      const text = buildSearchText(c.name, c.phone, c.email);
      if (c.searchText !== text) {
        await ctx.db.patch(c._id, { searchText: text });
        updated++;
      }
    }
    return {
      updated,
      isDone: batch.isDone,
      cursor: batch.continueCursor,
    };
  },
});

// قائمة خفيفة للعملاء (اسم + رقم + مجموعة بس) — لتبويب رسالة الترحيب
// بترجّع الحقول اللي الشاشة محتاجاها فقط، بدل تحميل كل بيانات المستخدم
export const listCustomersLite = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) return [];

    const limit = Math.min(Math.max(args.limit ?? 300, 1), 2000);
    const rows = await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "customer"))
      .order("desc")
      .take(limit);

    // نستبعد أي حساب اتحذف من لوحة التحكم (مبقاش عنده حساب دخول)
    const alive: typeof rows = [];
    for (const c of rows) {
      const acc = await ctx.db
        .query("authAccounts")
        .withIndex("userIdAndProvider", (q) => q.eq("userId", c._id))
        .first();
      if (acc) alive.push(c);
    }

    return alive.map((c) => ({
      _id: c._id,
      name: c.name ?? "",
      phone: c.phone ?? "",
      dataGroup: c.dataGroup ?? "",
    }));
  },
});

// التحقق من وجود إيميل (query داخلي)
export const emailExists = query({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", args.email))
      .first();
    return existing !== null;
  },
});

// جلب مستخدم باسم المستخدم (query داخلي)
export const getUserByEmail = query({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", args.email))
      .first();
  },
});

// التحقق من صحة اسم المستخدم: إنجليزي صغير فقط (بدون عربي، بدون مسافات، بدون رموز)
function validateUsername(raw: string): string {
  const username = raw.trim().toLowerCase();
  if (!username) throw new Error("اسم المستخدم مطلوب");
  // رفض أي حروف عربية
  if (/[\u0600-\u06FF]/.test(username)) {
    throw new Error("اسم المستخدم يجب أن يكون بالإنجليزية فقط");
  }
  // السماح فقط بالحروف الإنجليزية والأرقام والشرطة السفلية والنقطة
  if (!/^[a-z0-9._-]+$/.test(username)) {
    throw new Error(
      "اسم المستخدم يجب أن يحتوي على حروف إنجليزية وأرقام فقط (بدون مسافات أو رموز)",
    );
  }
  return username;
}

// إدراج سجل مندوب (mutation داخلي)
export const insertCourier = mutation({
  args: {
    name: v.string(),
    phone: v.string(),
    areas: v.array(v.string()),
    areaIds: v.array(v.id("areas")),
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("couriers", {
      name: args.name,
      phone: args.phone,
      area: args.areas[0] ?? "",
      areaId: args.areaIds[0],
      areas: args.areas,
      areaIds: args.areaIds,
      userId: args.userId,
      status: "متاح",
      createdAt: Date.now(),
    });
  },
});

// تحديث مناطق المندوب (للأدمن)
export const updateCourierAreas = mutation({
  args: {
    courierId: v.id("couriers"),
    areas: v.array(v.string()),
    areaIds: v.array(v.id("areas")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    await ctx.db.patch(args.courierId, {
      area: args.areas[0] ?? "",
      areaId: args.areaIds[0],
      areas: args.areas,
      areaIds: args.areaIds,
    });
  },
});

// رفع قائمة عملاء دفعة واحدة (اسم + رقم موبايل)
// كل عميل يحصل على حساب دخول: يوزر = "برجو" + رقمين متغيرين، باسورد = 123123
// اسم العميل = الاسم الحقيقي من الملف
// أي رقم متكرر يتم تخطيه تلقائياً (لا يُضاف مرتين)
export const bulkCreateCustomers = action({
  args: {
    customers: v.array(
      v.object({
        name: v.string(),
        phone: v.string(),
      }),
    ),
    dataGroup: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) throw new Error("يجب تسجيل الدخول أولاً");
    const admin = await ctx.runQuery(api.users.getUserById, {
      userId: adminId,
    });
    if (!admin?.isAdmin) throw new Error("ليس لديك صلاحية");

    let added = 0;
    let skipped = 0;
    let grouped = 0;

    try {
      for (const c of args.customers) {
        const name = c.name.trim();
        const phone = c.phone.trim();
        if (!phone) {
          skipped++;
          continue;
        }

        // لو الرقم موجود بالفعل (نفس الرقم = نفس العميل):
        // نضيف له المجموعة بس من غير ما نلمس اليوزر أو الباسورد
        const existing = await ctx.runQuery(api.users.findByPhone, { phone });
        if (existing) {
          if (args.dataGroup && existing.dataGroup !== args.dataGroup) {
            await ctx.runMutation(api.users.setDataGroup, {
              userId: existing._id,
              dataGroup: args.dataGroup,
            });
            grouped++;
          } else {
            skipped++;
          }
          continue;
        }

        // توليد يوزر فريد: "birgo" + 6 أرقام عشوائية (مليون احتمال)
        const username = await generateUniqueUsername(ctx);
        if (!username) {
          skipped++;
          continue;
        }

        // إنشاء حساب دخول للعميل — نحتفظ بالاسم الحقيقي من الملف
        await createAccount(ctx, {
          provider: "password",
          account: { id: username, secret: "123123" },
          profile: {
            name: name || phone,
            email: username,
            phone,
            role: "customer",
            dataGroup: args.dataGroup,
            searchText: buildSearchText(name || phone, phone, username),
          },
        });
        added++;
      }
    } finally {
      // تحديث عدّاد العملاء بالعملاء الجداد (حتى لو حصل خطأ في النص)
      if (added > 0) {
        await ctx.runMutation(internal.customerCounts.applyDelta, {
          deltas: [{ group: normalizeCountGroup(args.dataGroup), delta: added }],
        });
      }
    }

    return { added, skipped, grouped };
  },
});

// استيراد قائمة عملاء من رابط جوجل درايف
// يقبل رابط مشاركة عادي ويحوّله لرابط تحميل مباشر، ثم يقرأ المحتوى ويضيف العملاء
export const importFromGoogleDrive = action({
  args: {
    url: v.string(),
    dataGroup: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) throw new Error("يجب تسجيل الدخول أولاً");
    const admin = await ctx.runQuery(api.users.getUserById, {
      userId: adminId,
    });
    if (!admin?.isAdmin) throw new Error("ليس لديك صلاحية");

    // تحويل رابط جوجل درايف إلى رابط تحميل مباشر
    const directUrl = toDirectDownloadUrl(args.url);
    if (!directUrl) {
      throw new Error(
        "رابط جوجل درايف غير صالح — تأكد من نسخ رابط المشاركة الصحيح",
      );
    }

    // جلب محتوى الملف من جوجل درايف
    let buffer: ArrayBuffer;
    try {
      const res = await fetch(directUrl);
      if (!res.ok) {
        throw new Error(
          "تعذر تحميل الملف من جوجل درايف — تأكد أن الملف متاح لأي شخص لديه الرابط",
        );
      }
      buffer = await res.arrayBuffer();
    } catch (err) {
      if (err instanceof Error && err.message.includes("جوجل درايف")) {
        throw err;
      }
      throw new Error(
        "تعذر الوصول إلى الملف — تأكد أن رابط المشاركة مضبوط على (أي شخص لديه الرابط)",
      );
    }

    if (!buffer || buffer.byteLength === 0) {
      throw new Error("الملف فارغ — لا توجد بيانات للاستيراد");
    }

    // لو جوجل درايف رجّع صفحة HTML (تحذير فحص الفيروسات للملفات الكبيرة)
    // أو صفحة تسجيل دخول، ننبه المستخدم بوضوح
    const headText = new TextDecoder("utf-8").decode(buffer.slice(0, 2000));
    if (/<html|<body|virus|scan|sign in|login/i.test(headText)) {
      throw new Error(
        "تعذر قراءة الملف من جوجل درايف — تأكد أن الملف متاح لأي شخص لديه الرابط، أو حمّل الملف وارفعه مباشرة",
      );
    }

    // تحليل الملف إلى قائمة عملاء (اسم + رقم) — يدعم الإكسيل والـ CSV
    const customers = parseCustomersBuffer(buffer);
    if (customers.length === 0) {
      throw new Error(
        "لم يتم العثور على أسماء وأرقام في الملف — تأكد من أن الملف يحتوي على عمود اسم وعمود رقم",
      );
    }

    // إعادة استخدام نفس منطق الإضافة الجماعية
    let added = 0;
    let skipped = 0;
    let grouped = 0;

    try {
      for (const c of customers) {
        const name = c.name.trim();
        const phone = c.phone.trim();
        if (!phone) {
          skipped++;
          continue;
        }

        // لو الرقم موجود بالفعل: نضيف له المجموعة بس من غير ما نلمس حسابه
        const existing = await ctx.runQuery(api.users.findByPhone, { phone });
        if (existing) {
          if (args.dataGroup && existing.dataGroup !== args.dataGroup) {
            await ctx.runMutation(api.users.setDataGroup, {
              userId: existing._id,
              dataGroup: args.dataGroup,
            });
            grouped++;
          } else {
            skipped++;
          }
          continue;
        }

        const username = await generateUniqueUsername(ctx);
        if (!username) {
          skipped++;
          continue;
        }

        await createAccount(ctx, {
          provider: "password",
          account: { id: username, secret: "123123" },
          profile: {
            name: name || phone,
            email: username,
            phone,
            role: "customer",
            dataGroup: args.dataGroup,
            searchText: buildSearchText(name || phone, phone, username),
          },
        });
        added++;
      }
    } finally {
      // تحديث عدّاد العملاء بالعملاء الجداد (حتى لو حصل خطأ في النص)
      if (added > 0) {
        await ctx.runMutation(internal.customerCounts.applyDelta, {
          deltas: [{ group: normalizeCountGroup(args.dataGroup), delta: added }],
        });
      }
    }

    return { added, skipped, grouped, total: customers.length };
  },
});

// توليد اسم مستخدم فريد غير مستخدم: "birgo" + 6 أرقام عشوائية
// نطاق مليون احتمال يضمن عدم نفاد الأسماء حتى مع آلاف العملاء
async function generateUniqueUsername(ctx: any): Promise<string | null> {
  for (let attempt = 0; attempt < 50; attempt++) {
    const suffix = String(Math.floor(Math.random() * 1000000)).padStart(6, "0");
    const candidate = `birgo${suffix}`;
    const exists = await ctx.runQuery(api.users.emailExists, {
      email: candidate,
    });
    if (!exists) {
      return candidate;
    }
  }
  return null;
}

// تنظيف رقم الهاتف: نحتفظ بالأرقام وعلامة + فقط
function cleanPhone(raw: string): string {
  if (!raw) return "";
  let s = String(raw).trim();
  // لو الرقم مكتوب بصيغة علمية (مثل 1.00123E+10) نصلحه
  if (/^\d+(\.\d+)?[eE]\+?\d+$/.test(s)) {
    const num = Number(s);
    if (Number.isFinite(num)) {
      s = String(Math.round(num));
    }
  }
  s = s.replace(/[^\d+]/g, "");
  return s;
}

// هل النص يبدو كرقم هاتف صالح؟
function looksLikePhone(s: string): boolean {
  const digits = s.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

// هل النص يحتوي على حروف (عربي أو إنجليزي)؟ — عشان نتأكد إنه اسم مش رقم تسلسلي
function hasLetters(s: string): boolean {
  return /[a-zA-Z\u0600-\u06FF]/.test(s);
}

// تحليل محتوى الملف (إكسيل أو CSV) إلى قائمة عملاء (اسم + رقم)
// ياخد الاسم والرقم بس ويتجاهل أي أعمدة تانية
function parseCustomersBuffer(
  buffer: ArrayBuffer,
): { name: string; phone: string }[] {
  // نحاول قراءة الملف كإكسيل أولاً
  try {
    const workbook = XLSX.read(buffer, { type: "array" });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    if (firstSheet) {
      const rows: any[][] = XLSX.utils.sheet_to_json(firstSheet, {
        header: 1,
        raw: false,
        defval: "",
      });

      // نحدد فهرس عمود الاسم وعمود الرقم من سطر العناوين
      let nameCol = -1;
      let phoneCol = -1;
      let dataStart = 0;

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length === 0) continue;
        const cells = row.map((c) => String(c ?? "").trim());
        // نبحث عن سطر فيه عنوان "اسم" وعنوان "رقم/هاتف/موبايل"
        let foundName = -1;
        let foundPhone = -1;
        cells.forEach((cell, idx) => {
          const c = cell.toLowerCase();
          // نزيل المسافات الزائدة والرموز عشان نقارن العنوان بدقة
          const normalized = c.replace(/\s+/g, " ").trim();
          if (
            /(اسم|الاسم|name|full name|fullname|العميل|customer|الاسم الكامل)/.test(
              normalized,
            ) &&
            foundName === -1
          ) {
            foundName = idx;
          }
          if (
            /(رقم|الهاتف|الموبايل|موبايل|تليفون|تلفون|phone|mobile|رقم الموبايل|رقم الهاتف)/.test(
              normalized,
            ) &&
            foundPhone === -1
          ) {
            foundPhone = idx;
          }
        });
        if (foundName !== -1 && foundPhone !== -1) {
          nameCol = foundName;
          phoneCol = foundPhone;
          dataStart = i + 1;
          break;
        }
      }

      const customers: { name: string; phone: string }[] = [];

      // لو لقينا أعمدة محددة، ناخد منها مباشرة
      if (nameCol !== -1 && phoneCol !== -1) {
        for (let i = dataStart; i < rows.length; i++) {
          const row = rows[i];
          if (!row || row.length === 0) continue;
          const name = String(row[nameCol] ?? "").trim();
          const phone = cleanPhone(String(row[phoneCol] ?? ""));
          // الاسم لازم يحتوي على حروف (مش أرقام تسلسلية بس)
          if (name && phone && looksLikePhone(phone) && hasLetters(name)) {
            customers.push({ name, phone });
          }
        }
        if (customers.length > 0) return customers;
      }

      // لو مفيش سطر عناوين واضح، نستخدم التخمين الذكي:
      // الاسم = أول خلية نصية، الرقم = أول خلية تشبه رقم هاتف
      for (const row of rows) {
        if (!row || row.length === 0) continue;
        const cells = row.map((c) => String(c ?? "").trim()).filter(Boolean);
        if (cells.length === 0) continue;

        const joined = cells.join(" ");
        if (
          /^(اسم|الاسم|name|full name|fullname|رقم|الهاتف|phone|mobile|موبايل|تليفون)/i.test(
            joined,
          )
        ) {
          continue;
        }

        let phone = "";
        let name = "";
        for (const cell of cells) {
          const cleaned = cleanPhone(cell);
          if (!phone && cleaned && looksLikePhone(cleaned)) {
            phone = cleaned;
          }
        }
        // الاسم = أول خلية تحتوي على حروف (مش أرقام تسلسلية)
        for (const cell of cells) {
          const cleaned = cleanPhone(cell);
          if (!looksLikePhone(cleaned) && hasLetters(cell)) {
            name = cell;
            break;
          }
        }
        // لو الاسم والرقم في نفس الخلية (مثل "أحمد محمد 01012345678")
        // نستخرج الرقم وناخد باقي النص كاسم
        if (!name && phone) {
          for (const cell of cells) {
            const cleaned = cleanPhone(cell);
            if (cleaned === phone) {
              // نزيل الرقم من النص والباقي هو الاسم
              const withoutPhone = cell
                .replace(new RegExp(phone.replace(/[+]/g, "\\+")), "")
                .replace(/\d+/g, "")
                .trim();
              if (withoutPhone) {
                name = withoutPhone;
                break;
              }
            }
          }
        }
        if (!name && cells.length > 0) name = cells[0];

        if (name && phone) {
          customers.push({ name, phone });
        }
      }

      if (customers.length > 0) return customers;
    }
  } catch {
    // لو فشل قراءة الإكسيل، نكمل ونحاول كـ CSV نصي
  }

  // نقرأ كـ CSV نصي
  const text = new TextDecoder("utf-8").decode(buffer);
  let content = text;
  if (content.charCodeAt(0) === 0xfeff) {
    content = content.slice(1);
  }
  return parseCustomersText(content);
}

// تحويل رابط جوجل درايف إلى رابط تحميل مباشر
function toDirectDownloadUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;

  // الصيغ المدعومة:
  // 1) https://drive.google.com/file/d/FILE_ID/view?usp=...
  // 2) https://drive.google.com/open?id=FILE_ID
  // 3) https://drive.google.com/uc?id=FILE_ID&export=download
  // 4) https://docs.google.com/spreadsheets/d/FILE_ID/...
  // 5) https://drive.google.com/drive/folders/... (غير مدعوم — مجلد)
  const fileMatch = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch) {
    return `https://drive.google.com/uc?export=download&id=${fileMatch[1]}`;
  }

  const openMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (openMatch) {
    return `https://drive.google.com/uc?export=download&id=${openMatch[1]}`;
  }

  const sheetsMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (sheetsMatch) {
    // لجداول جوجل شيت نستخدم رابط التصدير CSV
    return `https://docs.google.com/spreadsheets/d/${sheetsMatch[1]}/export?format=csv`;
  }

  // لو الرابط فيه معرّف ملف بصيغة أخرى (مثل /d/FILE_ID)
  const dMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (dMatch) {
    return `https://drive.google.com/uc?export=download&id=${dMatch[1]}`;
  }

  return null;
}

// تحليل نص الملف إلى قائمة عملاء (اسم + رقم)
function parseCustomersText(text: string): { name: string; phone: string }[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const customers: { name: string; phone: string }[] = [];
  for (const line of lines) {
    // نتخطى سطر العناوين لو موجود
    if (
      /^(اسم|الاسم|name|full name|fullname|رقم|الهاتف|phone|mobile|موبايل|تليفون)/i.test(
        line,
      )
    ) {
      continue;
    }

    // نقسم السطر على فاصلة أو تاب أو فاصلة منقوطة
    const parts = line.split(/[,;\t]/).map((p) => p.trim()).filter(Boolean);
    if (parts.length === 0) continue;

    let name = "";
    let phone = "";
    if (parts.length === 1) {
      const single = parts[0];
      const m = single.match(/^(.*?)(\+?\d[\d\s-]{6,})$/);
      if (m) {
        name = m[1].trim();
        phone = cleanPhone(m[2]);
      } else {
        name = single;
      }
    } else {
      // نبحث عن رقم في الأجزاء
      for (const p of parts) {
        const cleaned = cleanPhone(p);
        if (!phone && cleaned && looksLikePhone(cleaned)) {
          phone = cleaned;
        }
      }
      // الاسم = أول جزء يحتوي على حروف (مش أرقام تسلسلية)
      for (const p of parts) {
        const cleaned = cleanPhone(p);
        if (!looksLikePhone(cleaned) && hasLetters(p)) {
          name = p;
          break;
        }
      }
      if (!name) name = parts[0];
    }

    if (name && phone) {
      customers.push({ name, phone });
    }
  }
  return customers;
}

// حذف عميل (للأدمن) — يحذف حساب المستخدم وسجل العميل المرتبط
export const deleteCustomer = mutation({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) throw new Error("يجب تسجيل الدخول أولاً");
    const admin = await ctx.db.get(adminId);
    if (!admin?.isAdmin) throw new Error("ليس لديك صلاحية");

    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error("العميل غير موجود");
    if (target.role !== "customer") {
      throw new Error("يمكن حذف حسابات العملاء فقط");
    }

    // حذف سجلات المصادقة المرتبطة بالحساب
    const authAccounts = await ctx.db
      .query("authAccounts")
      .withIndex("userIdAndProvider", (q) => q.eq("userId", args.userId))
      .collect();

    // حذف رموز التحقق المرتبطة بالحسابات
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

    // حذف الجلسات ورموز التحديث المرتبطة
    const authSessions = await ctx.db
      .query("authSessions")
      .withIndex("userId", (q) => q.eq("userId", args.userId))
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

    // حذف اشتراكات الإشعارات عشان ميجيلوش أي تنبيه بعد الحذف
    const subs = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
    for (const s of subs) {
      await ctx.db.delete(s._id);
    }

    // حذف سجل الترحيب المرتبط بالعميل (لو موجود)
    const sent = await ctx.db
      .query("welcomeSent")
      .withIndex("by_customer", (q) => q.eq("customerId", args.userId))
      .collect();
    for (const s of sent) await ctx.db.delete(s._id);

    // حذف حساب المستخدم
    await ctx.db.delete(args.userId);
    await applyCustomerCountDelta(ctx, [
      { group: normalizeCountGroup(target.dataGroup), delta: -1 },
    ]);
  },
});

// جلب مستخدم بواسطة المعرّف (query داخلي)
export const getUserById = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.userId);
  },
});

// التحقق من وجود رقم هاتف (query داخلي)
export const phoneExists = query({
  args: { phone: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("phone", (q) => q.eq("phone", args.phone))
      .first();
    return existing !== null;
  },
});

// جلب مستخدم بواسطة رقم الهاتف (query داخلي) — يرجع المستخدم كاملاً
export const findByPhone = query({
  args: { phone: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("users")
      .withIndex("phone", (q) => q.eq("phone", args.phone))
      .first();
  },
});

// إنشاء حساب عميل من لوحة التحكم (للأدمن)
export const createCustomer = action({
  args: {
    name: v.string(),
    email: v.string(),
    password: v.string(),
    phone: v.optional(v.string()),
    dataGroup: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) throw new Error("يجب تسجيل الدخول أولاً");
    const admin = await ctx.runQuery(api.users.getUserById, {
      userId: adminId,
    });
    if (!admin?.isAdmin) throw new Error("ليس لديك صلاحية لإنشاء حسابات");

    const email = validateUsername(args.email);
    if (!args.password) throw new Error("كلمة المرور مطلوبة");

    const exists = await ctx.runQuery(api.users.emailExists, { email });
    if (exists) throw new Error("يوجد حساب مسجل بهذا الاسم بالفعل");

    const { user } = await createAccount(ctx, {
      provider: "password",
      account: { id: email, secret: args.password },
      profile: {
        name: args.name.trim(),
        email,
        phone: args.phone?.trim(),
        role: "customer",
        searchText: buildSearchText(args.name.trim(), args.phone?.trim(), email),
      },
    });
    await ctx.runMutation(internal.customerCounts.applyDelta, {
      deltas: [{ group: normalizeCountGroup(undefined), delta: 1 }],
    });

    // تسجيل العميل تحت المجموعة (الداتا) المختارة من البداية
    if (args.dataGroup && user?._id) {
      await ctx.runMutation(api.users.setDataGroup, {
        userId: user._id,
        dataGroup: args.dataGroup,
      });
    }
  },
});

// إنشاء حساب مندوب من لوحة التحكم (للأدمن)
export const createCourierAccount = action({
  args: {
    name: v.string(),
    email: v.string(),
    password: v.string(),
    phone: v.optional(v.string()),
    areas: v.array(v.string()),
    areaIds: v.array(v.id("areas")),
  },
  handler: async (ctx, args) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) throw new Error("يجب تسجيل الدخول أولاً");
    const admin = await ctx.runQuery(api.users.getUserById, {
      userId: adminId,
    });
    if (!admin?.isAdmin) throw new Error("ليس لديك صلاحية لإنشاء حسابات");

    const email = validateUsername(args.email);
    if (!args.password) throw new Error("كلمة المرور مطلوبة");

    // لو فيه حساب قديم بنفس الاسم (مندوب اتحذف سجله بس حسابه فضل)،
    // بنمسح الحساب القديم الأول عشان الحساب الجديد يشتغل صح
    const oldUser = await ctx.runQuery(api.users.getUserByEmail, { email });
    if (oldUser) {
      if (oldUser.isAdmin) {
        throw new Error("يوجد حساب مسجل بهذا الاسم بالفعل");
      }
      const oldCourier = await ctx.runQuery(api.couriers.getByUser, {
        userId: oldUser._id,
      });
      if (oldCourier) {
        throw new Error("يوجد حساب مسجل بهذا الاسم بالفعل");
      }
      await ctx.runMutation(api.courierCleanup.removeOrphanCourierAccount, {
        userId: oldUser._id,
      });
    }

    // إنشاء حساب المستخدم بدور مندوب
    const { user } = await createAccount(ctx, {
      provider: "password",
      account: { id: email, secret: args.password },
      profile: {
        name: args.name.trim(),
        email,
        phone: args.phone?.trim(),
        role: "courier",
        area: args.areas[0] ?? "",
        areaId: args.areaIds[0],
      },
    });

    // إنشاء سجل المندوب المرتبط بالحساب
    await ctx.runMutation(api.users.insertCourier, {
      name: args.name.trim(),
      phone: args.phone?.trim() ?? "",
      areas: args.areas,
      areaIds: args.areaIds,
      userId: user._id,
    });
  },
});

// إنشاء حساب أدمن (للاستخدام مرة واحدة عند فقدان الأدمن)
export const createAdmin = action({
  args: {
    username: v.string(),
    password: v.string(),
    name: v.optional(v.string()),
    phone: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const username = args.username.trim().toLowerCase();
    if (!username || !args.password) {
      throw new Error("اسم المستخدم وكلمة المرور مطلوبان");
    }

    const exists = await ctx.runQuery(api.users.emailExists, {
      email: username,
    });
    if (exists) throw new Error("يوجد حساب بهذا الاسم بالفعل");

    await createAccount(ctx, {
      provider: "password",
      account: { id: username, secret: args.password },
      profile: {
        name: args.name?.trim() ?? "الأدمن",
        email: username,
        phone: args.phone?.trim(),
        role: "admin",
        isAdmin: true,
      },
    });
  },
});

// تغيير كلمة مرور المستخدم الحالي (للأدمن أو أي مستخدم مسجل)
export const changeMyPassword = action({
  args: {
    newPassword: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");

    if (args.newPassword.length < 4) {
      throw new Error("كلمة المرور يجب أن تكون 4 أحرف على الأقل");
    }

    const user = await ctx.runQuery(api.auth.loggedInUser);
    if (!user?.email) {
      throw new Error("هذا الحساب لا يحتوي على اسم مستخدم");
    }

    await modifyAccountCredentials(ctx, {
      provider: "password",
      account: { id: user.email, secret: args.newPassword },
    });
  },
});

// تغيير كلمة مرور عميل محدد (للأدمن)
export const changeCustomerPassword = action({
  args: {
    userId: v.id("users"),
    newPassword: v.string(),
  },
  handler: async (ctx, args) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) throw new Error("يجب تسجيل الدخول أولاً");
    const admin = await ctx.runQuery(api.users.getUserById, {
      userId: adminId,
    });
    if (!admin?.isAdmin) throw new Error("ليس لديك صلاحية");

    if (args.newPassword.length < 4) {
      throw new Error("كلمة المرور يجب أن تكون 4 أحرف على الأقل");
    }

    const target = await ctx.runQuery(api.users.getUserById, {
      userId: args.userId,
    });
    if (!target) throw new Error("العميل غير موجود");
    if (target.role !== "customer") {
      throw new Error("يمكن تغيير كلمة مرور حسابات العملاء فقط");
    }
    if (!target.email) {
      throw new Error("هذا الحساب لا يحتوي على اسم مستخدم");
    }

    await modifyAccountCredentials(ctx, {
      provider: "password",
      account: { id: target.email, secret: args.newPassword },
    });
  },
});

// جلب اسم المستخدم (اليوزر) الخاص بمندوب معيّن (للأدمن)
export const getCourierUsername = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) return null;
    const admin = await ctx.db.get(adminId);
    if (!admin?.isAdmin) return null;
    const user = await ctx.db.get(args.userId);
    return user?.email ?? null;
  },
});

// تغيير كلمة مرور مندوب محدد (للأدمن)
export const changeCourierPassword = action({
  args: {
    userId: v.id("users"),
    newPassword: v.string(),
  },
  handler: async (ctx, args) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) throw new Error("يجب تسجيل الدخول أولاً");
    const admin = await ctx.runQuery(api.users.getUserById, {
      userId: adminId,
    });
    if (!admin?.isAdmin) throw new Error("ليس لديك صلاحية");

    if (args.newPassword.length < 4) {
      throw new Error("كلمة المرور يجب أن تكون 4 أحرف على الأقل");
    }

    const target = await ctx.runQuery(api.users.getUserById, {
      userId: args.userId,
    });
    if (!target) throw new Error("المندوب غير موجود");
    if (target.role !== "courier") {
      throw new Error("يمكن تغيير كلمة مرور حسابات المناديب فقط");
    }
    if (!target.email) {
      throw new Error("هذا الحساب لا يحتوي على اسم مستخدم");
    }

    await modifyAccountCredentials(ctx, {
      provider: "password",
      account: { id: target.email, secret: args.newPassword },
    });
  },
});

// تعيين مجموعة (واتس مصطفي / واتس MK / واتس كريم) لعميل محدد (للأدمن)
export const setDataGroup = mutation({
  args: {
    userId: v.id("users"),
    dataGroup: v.string(),
  },
  handler: async (ctx, args) => {
    const adminId = await getAuthUserId(ctx);
    if (!adminId) throw new Error("يجب تسجيل الدخول أولاً");
    const admin = await ctx.db.get(adminId);
    if (!admin?.isAdmin) throw new Error("ليس لديك صلاحية");

    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error("العميل غير موجود");

    await ctx.db.patch(args.userId, {
      dataGroup: args.dataGroup,
      searchText: buildSearchText(target.name, target.phone, target.email),
    });
    const from = normalizeCountGroup(target.dataGroup);
    const to = normalizeCountGroup(args.dataGroup);
    if (target.role === "customer" && from !== to) {
      await applyCustomerCountDelta(ctx, [
        { group: from, delta: -1 },
        { group: to, delta: 1 },
      ]);
    }
  },
});

// تعيين دور ومنطقة لمستخدم (للأدمن)
export const setRole = mutation({
  args: {
    id: v.id("users"),
    role: v.string(),
    area: v.optional(v.string()),
    areaId: v.optional(v.id("areas")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.db.get(userId);
    if (!user?.isAdmin) throw new Error("ليس لديك صلاحية");

    const target = await ctx.db.get(args.id);
    await ctx.db.patch(args.id, {
      role: args.role,
      area: args.area,
      areaId: args.areaId,
    });
    const wasCustomer = target?.role === "customer";
    const isCustomer = args.role === "customer";
    if (target && wasCustomer !== isCustomer) {
      await applyCustomerCountDelta(ctx, [
        { group: normalizeCountGroup(target.dataGroup), delta: isCustomer ? 1 : -1 },
      ]);
    }
  },
});
