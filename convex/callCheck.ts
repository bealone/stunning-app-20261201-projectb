"use node";

import { action } from "./_generated/server";
import { v } from "convex/values";
import { api } from "./_generated/api";
import { getAuthUserId } from "@convex-dev/auth/server";

// صفحة اختبار الاتصال لحساب واحد بس (vsrohost) — مش لأي أدمن تاني
const MASTER_USERNAME = "vsrohost";

// فحص أرقام المناديب على Twilio — بيقول مين رقمه بيرفض المكالمات
// (خطأ 21216: شركة المحمول المصرية بترفض استقبال المكالمة على الرقم ده)
//
// بنعمل مكالمة تجريبية قصيرة جداً لكل رقم (5 ثواني) ونقرا سبب الفشل من Twilio.
// المكالمة بتتقفل فوراً — الهدف بس معرفة هل الرقم بيقبل ولا لأ.

type Row = {
  name: string;
  phone: string;
  ok: boolean;
  reason: string;
  code: number | null;
};

// سبب الفشل بالعربي من كود Twilio
function explain(code: number | null, message: string): string {
  if (code === 21216) {
    return "شركة الاتصالات بترفض استقبال المكالمات الدولية على الرقم ده — لازم يتغيّر";
  }
  if (code === 21210 || code === 21212) {
    return "الرقم غير صالح أو غير موثّق في Twilio";
  }
  if (code === 21211) return "الرقم مكتوب بصيغة غلط";
  if (code === 21606) return "الرقم مش مسموح له في الحساب";
  if (code === 13224) return "الرقم مش مسجّل في الحساب التجريبي";
  if (code === 20003) return "رصيد Twilio مش كافي";
  if (code) return message || `خطأ رقم ${code}`;
  return message || "سبب غير معروف";
}

export const checkCourierNumbers = action({
  args: { only: v.optional(v.string()) },
  handler: async (ctx, args): Promise<{ ok: boolean; error?: string; rows: Row[] }> => {
    // الحماية على الخادم: الفحص متاح لحساب vsrohost بس
    const meId = await getAuthUserId(ctx);
    if (!meId) {
      return { ok: false, error: "يجب تسجيل الدخول أولاً", rows: [] };
    }
    const me = await ctx.runQuery(api.users.getUserById, { userId: meId });
    const isMaster =
      !!me?.isAdmin &&
      (me?.email ?? "").trim().toLowerCase() === MASTER_USERNAME;
    if (!isMaster) {
      return {
        ok: false,
        error: "اختبار الاتصال متاح لحساب واحد بس — مش متاح لحسابك",
        rows: [],
      };
    }

    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const fromNumber = process.env.TWILIO_PHONE_NUMBER;
    if (!accountSid || !authToken || !fromNumber) {
      return {
        ok: false,
        error: "بيانات Twilio ناقصة — تأكد من إعدادات الحساب",
        rows: [],
      };
    }
    const auth =
      "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");

    // قائمة المناديب من نفس المصدر اللي لوحة التحكم بتقرا منه
    const couriers: any[] = await ctx.runQuery(api.couriers.listLite, {});
    const target = (args.only ?? "").trim().toLowerCase();
    const list = target
      ? couriers.filter(
          (c) =>
            (c.name ?? "").toLowerCase().includes(target) ||
            (c.phone ?? "").includes(target),
        )
      : couriers;

    const rows: Row[] = [];

    for (const c of list) {
      const phone = (c.phone ?? "").trim();
      if (!phone) {
        rows.push({
          name: c.name ?? "بدون اسم",
          phone: "",
          ok: false,
          reason: "مفيش رقم مسجّل للمندوب",
          code: null,
        });
        continue;
      }

      // مكالمة تجريبية قصيرة — بنقفلها فوراً بعد ما Twilio يبدأها
      const body = new URLSearchParams({
        To: phone,
        From: fromNumber,
        Timeout: "5",
        MachineDetection: "Enable",
        Url: "https://handler.twilio.com/twiml/EH00000000000000000000000000000000",
      });

      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Calls.json`,
        {
          method: "POST",
          headers: {
            Authorization: auth,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: body.toString(),
        },
      );

      const json: any = await res.json().catch(() => ({}));

      if (!res.ok) {
        const code = typeof json?.code === "number" ? json.code : null;
        rows.push({
          name: c.name ?? "بدون اسم",
          phone,
          ok: false,
          reason: explain(code, json?.message ?? ""),
          code,
        });
        continue;
      }

      // المكالمة اتعملت — بنقفلها فوراً عشان الرقم ميرنش عند المندوب
      const sid = json?.sid;
      if (sid) {
        await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Calls/${sid}.json`,
          {
            method: "POST",
            headers: {
              Authorization: auth,
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: new URLSearchParams({ Status: "completed" }).toString(),
          },
        ).catch(() => {});
      }

      rows.push({
        name: c.name ?? "بدون اسم",
        phone,
        ok: true,
        reason: "الرقم بيقبل المكالمات",
        code: null,
      });
    }

    return { ok: true, rows };
  },
});
