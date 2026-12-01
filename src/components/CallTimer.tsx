import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Timer, PhoneOff } from "lucide-react";

// عدّاد مدة المكالمة — بيظهر للطرفين طول ما فيه مكالمة جارية على الطلب
// المكالمة بتتقطع تلقائياً عند الحد (Twilio بيقطعها)، والعدّاد بيوضّح الباقي
export function CallTimer({ orderId }: { orderId: any }) {
  const call = useQuery(api.callDuration.current, { orderId });
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (!call) return null;

  const remaining = Math.max(0, Math.round((call.endsAt - now) / 1000));
  const total = Math.max(1, call.maxSeconds);
  const pct = Math.min(100, Math.round((remaining / total) * 100));
  const mm = Math.floor(remaining / 60);
  const ss = remaining % 60;
  const label = `${mm}:${String(ss).padStart(2, "0")}`;
  const finished = remaining === 0;

  return (
    <div
      className={`rounded-xl border px-4 py-3 flex items-center gap-3 ${
        finished
          ? "border-red-200 bg-red-50"
          : remaining <= 30
            ? "border-amber-200 bg-amber-50"
            : "border-emerald-200 bg-emerald-50"
      }`}
    >
      <div
        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
          finished
            ? "bg-red-600"
            : remaining <= 30
              ? "bg-amber-500"
              : "bg-emerald-600"
        }`}
      >
        {finished ? (
          <PhoneOff className="w-4 h-4 text-white" />
        ) : (
          <Timer className="w-4 h-4 text-white" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-slate-900">
            {finished ? "المكالمة اتقطعت — خلصت المدة المسموحة" : "مدة المكالمة"}
          </p>
          <span
            className={`font-bold tabular-nums ${
              finished
                ? "text-red-700"
                : remaining <= 30
                  ? "text-amber-700"
                  : "text-emerald-700"
            }`}
            dir="ltr"
          >
            {label}
          </span>
        </div>
        <div className="mt-1.5 h-1.5 rounded-full bg-white/70 overflow-hidden">
          <div
            className={`h-full transition-all duration-1000 ${
              finished
                ? "bg-red-500"
                : remaining <= 30
                  ? "bg-amber-500"
                  : "bg-emerald-500"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="text-xs text-slate-600 mt-1">
          {finished
            ? "لو محتاج تكمل، اتصل تاني — وكلّم العميل بسرعة عشان رصيدك."
            : `أقصى مدة للمكالمة ${Math.round(total / 60)} دقيقة — حفاظاً على رصيد المكالمات`}
        </p>
      </div>
    </div>
  );
}
