"use node";

import { action } from "./_generated/server";
import { v } from "convex/values";

// فحص قوائم الحظر على مستوى الحساب — Twilio بيرفض المكالمة بخطأ 21216
// لو الرقم موجود في قائمة حظر (Blocklist) أو لو الحساب مقيّد.
export const inspectBlocks = action({
  args: {},
  handler: async () => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!accountSid || !authToken) {
      return { ok: false, error: "بيانات Twilio ناقصة" };
    }
    const auth =
      "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");

    // 1) قائمة حظر الأرقام (Voice)
    const blockRes = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/OutgoingCallerIds.json`,
      { headers: { Authorization: auth } },
    );
    const blockJson: any = await blockRes.json();

    // 2) قائمة الأرقام المحظورة في الرسائل (SMS)
    const smsBlockRes = await fetch(
      `https://messaging.twilio.com/v1/Services`,
      { headers: { Authorization: auth } },
    );
    const smsBlockJson: any = await smsBlockRes.json();

    // 3) إعدادات الحساب الكاملة
    const accRes = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}.json`,
      { headers: { Authorization: auth } },
    );
    const acc: any = await accRes.json();

    return {
      ok: true,
      account: {
        type: acc?.type,
        status: acc?.status,
        // هل الحساب عليه قيود؟
        dateSuspended: acc?.date_suspended ?? null,
      },
      outgoingCallerIds: (blockJson?.outgoing_caller_ids ?? []).map(
        (o: any) => o.phone_number,
      ),
      messagingServices: (smsBlockJson?.services ?? []).length,
    };
  },
});

// فحص رقم معيّن في قائمة الحظر
export const checkBlocked = action({
  args: { phone: v.string() },
  handler: async (_ctx, args) => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!accountSid || !authToken) {
      return { ok: false, error: "بيانات Twilio ناقصة" };
    }
    const auth =
      "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");

    // قائمة الحظر العامة (Voice)
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/OutgoingCallerIds.json?PhoneNumber=${encodeURIComponent(args.phone)}`,
      { headers: { Authorization: auth } },
    );
    const json: any = await res.json();

    return {
      ok: res.ok,
      phone: args.phone,
      found: (json?.outgoing_caller_ids ?? []).length > 0,
      details: json?.outgoing_caller_ids ?? [],
    };
  },
});
