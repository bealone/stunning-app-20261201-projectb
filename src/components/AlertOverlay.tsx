import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Bell, MessageCircle, Package, X } from "lucide-react";
import { startLoudAlert } from "../lib/sound";

type AlertItem = {
  id: string;
  title: string;
  body: string;
  url: string;
  kind: "message" | "order";
};

// مفتاح التخزين المحلي للتنبيهات اللي ظهرت خلاص
const SEEN_KEY = "birgo_seen_alerts_v2";

// قراءة التنبيهات المشاهدة من ذاكرة الجهاز (بتفضل محفوظة للأبد)
function readLocalSeen(): Set<string> {
  const set = new Set<string>();
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) arr.forEach((k) => set.add(String(k)));
    }
  } catch {
    // لو التخزين مش متاح بنكمل بالذاكرة
  }
  return set;
}

function writeLocalSeen(set: Set<string>) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // تجاهل
  }
}

// تنبيه على الشاشة بصوت عالي — ميقفش غير لما المستخدم يدوس عليه
// كل دور بياخد تنبيهاته هو بس (الأدمن لوحده، المندوب لوحده، العميل لوحده)
// التنبيه بيتسجل «اتشاف» على الجهاز والسيرفر قبل ما يظهر أصلاً،
// فمهما خرج من الصفحة ودخل تاني مش بيرجع يرن تاني.
export function AlertOverlay() {
  const navigate = useNavigate();
  const user = useQuery(api.auth.loggedInUser);
  // مصدر واحد صغير جداً: آخر 5 تنبيهات خاصة بالدور الحالي
  // الزائر من غير تسجيل دخول مالوش تنبيهات — مفيش داعي نسأل السيرفر
  const alerts = useQuery(api.alerts.mine, user ? {} : "skip");
  const markSeen = useMutation(api.alerts.markSeen);
  const [alert, setAlert] = useState<AlertItem | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  // التنبيهات اللي ظهرت في الجلسة دي
  const shownRef = useRef<Set<string>>(new Set());
  // التنبيه المعروض حالياً — عشان ميرنش تاني وهو مفتوح
  const activeIdRef = useRef<string | null>(null);
  // ذاكرة الجهاز — بتتحمّل مرة واحدة وبتتكتب فوراً
  const localSeenRef = useRef<Set<string> | null>(null);
  if (localSeenRef.current === null) {
    localSeenRef.current = readLocalSeen();
  }

  const rememberLocally = (keys: string[]) => {
    const set = localSeenRef.current;
    if (!set) return;
    let changed = false;
    for (const k of keys) {
      if (!set.has(k)) {
        set.add(k);
        changed = true;
      }
    }
    if (changed) writeLocalSeen(set);
  };

  // بصمة التنبيهات الحالية — بنقارن النص مش الكائن، عشان أي تحديث في
  // قائمة الطلبات ميعملش إعادة تشغيل للتنبيه اللي ظهر خلاص
  const alertsSignature = (alerts ?? []).map((a) => a.id).join("|");

  useEffect(() => {
    if (!alerts || !user) return;

    const local = localSeenRef.current ?? new Set<string>();
    const fresh = alerts.filter(
      (a) =>
        !local.has(a.id) &&
        !shownRef.current.has(a.id) &&
        a.id !== activeIdRef.current,
    );
    if (fresh.length === 0) return;

    // الأحدث بس اللي بيرن — واحد في المرة
    const next = fresh[0];
    const keys = fresh.map((a) => a.id);
    fresh.forEach((a) => shownRef.current.add(a.id));
    activeIdRef.current = next.id;

    // بنسجّلهم على الجهاز والسيرفر قبل ما التنبيه يظهر أصلاً
    rememberLocally(keys);
    void markSeen({ keys }).catch(() => {});

    setAlert({
      id: next.id,
      title: next.title,
      body: next.body,
      url: next.url,
      kind: next.kind,
    });
    stopRef.current?.();
    stopRef.current = startLoudAlert();
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate([500, 200, 500, 200, 500]);
    }
    // بنعتمد على بصمة التنبيهات بس — مش على كائن الاستعلام اللي بيتغيّر
    // مع كل تحديث في الطلبات (ده اللي كان بيرجّع التنبيه تاني)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alertsSignature, user?._id, markSeen]);

  const dismiss = (open: boolean) => {
    stopRef.current?.();
    stopRef.current = null;
    const target = alert?.url;
    activeIdRef.current = null;
    setAlert(null);
    // بنسجّل التنبيه «اتشاف» تاني عند القفل — عشان لو السيرفر ما استقبلش
    // التسجيل الأول (شبكة ضعيفة) ميرجعش يرن بعد ما المستخدم قفله
    if (alert) {
      rememberLocally([alert.id]);
      void markSeen({ keys: [alert.id] }).catch(() => {});
    }
    if (open && target) navigate(target);
  };

  useEffect(() => {
    return () => {
      stopRef.current?.();
    };
  }, []);

  if (!alert) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div className="relative z-10 w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-l from-rose-600 to-red-600 px-6 py-5 text-center">
          <div className="mx-auto w-16 h-16 rounded-full bg-white/20 flex items-center justify-center animate-pulse">
            {alert.kind === "message" ? (
              <MessageCircle className="w-8 h-8 text-white" />
            ) : (
              <Package className="w-8 h-8 text-white" />
            )}
          </div>
          <h3 className="mt-3 text-xl font-extrabold text-white">{alert.title}</h3>
        </div>

        <div className="p-6 text-center">
          <p className="text-slate-700 leading-relaxed">{alert.body}</p>

          <button
            onClick={() => dismiss(true)}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-bold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg hover:scale-[1.02] transition-all"
          >
            <Bell className="w-5 h-5" />
            فتح التفاصيل
          </button>

          <button
            onClick={() => dismiss(false)}
            className="mt-2 w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
          >
            <X className="w-4 h-4" />
            إغلاق التنبيه
          </button>
        </div>
      </div>
    </div>
  );
}
