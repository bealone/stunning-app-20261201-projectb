"use node";

import { action } from "./_generated/server";
import { v } from "convex/values";

// فحص صلاحيات الاتصال على مستوى الحساب لدولة معيّنة (مصر)
// Twilio بيرفض المكالمة بخطأ 21216 لو الأرقام منخفضة الخطورة مش مفعّلة للحساب.
export const accountCountry = action({
  args: { isoCode: v.string() },
  handler: async (_ctx, args) => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!accountSid || !authToken) {
      return { ok: false, error: "بيانات Twilio ناقصة" };
    }
    const auth =
      "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");
    const code = args.isoCode.toUpperCase();

    const res = await fetch(
      `https://voice.twilio.com/v1/DialingPermissions/Countries/${code}`,
      { headers: { Authorization: auth } },
    );
    const json: any = await res.json();

    return {
      ok: res.ok,
      status: res.status,
      country: code,
      lowRisk: json?.low_risk_numbers_enabled ?? null,
      highRisk: json?.high_risk_special_numbers_enabled ?? null,
      tollFree: json?.toll_free_numbers_enabled ?? null,
      raw: json,
    };
  },
});

// تفعيل صلاحيات الاتصال لدولة على مستوى الحساب
export const enableAccountCountry = action({
  args: { isoCode: v.string() },
  handler: async (_ctx, args) => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!accountSid || !authToken) {
      return { ok: false, error: "بيانات Twilio ناقصة" };
    }
    const auth =
      "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");
    const code = args.isoCode.toUpperCase();

    const res = await fetch(
      `https://voice.twilio.com/v1/DialingPermissions/Countries/${code}`,
      {
        method: "POST",
        headers: {
          Authorization: auth,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          LowRiskNumbersEnabled: true,
          HighRiskSpecialNumbersEnabled: true,
          TollFreeNumbersEnabled: true,
        }),
      },
    );

    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }

    return { ok: res.ok, status: res.status, country: code, result: json };
  },
});
