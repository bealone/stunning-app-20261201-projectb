import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import {
  PhoneCall,
  PhoneOff,
  Loader2,
  Lock,
  Unlock,
  AlertTriangle,
  MessageSquare,
} from "lucide-react";

// مفتاح إيقاف/تشغيل المكالمات داخل الموقع — لحساب واحد بس (vsrohost)
export function CallSwitchPanel() {
  const isMaster = useQuery(api.callSwitch.isMaster);
  const status = useQuery(api.callSwitch.status);
  const setClosed = useMutation(api.callSwitch.setClosed);

  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  // مش صاحب الصلاحية → مفيش أي حاجة تظهر
  if (!isMaster) return null;

  const closed = status?.closed ?? false;
  const savedMessage = status?.message ?? "";

  const onToggle = async () => {
    const next = !closed;
    if (
      !confirm(
        next
          ? "إيقاف المكالمات داخل الموقع؟ المندوب والعميل مش هيقدروا يتصلوا ببعض، وهتظهرلهم الرسالة اللي كتبتها."
          : "تشغيل المكالمات تاني؟ المندوب والعميل هيقدروا يتصلوا ببعض عادي.",
      )
    )
      return;
    setSaving(true);
    try {
      await setClosed({
        closed: next,
        message: message.trim() || undefined,
      });
      toast.success(
        next ? "تم إيقاف المكالمات داخل الموقع" : "تم تشغيل المكالمات من جديد",
      );
      setMessage("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-slate-50 py-12 min-h-[60vh]">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-700 text-white flex items-center justify-center shadow-lg shadow-indigo-600/30">
            <PhoneCall className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              مفتاح المكالمات داخل الموقع
            </h2>
            <p className="text-sm text-slate-500">
              الصلاحية دي لحسابك بس — مفيش أدمن تاني يقدر يشوفها أو يستخدمها
            </p>
          </div>
        </div>

        {/* حالة المكالمات */}
        <div
          className={`rounded-2xl border-2 p-6 mb-6 ${
            closed
              ? "bg-rose-50 border-rose-300"
              : "bg-emerald-50 border-emerald-300"
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
            <div className="flex items-center gap-4">
              <div
                className={`w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-lg ${
                  closed
                    ? "bg-gradient-to-br from-rose-600 to-red-700 shadow-rose-600/30"
                    : "bg-gradient-to-br from-emerald-600 to-teal-600 shadow-emerald-600/30"
                }`}
              >
                {closed ? (
                  <PhoneOff className="w-7 h-7" />
                ) : (
                  <PhoneCall className="w-7 h-7" />
                )}
              </div>
              <div>
                <div className="text-lg font-extrabold text-slate-900">
                  {closed ? "المكالمات متوقفة" : "المكالمات شغالة"}
                </div>
                <div className="text-sm text-slate-600 mt-0.5">
                  {closed
                    ? "مفيش أي مكالمة بين المندوب والعميل — وبيظهرلهم رسالتك"
                    : "المندوب والعميل يقدروا يتصلوا ببعض عادي"}
                </div>
              </div>
            </div>

            <button
              onClick={onToggle}
              disabled={saving || status === undefined}
              className={`inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-bold text-white shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                closed
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600 shadow-emerald-600/30 hover:scale-105"
                  : "bg-gradient-to-r from-rose-600 to-red-700 shadow-rose-600/30 hover:scale-105"
              }`}
            >
              {saving ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : closed ? (
                <Unlock className="w-5 h-5" />
              ) : (
                <Lock className="w-5 h-5" />
              )}
              {saving
                ? "جارٍ التنفيذ..."
                : closed
                  ? "تشغيل المكالمات"
                  : "إيقاف المكالمات"}
            </button>
          </div>
        </div>

        {/* الرسالة اللي تظهر للمندوب والعميل */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <label className="block text-sm font-semibold text-slate-800 mb-2 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-indigo-600" />
            الرسالة اللي تظهر للمندوب والعميل وقت الإيقاف
          </label>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            placeholder={savedMessage}
            className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all resize-none"
          />
          <p className="mt-2 text-xs text-slate-500">
            اكتب الرسالة الأول وبعدين اضغط «إيقاف المكالمات» — بتتحفظ مع الزرار
            وتظهر للمندوب والعميل في شاشة الطلب.
          </p>

          {closed && (
            <div className="mt-4 rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-900">
              <p className="font-semibold mb-1">الرسالة الظاهرة دلوقتي:</p>
              <p className="leading-relaxed">{savedMessage}</p>
            </div>
          )}

          <div className="mt-5 rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p className="font-semibold mb-1">إيه اللي بيحصل وقت الإيقاف؟</p>
              <p>
                زرار الاتصال بيتقفل في شاشة الطلب عند المندوب والعميل، ولو حد
                حاول يتصل بيظهرله رسالتك. الشات وكل خدمات الموقع بتفضل شغالة
                عادي، وحسابك إنت بس اللي يقدر يرجّع المكالمات من نفس الزرار.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
