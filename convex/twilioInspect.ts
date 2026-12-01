"use node";

import { action } from "./_generated/server";
import { v } from "convex/values";

// فحص شامل لحساب Twilio: الرصيد، حالة الحساب، وأرقامه
// عشان نعرف لو المشكلة في الحساب نفسه (رصيد/توثيق) مش في الأرقام
export const inspectAccount = action({
  args: {},
  handler: async () => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!accountSid || !authToken) {
      return { ok: false, error: "بيانات Twilio ناقصة" };
    }
    const auth =
      "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");

    // 1) بيانات الحساب (النوع: تجريبي أم مدفوع، والحالة)
    const accRes = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}.json`,
      { headers: { Authorization: auth } },
    );
    const acc: any = await accRes.json();

    // 2) الرصيد
    const balRes = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Balance.json`,
      { headers: { Authorization: auth } },
    );
    const bal: any = await balRes.json();

    // 3) الأرقام المشتراة
    const numsRes = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/IncomingPhoneNumbers.json`,
      { headers: { Authorization: auth } },
    );
    const nums: any = await numsRes.json();

    // 4) الأرقام الموثّقة (المهم جداً في الحساب التجريبي)
    const outRes = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/OutgoingCallerIds.json`,
      { headers: { Authorization: auth } },
    );
    const out: any = await outRes.json();

    return {
      ok: true,
      account: {
        friendlyName: acc?.friendly_name ?? null,
        type: acc?.type ?? null,
        status: acc?.status ?? null,
        dateCreated: acc?.date_created ?? null,
      },
      balance: bal?.balance ?? null,
      currency: bal?.currency ?? null,
      numbers: (nums?.incoming_phone_numbers ?? []).map((n: any) => ({
        phoneNumber: n.phone_number,
        voice: n.capabilities?.voice ?? false,
        status: n.status,
      })),
      verifiedCallerIds: (out?.outgoing_caller_ids ?? []).map((o: any) => ({
        phoneNumber: o.phone_number,
        friendlyName: o.friendly_name,
      })),
    };
  },
});
