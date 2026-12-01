import { useCallback, useEffect, useState } from "react";
import { useConvex, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import {
  Bell,
  BellRing,
  Loader2,
  CheckCircle2,
  Volume2,
  Share,
  RefreshCw,
  Lock,
  Settings,
} from "lucide-react";
import {
  askPermission,
  hasBrowserSubscription,
  isIOS,
  isStandalone,
  notificationPermission,
  openSiteSettings,
  pushSupported,
  registerServiceWorker,
  subscribeDevice,
} from "../lib/push";

// زرار تفعيل الإشعارات — يطلب الإذن من المتصفح بنفسه ويخلي الجرس يرن حتى لو الموقع مقفول
export function EnableNotifications() {
  const client = useConvex();
  const subs = useQuery(api.pushData.mySubscriptions);
  const [busy, setBusy] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    "default",
  );
  const [browserSub, setBrowserSub] = useState(false);
  const [needsHomeScreen, setNeedsHomeScreen] = useState(false);

  // بنقرأ حالة الإذن من المتصفح كل مرة — عشان لو العميل غيّرها من إعدادات
  // المتصفح، الزرار يتحدّث لوحده من غير ما يخرج ويدخل تاني
  const refreshState = useCallback(async () => {
    setPermission(notificationPermission());
    setBrowserSub(await hasBrowserSubscription());
  }, []);

  useEffect(() => {
    void refreshState();
    void registerServiceWorker();
    if (isIOS() && !isStandalone()) setNeedsHomeScreen(true);

    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshState();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [refreshState]);

  // لو السيرفر عنده اشتراك للجهاز، نتأكد إن المتصفح نفسه لسه مسجّل
  useEffect(() => {
    if ((subs?.length ?? 0) > 0) void refreshState();
  }, [subs, refreshState]);

  // الزرار بيفضل شغال دايماً — بنعتبره مفعّل بس لما الإذن مقبول والجهاز مسجّل
  const enabled = permission === "granted" && browserSub;
  // لو المتصفح سمح بالإشعارات خلاص، العميل يقدر يطلب حتى لو التسجيل لسه بيتم
  const permissionGranted = permission === "granted";

  const onEnable = async () => {
    // 1) طلب الإذن أول حاجة — جوه الضغطة مباشرة عشان المتصفح يقبل
    // بنقرأ الحالة من المتصفح كل مرة، فلو العميل سمح من إعدادات المتصفح
    // الزرار هيلقط ده فوراً من غير ما يخرج من الموقع
    const perm = await askPermission();

    if (perm === "unsupported") {
      toast.error(
        "متصفحك لا يدعم الإشعارات — استخدم كروم على أندرويد أو سفاري على آيفون",
        { duration: 7000 },
      );
      return;
    }

    if (perm === "denied") {
      setPermission("denied");
      // بنحاول نفتح إعدادات الموقع في المتصفح على طول — العميل مش هيعرف يعملها لوحده
      const opened = openSiteSettings();
      toast.error(
        opened
          ? "فتحنا لك إعدادات الموقع — اختار «الإشعارات» ثم «السماح»، وارجع واضغط الزرار تاني"
          : "الإشعارات مقفولة من المتصفح — اضغط على أيقونة القفل جنب رابط الموقع واسمح بالإشعارات، وبعدين اضغط الزرار تاني",
        { duration: 12000 },
      );
      return;
    }

    if (perm !== "granted") {
      toast.error("لازم تضغط «السماح» عشان الإشعارات توصلك", { duration: 7000 });
      return;
    }

    setPermission("granted");
    setBusy(true);
    try {
      const key = await client.action(api.push.publicKey, {});
      if (!key) {
        toast.error(
          "الإشعارات مش متفعّلة على السيرفر — لازم تضيف مفاتيح الإشعارات في إعدادات المشروع",
          { duration: 8000 },
        );
        return;
      }
      const res = await subscribeDevice(client, key);
      if (res.ok) {
        toast.success(res.message, { duration: 6000 });
      } else {
        toast.error(res.message, { duration: 8000 });
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "تعذر تفعيل الإشعارات — حاول مرة أخرى",
      );
    } finally {
      setBusy(false);
      await refreshState();
    }
  };

  if (!pushSupported()) {
    // على الآيفون الإشعارات مش مدعومة إلا لو الموقع مضاف للشاشة الرئيسية —
    // بنشرح الخطوات بدل ما نقول "مش مدعوم" ونسيب العميل تايه
    if (isIOS()) {
      return (
        <div className="rounded-xl bg-indigo-50 border-2 border-indigo-200 p-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Share className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <div className="font-bold text-indigo-900 text-sm">
                الإشعارات على الآيفون
              </div>
              <p className="text-indigo-700 text-xs mt-1 leading-relaxed">
                عشان يوصلك جرس على الآيفون: اضغط زر المشاركة في سفاري تحت،
                واختار «إضافة إلى الشاشة الرئيسية»، وبعدين افتح بيرجو من
                الأيقونة الجديدة واضغط «تفعيل الإشعارات».
              </p>
              <p className="text-indigo-600 text-xs mt-2 font-semibold">
                مش لازم تفعّلها عشان تطلب — تقدر تطلب عادي من غيرها.
              </p>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="rounded-xl bg-slate-100 border border-slate-200 p-4 text-sm text-slate-600">
        متصفحك لا يدعم الإشعارات — استخدم كروم على أندرويد أو سفاري على آيفون.
      </div>
    );
  }

  if (enabled) {
    return (
      <div className="rounded-xl bg-emerald-50 border-2 border-emerald-200 p-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <div className="font-bold text-emerald-800 text-sm">
              الإشعارات مفعّلة على الجهاز ده
            </div>
            <p className="text-emerald-700 text-xs mt-0.5">
              هيوصلك جرس وإشعار على الشاشة حتى لو الموقع مقفول
            </p>
          </div>
        </div>
        <button
          onClick={onEnable}
          disabled={busy}
          className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-white bg-gradient-to-r from-emerald-600 to-green-600 shadow-lg shadow-emerald-600/30 hover:scale-[1.02] transition-all text-sm disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
          {busy ? "جارٍ التحديث..." : "تفعيل الإشعارات تاني"}
        </button>
        <p className="mt-2 text-[11px] text-emerald-700 flex items-center gap-1 justify-center">
          <Volume2 className="w-3 h-3" />
          تقدر تدوس الزرار ده كذا مرة عادي
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-indigo-50 border-2 border-indigo-200 p-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
          <BellRing className="w-5 h-5" />
        </div>
        <div className="flex-1">
          <div className="font-bold text-indigo-900 text-sm">
            فعّل الإشعارات والجرس
          </div>
          <p className="text-indigo-700 text-xs mt-1 leading-relaxed">
            عشان يوصلك جرس عالي وإشعار على الشاشة لما حد يكلّمك في الشات أو
            يتغيّر طلبك — حتى لو الموقع مقفول أو الشاشة مقفولة.
          </p>
        </div>
      </div>

      {permission === "denied" && (
        <div className="mt-3 rounded-lg bg-white/80 border border-amber-300 p-3">
          <div className="flex items-start gap-2">
            <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-amber-900 text-xs leading-relaxed">
              الإشعارات مقفولة من المتصفح. اضغط الزرار اللي تحت — هنفتحلك
              إعدادات الموقع على طول، اختار «الإشعارات» ثم «السماح»، وارجع
              للموقع واضغط الزرار تاني.
            </p>
          </div>
          <button
            onClick={() => {
              const opened = openSiteSettings();
              if (!opened) {
                toast.error(
                  "متصفحك مش بيفتح الإعدادات لوحده — اضغط على أيقونة القفل جنب رابط الموقع فوق واسمح بالإشعارات",
                  { duration: 10000 },
                );
              }
            }}
            className="mt-2 w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg font-semibold text-amber-900 bg-amber-100 border border-amber-300 hover:bg-amber-200 transition-colors text-xs"
          >
            <Settings className="w-3.5 h-3.5" />
            افتح إعدادات الموقع
          </button>
        </div>
      )}

      {needsHomeScreen && (
        <div className="mt-3 rounded-lg bg-white/70 border border-indigo-200 p-3 flex items-start gap-2">
          <Share className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
          <p className="text-indigo-800 text-xs leading-relaxed">
            على الآيفون: اضغط زر المشاركة في سفاري واختار «إضافة إلى الشاشة
            الرئيسية»، وبعدين افتح الموقع من الأيقونة واضغط الزرار ده.
          </p>
        </div>
      )}

      <button
        onClick={onEnable}
        disabled={busy}
        className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 shadow-lg shadow-indigo-600/30 hover:scale-[1.02] transition-all disabled:opacity-50"
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bell className="w-4 h-4" />}
        {busy
          ? "جارٍ التفعيل..."
          : permissionGranted
            ? "تسجيل الجهاز تاني"
            : permission === "denied"
              ? "جرّب التفعيل تاني"
              : "تفعيل الإشعارات"}
      </button>

      <p className="mt-2 text-[11px] text-indigo-600 flex items-center gap-1 justify-center">
        <Volume2 className="w-3 h-3" />
        تقدر تدوس الزرار ده كذا مرة من غير ما تخرج من الموقع
      </p>
    </div>
  );
}
