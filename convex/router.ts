import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";

const http = httpRouter();

// فك تشفير base64 بشكل آمن (بدون Buffer — مش متاح في بيئة الـ http actions)
function decodeBase64(input: string): string {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = input.replace(/[^A-Za-z0-9+/]/g, "");
  let bits = "";
  for (const ch of clean) {
    const idx = chars.indexOf(ch);
    if (idx === -1) continue;
    bits += idx.toString(2).padStart(6, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

// ====== تعليمات ربط المكالمة (TwiML) ======
// Twilio بيطلب الرابط ده لحظة رد المتصل، وبنرجّع له أمر <Dial> لرقم الطرف الآخر.
// الرقم بيتبعت مشفّر (base64) في الرابط عشان ميبانش صريح في السجلات.
//
// ملاحظة مهمة: لازم الرد يكون XML نضيف بدون أي مسافات أو أسطر جديدة قبل
// تعريف الـ XML، وإلا Twilio بيرفضه ويعتبر المكالمة انتهت فوراً.
//
// ملاحظة تانية: بنمرّر callerId كـ "from" — ولازم يكون رقم Twilio نفسه
// (مش رقم المندوب) عشان شبكات المحمول في مصر بترفض المكالمة لو الرقم
// اللي بيظهر مش مملوك للحساب، وده كان سبب إن مكالمات بعض المناديب بتفصل.
http.route({
  path: "/twiml/bridge",
  method: "GET",
  handler: httpAction(async (_ctx, req) => {
    const url = new URL(req.url);
    const to = url.searchParams.get("to") ?? "";
    const callerId = url.searchParams.get("from") ?? "";

    let callee = "";
    try {
      callee = decodeBase64(to).trim();
    } catch {
      callee = "";
    }

    // لازم الرقم يبدأ بـ + وأرقام فقط
    const valid = /^\+\d{8,15}$/.test(callee);
    const callerAttr = /^\+\d{8,15}$/.test(callerId)
      ? ` callerId="${callerId}"`
      : "";

    const xml = valid
      ? `<?xml version="1.0" encoding="UTF-8"?><Response><Dial${callerAttr} timeout="45" answerOnBridge="true"><Number>${callee}</Number></Dial></Response>`
      : `<?xml version="1.0" encoding="UTF-8"?><Response><Say language="ar-EG">تعذر تحويل المكالمة، حاول مرة أخرى</Say></Response>`;

    return new Response(xml, {
      status: 200,
      headers: {
        "Content-Type": "text/xml; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }),
});

// ====== تعليمات المكالمة الواردة (لما حد يتصل برقم Twilio) ======
// بنرد بترحيب بسيط — المكالمات في التطبيق دايماً صادرة من رقم Twilio
http.route({
  path: "/twiml/incoming",
  method: "GET",
  handler: httpAction(async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?><Response><Say language="ar-EG">مرحبا بك في بيرجو. جاري تحويلك.</Say></Response>`;
    return new Response(xml, {
      status: 200,
      headers: {
        "Content-Type": "text/xml; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }),
});

export default http;
