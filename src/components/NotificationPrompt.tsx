import { useCallback, useEffect, useState } from "react";
import { useConvex, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import { BellRing, Loader2, X, Volume2, Lock } from "lucide-react";
import {
  askPermission,
  hasBrowserSubscription,
  notificationPermission,
  pushSupported,
  registerServiceWorker,
  subscribeDevice,
} from "../lib/push";

const DISMISS_KEY = "birgo_push_prompt_dismissed";

// شريط سفلي صغير بيطلب إذن الإشعارات — مش بيغطي الشاشة ولا بيمنع أي زرار
export function NotificationPrompt() {
  const client = useConvex();
  const user = useQuery(api.auth.loggedInUser);
  const subs = useQuery(api.pushData.mySubscriptions);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (!pushSupported()) return;
    if (notificationPermission() !== "default") return;
    if (localStorage.getItem(DISMISS_KEY) === "1") return;
    if (!window.location.pathname.startsWith("/portal")) return;
    void registerServiceWorker();
    const t = setTimeout(() => setOpen(true), 1500);
    return () => clearTimeout(t);
  }, []);

  // لو الإشعارات اتفعّلت خلاص، نقفل الشريط
  useEffect(() => {
    if ((subs?.length ?? 0) > 0) setOpen(false);
  }, [subs]);

  const close = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setOpen(false);
  };

  const onAllow = useCallback(async () => {
    const perm = await askPermission();

    if (perm === "denied") {
      setDenied(true);
      toast.error(
        "الإشعارات مرفوضة — اضغط أيقونة القفل جنب رابط الموقع واسمح بالإشعارات، وبعدين جرّب تاني",
        { duration: 12000 },
      );
      return;
    }
    if (perm !== "granted") {
      toast.error("لازم تضغط «السماح» عشان الإشعارات توصلك", { duration: 7000 });
      return;
    }

    setDenied(false);
    setBusy(true);
    try {
      const key = await client.action(api.push.publicKey, {});
      if (!key) {
        toast.error("الإشعارات مش متفعّلة على السيرفر حالياً", { duration: 8000 });
        return;
      }
      const res = await subscribeDevice(client, key);
      if (res.ok) {
        toast.success(res.message, { duration: 6000 });
        close();
      } else {
        toast.error(res.message, { duration: 8000 });
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "تعذر تفعيل الإشعارات — حاول مرة أخرى",
      );
    } finally {
      setBusy(false);
      if (await hasBrowserSubscription()) close();
    }
  }, [client]);

  if (!open || !user) return null;

  return (
    <div className="fixed bottom-4 inset-x-4 z-[90] mx-auto max-w-md">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-gradient-to-l from-indigo-600 to-blue-600 px-4 py-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0">
            <BellRing className="w-5 h-5 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-extrabold text-white text-sm">
              خلّي الجرس يرن لك
            </div>
            <div className="text-blue-100 text-[11px]">
              إشعارات طلباتك ورسايل الشات
            </div>
          </div>
          <button
            onClick={close}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-full bg-white/20 text-white flex items-center justify-center hover:bg-white/30 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4">
          {denied && (
            <div className="mb-3 rounded-lg bg-amber-50 border border-amber-300 p-2.5 flex items-start gap-2">
              <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-amber-900 text-[11px] leading-relaxed">
                الإشعارات مقفولة من إعدادات المتصفح. اضغط أيقونة القفل جنب رابط
                الموقع، واختار «الإشعارات» ثم «السماح»، وبعدين اضغط الزرار تحت
                تاني.
              </p>
            </div>
          )}

          <button
            onClick={onAllow}
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-bold text-white bg-gradient-to-r from-indigo-600 to-blue-600 shadow-lg shadow-indigo-600/30 hover:scale-[1.02] transition-all disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <BellRing className="w-5 h-5" />
            )}
            {busy ? "جارٍ التفعيل..." : denied ? "جرّب التفعيل تاني" : "السماح بالإشعارات"}
          </button>

          <p className="mt-2 text-[11px] text-slate-500 flex items-center gap-1 justify-center">
            <Volume2 className="w-3 h-3" />
            تقدر تدوس الزرار ده كذا مرة عادي
          </p>
        </div>
      </div>
    </div>
  );
}
