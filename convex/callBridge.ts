"use node";

import { action } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { api, internal } from "./_generated/api";
import { normalizePhone } from "./phone";

// ===== تحويل مكالمة بين رقمين (أداة الأدمن) =====
// الأدمن بيكتب رقم المتصل ورقم اللي عايز يوصله، والتطبيق يعمل مكالمة:
// 1) Twilio بيتصل بالرقم الأول من رقم Twilio الوسيط.
// 2) أول ما يرد، Twilio بيربطه بالرقم التاني.
// النتيجة: الرقمين بيتكلموا مع بعض من غير ما حد يشوف رقم التاني.
// مفيدة جداً لوصل مندوب بعميل أو العكس.

function bridgeUrl(
  calleePhone: string,
  twilioNumber: string,
  limitSeconds: number,
): string {
  const site = process.env.CONVEX_SITE_URL ?? process.env.SITE_URL ?? "";
  const base = site.replace(/\/$/, "");
  const to = Buffer.from(calleePhone, "utf8").toString("base64");
  return `${base}/twiml/bridge?to=${encodeURIComponent(to)}&from=${encodeURIComponent(twilioNumber)}&limit=${limitSeconds}`;
}

export const connect = action({
  args: {
    callerPhone: v.string(),
    calleePhone: v.string(),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{ success: boolean; callSid: string; caller: string; callee: string }> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");
    const user = await ctx.runQuery(api.auth.loggedInUser);
    if (!user?.isAdmin) throw new Error("الأداة دي للإدارة بس");

    const caller = normalizePhone(args.callerPhone);
    const callee = normalizePhone(args.calleePhone);

    if (!caller) throw new Error("رقم المتصل غير صحيح — اكتبه زي 01012345678");
    if (!callee) throw new Error("رقم الطرف التاني غير صحيح — اكتبه زي 01012345678");
    if (caller === callee) throw new Error("الرقمين متطابقين — اكتب رقمين مختلفين");

    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const twilioNumber = process.env.TWILIO_PHONE_NUMBER;

    if (!accountSid || !authToken || !twilioNumber) {
      throw new Error("خدمة المكالمات غير مفعّلة بعد");
    }

    const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Calls.json`;
    const auth =
      "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");

    // نفس حد المدة المظبوط من صفحة حماية الاتصال
    const limitSeconds = await ctx.runQuery(
      internal.callDuration.maxSeconds,
      {},
    );

    const body = new URLSearchParams({
      To: caller,
      From: twilioNumber,
      Timeout: "40",
      Url: bridgeUrl(callee, twilioNumber, limitSeconds),
      Method: "GET",
    });

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: auth,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });

    if (!res.ok) {
      const text = await res.text();
      let code: number | string = "غير معروف";
      let message = "";
      try {
        const parsed = JSON.parse(text);
        code = parsed.code ?? "غير معروف";
        message = parsed.message ?? "";
      } catch {
        message = text;
      }

      if (code === 21216) {
        throw new Error(
          "شركة الاتصالات بترفض استقبال المكالمة على الرقم الأول — جرّب تبدأ بالرقم التاني أو غيّر الرقم.",
        );
      }
      if (code === 21210 || code === 21212) {
        throw new Error("أحد الرقمين غير صالح أو غير موثّق.");
      }
      throw new Error(`تعذّر بدء المكالمة — الكود: ${code} | ${message}`);
    }

    const created = await res.json();
    return {
      success: true,
      callSid: created.sid as string,
      caller,
      callee,
    };
  },
});
