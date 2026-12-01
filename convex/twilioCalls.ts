"use node";

import { action } from "./_generated/server";
import { v } from "convex/values";

// تشخيص متقدم لمكالمات Twilio: بيقرأ آخر المكالمات وأسباب فشلها من سجلات Twilio
// عشان نعرف بالظبط ليه المكالمة بتفشل (خطأ 21216 أو غيره).
export const recentCalls = action({
  args: { limit: v.optional(v.number()) },
  handler: async (_ctx, args) => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!accountSid || !authToken) {
      return { ok: false, error: "بيانات Twilio ناقصة" };
    }
    const auth =
      "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");
    const limit = args.limit ?? 20;

    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Calls.json?PageSize=${limit}`,
      { headers: { Authorization: auth } },
    );
    const json: any = await res.json();

    return {
      ok: res.ok,
      calls: (json?.calls ?? []).map((c: any) => ({
        sid: c.sid,
        to: c.to,
        from: c.from,
        status: c.status,
        direction: c.direction,
        duration: c.duration,
        startTime: c.start_time,
        price: c.price,
      })),
    };
  },
});

// قراءة صلاحيات الاتصال على مستوى الحساب (Voice Dialing Permissions)
export const voiceSettings = action({
  args: {},
  handler: async () => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!accountSid || !authToken) {
      return { ok: false, error: "بيانات Twilio ناقصة" };
    }
    const auth =
      "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");

    // إعدادات الحساب
    const accRes = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}.json`,
      { headers: { Authorization: auth } },
    );
    const acc: any = await accRes.json();

    // صلاحيات الاتصال الدولي على مستوى الحساب
    const settingsRes = await fetch(
      `https://voice.twilio.com/v1/Settings`,
      { headers: { Authorization: auth } },
    );
    const settings: any = await settingsRes.json();

    return {
      ok: true,
      accountType: acc?.type ?? null,
      accountStatus: acc?.status ?? null,
      dialingPermissions: settings?.dialing_permissions_inheritance ?? null,
      raw: settings,
    };
  },
});
