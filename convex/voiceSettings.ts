"use node";

import { action } from "./_generated/server";
import { v } from "convex/values";

// فحص إعدادات الاتصال الدولي في حساب Twilio
// أهم سبب لمشكلة "بيرن ويفصل" مع الأرقام المصرية هو إن الاتصال لمصر
// محتاج تفعيل (Geo Permissions) أو إن الحساب عليه قيود.
export const inspectVoiceSettings = action({
  args: { run: v.optional(v.number()) },
  handler: async () => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!accountSid || !authToken) {
      return { ok: false, error: "بيانات Twilio ناقصة" };
    }
    const auth =
      "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");

    // 1) إعدادات الحساب العامة (نوع الحساب + الحالة)
    const accRes = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}.json`,
      { headers: { Authorization: auth } },
    );
    const acc: any = await accRes.json();

    // 2) صلاحيات الاتصال الدولي — مصر
    const dialRes = await fetch(
      `https://voice.twilio.com/v1/DialingPermissions/Countries/EG`,
      { headers: { Authorization: auth } },
    );
    const dialText = await dialRes.text();
    let dial: any = null;
    try {
      dial = JSON.parse(dialText);
    } catch {
      dial = { raw: dialText };
    }

    // 3) إعدادات الأمان للاتصال الدولي
    const secRes = await fetch(
      `https://voice.twilio.com/v1/DialingPermissions/Settings`,
      { headers: { Authorization: auth } },
    );
    const secText = await secRes.text();
    let sec: any = null;
    try {
      sec = JSON.parse(secText);
    } catch {
      sec = { raw: secText };
    }

    // 4) إعدادات رقم Twilio نفسه (VoiceUrl / VoiceApplicationSid)
    const numRes = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/IncomingPhoneNumbers.json?PhoneNumber=${encodeURIComponent(process.env.TWILIO_PHONE_NUMBER ?? "")}`,
      { headers: { Authorization: auth } },
    );
    const numJson: any = await numRes.json();
    const num = numJson?.incoming_phone_numbers?.[0];

    return {
      ok: true,
      accountType: acc?.type ?? null,
      accountStatus: acc?.status ?? null,
      egyptDialing: {
        httpStatus: dialRes.status,
        data: dial,
      },
      securitySettings: {
        httpStatus: secRes.status,
        data: sec,
      },
      twilioNumber: num
        ? {
            phoneNumber: num.phone_number,
            voiceUrl: num.voice_url ?? null,
            voiceMethod: num.voice_method ?? null,
            voiceApplicationSid: num.voice_application_sid ?? null,
            voiceReceiveMode: num.voice_receive_mode ?? null,
            statusCallback: num.status_callback ?? null,
            emergencyStatus: num.emergency_status ?? null,
          }
        : null,
    };
  },
});
