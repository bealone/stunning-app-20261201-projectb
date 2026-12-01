"use node";

import { action } from "./_generated/server";
import { v } from "convex/values";

// سبب فشل مكالمة معيّنة — بنقرأ تفاصيل المكالمة من Twilio
export const whyFailed = action({
  args: { callSid: v.string() },
  handler: async (_ctx, args) => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!accountSid || !authToken) {
      return { ok: false, error: "بيانات Twilio ناقصة" };
    }
    const auth =
      "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");

    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Calls/${args.callSid}.json`,
      { headers: { Authorization: auth } },
    );
    const c: any = await res.json();

    return {
      ok: res.ok,
      sid: c?.sid ?? null,
      to: c?.to ?? null,
      from: c?.from ?? null,
      status: c?.status ?? null,
      direction: c?.direction ?? null,
      duration: c?.duration ?? null,
      answeredBy: c?.answered_by ?? null,
      // سبب الفشل الحقيقي
      errorCode: c?.error_code ?? null,
      errorMessage: c?.error_message ?? null,
      // تفاصيل إضافية
      sipResponseCode: c?.sip_response_code ?? null,
      forwardedFrom: c?.forwarded_from ?? null,
      parentCallSid: c?.parent_call_sid ?? null,
      startTime: c?.start_time ?? null,
      endTime: c?.end_time ?? null,
    };
  },
});

// فحص رقم معيّن: هل هو محظور أو غير مسموح من الحساب؟
export const checkNumber = action({
  args: { phone: v.string() },
  handler: async (_ctx, args) => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!accountSid || !authToken) {
      return { ok: false, error: "بيانات Twilio ناقصة" };
    }
    const auth =
      "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");

    // 1) هل الرقم في قائمة الحظر؟
    const blockRes = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/OutgoingCallerIds.json?PhoneNumber=${encodeURIComponent(args.phone)}`,
      { headers: { Authorization: auth } },
    );
    const blockJson: any = await blockRes.json();

    // 2) هل الرقم موثّق؟
    const verifiedRes = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/OutgoingCallerIds.json`,
      { headers: { Authorization: auth } },
    );
    const verifiedJson: any = await verifiedRes.json();

    return {
      ok: true,
      phone: args.phone,
      outgoingCallerIds: (verifiedJson?.outgoing_caller_ids ?? []).map(
        (o: any) => o.phone_number,
      ),
      matched: (blockJson?.outgoing_caller_ids ?? []).map(
        (o: any) => o.phone_number,
      ),
    };
  },
});
