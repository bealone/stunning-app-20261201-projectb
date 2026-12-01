"use node";

import { action } from "./_generated/server";
import { v } from "convex/values";

// فحص وتفعيل صلاحيات الاتصال الدولي (Geo Permissions) في حساب Twilio.
//
// سبب المشكلة: Twilio بيرفض أي مكالمة لرقم في دولة مش مفعّلة في إعدادات
// الحساب، وبيرجّع الخطأ 21216 "Account not allowed to call +20...".
// الحل: نفعّل مصر (EG) وباقي الدول اللي بنشتغل فيها من الـ API نفسه.
export const inspectGeo = action({
  args: {},
  handler: async () => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!accountSid || !authToken) {
      return { ok: false, error: "بيانات Twilio ناقصة" };
    }
    const auth =
      "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");

    const res = await fetch(
      `https://voice.twilio.com/v1/DialingPermissions/Countries?PageSize=300`,
      { headers: { Authorization: auth } },
    );
    const json: any = await res.json();

    const countries = (json?.content ?? []).map((c: any) => ({
      code: c.iso_code,
      name: c.name,
      lowRisk: c.low_risk_numbers_enabled,
      highRisk: c.high_risk_special_numbers_enabled,
      tollFree: c.toll_free_numbers_enabled,
    }));

    const eg = countries.find((c: any) => c.code === "EG");
    return { ok: res.ok, status: res.status, egypt: eg ?? null, total: countries.length };
  },
});

// تفعيل الاتصال بأرقام دولة معيّنة (مصر افتراضياً)
export const enableCountry = action({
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

    return {
      ok: res.ok,
      status: res.status,
      country: code,
      result: json,
    };
  },
});
