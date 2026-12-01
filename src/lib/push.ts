// تسجيل الجهاز لاستقبال إشعارات حقيقية (تشتغل حتى لو الموقع مقفول)
import { ConvexReactClient } from "convex/react";
import { api } from "../../convex/_generated/api";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const output = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) output[i] = rawData.charCodeAt(i);
  return output;
}

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function notificationPermission(): NotificationPermission | "unsupported" {
  if (!pushSupported()) return "unsupported";
  return Notification.permission;
}

// هل الموقع مفتوح من الشاشة الرئيسية (مهم لآيفون)؟
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches
  );
}

// كشف آيفون بطريقة قوية — بعض إصدارات آيفون الجديدة بتظهر كـ Mac في
// تعريف المتصفح، فبنضيف كشف اللمس كعلامة إضافية
export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/i.test(ua)) return true;
  // آيفون/آيباد الجديد: بيقول MacIntel مع دعم لمس
  const isMacLike = /Macintosh|Mac OS X/i.test(ua);
  const touchPoints = (navigator.maxTouchPoints ?? 0) > 1;
  return isMacLike && touchPoints;
}

// هل الجهاز أندرويد؟ (عليه الإشعارات إجبارية قبل الطلب)
export function isAndroid(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android/i.test(navigator.userAgent);
}

// هل الإشعارات إجبارية على الجهاز ده؟
// على آيفون مفيش إعدادات إشعارات للموقع أصلاً، فبنلغيها تماماً من شروط الطلب
// عشان العميل ما يتزنقش وما يقدرش يطلب خالص
export function notificationsRequired(): boolean {
  if (isIOS()) return false;
  if (!pushSupported()) return false;
  return true;
}

// هل نعرض زرار الإشعارات أصلاً؟
// على آيفون بنخفيه خالص — العميل مش هيعرف يعمل حاجة بيه
export function notificationsAvailable(): boolean {
  if (isIOS()) return false;
  if (!pushSupported()) return false;
  return true;
}

// تسجيل عامل الخدمة مرة واحدة
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    return null;
  }
}

// طلب السماح — لازم يتنادى كأول حاجة جوه ضغطة الزرار مباشرة
// بنقرأ الحالة من المتصفح كل مرة (مش من ذاكرة) عشان لو العميل غيّرها من
// إعدادات المتصفح، الزرار يشتغل من غير ما يخرج ويدخل تاني
export async function askPermission(): Promise<NotificationPermission | "unsupported"> {
  if (!pushSupported()) return "unsupported";
  const current = Notification.permission;
  if (current === "granted") return "granted";
  if (current === "denied") return "denied";
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    // بعض المتصفحات القديمة بترجع Promise مرفوض — نقرأ الحالة الحقيقية
    return Notification.permission;
  }
}

// فتح إعدادات الموقع في المتصفح مباشرة على قسم الإشعارات
// (كروم/إيدج على أندرويد بيدعم ده — سفاري وفايرفوكس لأ)
export function openSiteSettings(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as {
    openAppSettings?: () => Promise<boolean>;
  };
  if (typeof w.openAppSettings === "function") {
    void w.openAppSettings().catch(() => {});
    return true;
  }
  return false;
}

// فتح إعدادات الموقع/المتصفح للسماح بالموقع والإشعارات.
// سفاري على آيفون مش بيدعم فتح الإعدادات من الصفحة، فبنعرض للعميل
// خطوات مصوّرة بسيطة بدل ما يتوه.
export function openLocationSettings(): { opened: boolean; isIOS: boolean } {
  if (typeof window === "undefined") return { opened: false, isIOS: false };
  const w = window as unknown as {
    openAppSettings?: () => Promise<boolean>;
  };
  if (typeof w.openAppSettings === "function") {
    void w.openAppSettings().catch(() => {});
    return { opened: true, isIOS: false };
  }
  return { opened: false, isIOS: isIOS() };
}

// هل الجهاز ده مسجّل فعلاً في المتصفح؟ (مش بس في السيرفر)
export async function hasBrowserSubscription(): Promise<boolean> {
  if (!pushSupported()) return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    if (!reg) return false;
    const sub = await reg.pushManager.getSubscription();
    return !!sub;
  } catch {
    return false;
  }
}

// تسجيل الجهاز في السيرفر بعد ما الإذن يتقبل
export async function subscribeDevice(
  client: ConvexReactClient,
  publicKey: string,
): Promise<{ ok: boolean; message: string }> {
  if (!pushSupported()) {
    return {
      ok: false,
      message: "متصفحك لا يدعم الإشعارات — استخدم كروم على أندرويد أو سفاري على آيفون",
    };
  }

  const reg = await registerServiceWorker();
  if (!reg) {
    return { ok: false, message: "تعذر تجهيز الإشعارات — حاول مرة أخرى" };
  }

  await navigator.serviceWorker.ready;

  let sub = await reg.pushManager.getSubscription();

  // لو فيه اشتراك قديم متسجّل بمفتاح مختلف، بنلغيه ونعمل واحد جديد
  if (sub) {
    const currentKey = sub.options?.applicationServerKey;
    if (currentKey) {
      const a = new Uint8Array(currentKey);
      const b = urlBase64ToUint8Array(publicKey);
      const same =
        a.length === b.length && a.every((byte, i) => byte === b[i]);
      if (!same) {
        try {
          await sub.unsubscribe();
        } catch {
          /* تجاهل */
        }
        sub = null;
      }
    }
  }

  if (!sub) {
    try {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
      });
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error
            ? `تعذر تسجيل الجهاز: ${err.message}`
            : "تعذر تسجيل الجهاز",
      };
    }
  }

  const json = sub.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!json.endpoint || !p256dh || !auth) {
    return { ok: false, message: "تعذر قراءة بيانات الجهاز" };
  }

  await client.mutation(api.pushData.subscribe, {
    endpoint: json.endpoint,
    p256dh,
    auth,
  });

  return { ok: true, message: "تم تفعيل الإشعارات على الجهاز ده" };
}

// الطريقة القديمة (متوافقة) — تطلب الإذن وتسجّل في خطوة واحدة
export async function enablePush(
  client: ConvexReactClient,
  publicKey: string,
): Promise<{ ok: boolean; message: string }> {
  const permission = await askPermission();
  if (permission === "unsupported") {
    return {
      ok: false,
      message: "متصفحك لا يدعم الإشعارات — استخدم كروم على أندرويد أو سفاري على آيفون",
    };
  }
  if (permission !== "granted") {
    return { ok: false, message: "لازم تضغط «السماح» عشان الإشعارات توصلك" };
  }
  return subscribeDevice(client, publicKey);
}

// إلغاء تسجيل الجهاز
export async function disablePush(client: ConvexReactClient): Promise<void> {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await client.mutation(api.pushData.unsubscribe, { endpoint: sub.endpoint });
    await sub.unsubscribe();
  }
}
