"use node";

import { action } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { api, internal } from "./_generated/api";
import { normalizePhone } from "./phone";

// اتصال هاتفي عبر Twilio — يربط العميل والمندوب بدون كشف أرقامهما لبعضهما.
//
// الطريقة:
// 1) Twilio يتصل برقم المتصل (المندوب مثلاً) من رقم Twilio الوسيط.
// 2) عند رد المتصل، Twilio يطلب تعليمات الربط من رابط (Url) ونرجّع له <Dial>.
// 3) فيتم ربط المكالمتين.
//
// سبب مشكلة "المكالمة بترن وتفصل" عند بعض المناديب:
// كنا بنمرّر رقم المندوب نفسه كـ callerId في أمر <Dial>، وشبكات المحمول في مصر
// بترفض المكالمة لو الرقم الظاهر مش مملوك لحساب Twilio — فالمكالمة كانت بتفصل
// فوراً. الحل: الـ callerId يكون رقم Twilio الوسيط دايماً.

// رابط تعليمات الربط — بيتبني من رابط النشر (CONVEX_SITE_URL)
// بنمرّر الحد الأقصى للمكالمة بالثواني عشان Twilio يقطعها لوحده عند الحد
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

// إنشاء مكالمة من رقم Twilio إلى رقم، مع تعليمات ربط عند الرد
async function createBridgedCall(
  accountSid: string,
  authToken: string,
  twilioNumber: string,
  callerPhone: string,
  calleePhone: string,
  limitSeconds: number,
): Promise<string> {
  const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Calls.json`;
  const auth =
    "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");

  const createBody = new URLSearchParams({
    To: callerPhone,
    From: twilioNumber,
    Timeout: "30",
    Url: bridgeUrl(calleePhone, twilioNumber, limitSeconds),
    Method: "GET",
  });

  const createRes = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: auth,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: createBody.toString(),
  });

  if (!createRes.ok) {
    const text = await createRes.text();
    let code: number | string = "غير معروف";
    let message = "";
    try {
      const parsed = JSON.parse(text);
      code = parsed.code ?? "غير معروف";
      message = parsed.message ?? "";
    } catch {
      message = text;
    }

    // 21216 = الحساب مش مسموح له يتصل بالرقم ده (حظر من شركة المحمول)
    // 21210 / 21212 = الرقم مش موثّق أو غير صالح
    if (code === 21216) {
      throw new Error(
        "رقمك فيه مشكلة في الاتصال الدولي من شركة الاتصالات — لازم تغيّر رقمك. ابعت الرقم الجديد للإدارة عشان تحدّثه لك وتقدر تتصل.",
      );
    }
    if (code === 21210 || code === 21212) {
      throw new Error(
        "رقم الهاتف غير صالح أو غير موثّق — اطلب من الإدارة تصحيح الرقم.",
      );
    }
    throw new Error(`تعذر بدء المكالمة — الكود: ${code} | ${message}`);
  }

  const created = await createRes.json();
  return created.sid as string;
}

// بدء مكالمة هاتفية بين طرفي الطلب
export const startCall = action({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args): Promise<{ success: boolean; callSid?: string }> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("يجب تسجيل الدخول أولاً");

    const order = await ctx.runQuery(api.orders.getForCall, {
      id: args.orderId,
    });

    if (!order) throw new Error("الطلب غير موجود");

    // تحديد هوية المتصل والطرف الآخر
    const isCustomer = order.customerId === userId;
    const isCourier = order.courierId === userId;

    if (!isCustomer && !isCourier) {
      throw new Error("ليس لديك صلاحية لهذه المكالمة");
    }

    // المكالمة متاحة من أول ما الطلب يتعمل — لحد ما يتسلم أو يتلغي
    if (order.status === "تم التسليم" || order.status === "ملغي") {
      throw new Error("الطلب انتهى — الاتصال غير متاح");
    }

    // توفير رصيد المكالمات: الاتصال مسموح بس بعد ما المندوب يعلّم
    // إنه وصل عند العميل. قبل كده مفيش أي مكالمة من الطرفين.
    if (order.status !== "وصل المندوب") {
      throw new Error(
        isCustomer
          ? "لازم المندوب يوصلك الأول عشان تقدر تتصل بيه — استنى لحد ما يعلّم إنه وصل"
          : "لازم توصل عند لوكيشن العميل الأول عشان تقدر تتصل بيه — دوس «وصلت عند العميل» وبعدها اتصل",
      );
    }

    // رقم المتصل ورقم الطرف الآخر
    const callerPhone = isCustomer ? order.customerPhone : order.courierPhone;
    const calleePhone = isCustomer ? order.courierPhone : order.customerPhone;

    if (!callerPhone || !calleePhone) {
      throw new Error(
        isCustomer
          ? "رقم المندوب غير مسجّل — تواصل مع الدعم"
          : "رقم العميل غير مسجّل — اطلب من الإدارة إضافة رقمه",
      );
    }

    const normalizedCaller = normalizePhone(callerPhone);
    const normalizedCallee = normalizePhone(calleePhone);

    if (!normalizedCaller || !normalizedCallee) {
      throw new Error(
        isCustomer
          ? "رقم هاتفك غير صحيح — تأكد من كتابة الرقم بشكل صحيح (مثال: 01012345678)"
          : "رقم العميل غير صحيح — اطلب من الإدارة تصحيحه",
      );
    }

    // حماية: لو رقم المتصل = رقم الطرف الآخر، المكالمة سترن على نفس الشخص
    if (normalizedCaller === normalizedCallee) {
      throw new Error(
        isCustomer
          ? "رقم هاتفك مطابق لرقم المندوب — تأكد من تحديث رقمك في حسابك"
          : "رقمك مطابق لرقم العميل — تأكد من تحديث رقمك في حسابك",
      );
    }

    // ===== حماية رصيد المكالمات =====
    // بنفحص قبل ما نطلب Twilio خالص — عشان مفيش أي مكالمة تتكلّف رصيد
    // إلا لو فعلاً مسموحة (مفيش تكرار + المندوب لسه تحت حده اليومي).
    // الحجز بيحصل هنا قبل Twilio: بيفحص الحد ويسجّل المكالمة في نفس اللحظة
    // عشان مفيش مكالمتين يعدّوا مع بعض (ده اللي كان بيسمح بـ 8 مكالمات والحد 2)
    const guard = await ctx.runMutation(api.callGuard.reserve, {
      orderId: args.orderId,
    });
    if (!guard.allowed) {
      if (guard.reason === "callsOff") {
        throw new Error(
          guard.message ||
            "المكالمات داخل الموقع متوقفة مؤقتاً من الإدارة — استخدم الشات للتواصل.",
        );
      }
      if (guard.reason === "customerLimit") {
        throw new Error(
          `خلي بالك: كل عميل أخرك تتصل بيه ${guard.limit} مرات في اليوم بس — حافظ على رصيدك. اتصلت بالعميل ده ${guard.used} مرات النهاردة، جرّب تكلّمه على الشات أو تستنى لبكرة.`,
        );
      }
      if (guard.reason === "blocked") {
        throw new Error(
          "مكالماتك موقوفة من الإدارة — كلّم الإدارة لتفعيلها تاني",
        );
      }
      throw new Error("غير مسموح ببدء المكالمة");
    }

    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const twilioNumber = process.env.TWILIO_PHONE_NUMBER;

    if (!accountSid || !authToken || !twilioNumber) {
      throw new Error(
        "خدمة الاتصال غير مفعّلة بعد — تواصل مع الإدارة لتفعيل خدمة المكالمات",
      );
    }

    // الحد الأقصى لمدة المكالمة (بيحدده الأدمن من صفحة حماية الاتصال)
    const limitSeconds = await ctx.runQuery(
      internal.callDuration.maxSeconds,
      {},
    );

    const callSid = await createBridgedCall(
      accountSid,
      authToken,
      twilioNumber,
      normalizedCaller,
      normalizedCallee,
      limitSeconds,
    ).catch(async (err) => {
      // Twilio رفض المكالمة — بنرجّع الحجز عشان الرقم ميتاكلش من غير مكالمة
      await ctx.runMutation(internal.callGuard.release, {
        orderId: args.orderId,
        callerId: userId,
      });
      throw err;
    });

    // تسجيل بداية المكالمة عشان العدّاد التنازلي يظهر للطرفين
    await ctx.runMutation(internal.callDuration.start, {
      callSid,
      orderId: args.orderId,
      callerId: userId,
      maxSeconds: limitSeconds,
    });

    // تسجيل المكالمة في سجل الحماية — عشان نمنع التكرار على نفس العميل
    if (order.courierId) {
      await ctx.runMutation(internal.callGuard.logCall, {
        orderId: args.orderId,
        courierId: order.courierId,
        customerPhone: order.customerPhone,
      });
    }

    return { success: true, callSid };
  },
});

// مكالمة عامة بين رقمين عبر Twilio — يستخدمها الدعم للاتصال بالعميل أو المندوب
// بدون كشف الأرقام الحقيقية (المكالمة تمر عبر رقم Twilio الوسيط)
export const makeCall = action({
  args: {
    callerPhone: v.string(),
    calleePhone: v.string(),
  },
  handler: async (ctx, args): Promise<{ success: boolean; callSid?: string }> => {
    const normalizedCaller = normalizePhone(args.callerPhone);
    const normalizedCallee = normalizePhone(args.calleePhone);

    if (!normalizedCaller || !normalizedCallee) {
      throw new Error("رقم الهاتف غير متاح لأحد الطرفين");
    }

    if (normalizedCaller === normalizedCallee) {
      throw new Error("رقم هاتفك مطابق لرقم الطرف الآخر");
    }

    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const twilioNumber = process.env.TWILIO_PHONE_NUMBER;

    if (!accountSid || !authToken || !twilioNumber) {
      throw new Error(
        "خدمة الاتصال غير مفعّلة بعد — أضف بيانات Twilio في إعدادات التطبيق (Account SID و Auth Token ورقم الهاتف)",
      );
    }

    const callSid = await createBridgedCall(
      accountSid,
      authToken,
      twilioNumber,
      normalizedCaller,
      normalizedCallee,
      30 * 60,
    );

    return { success: true, callSid };
  },
});
