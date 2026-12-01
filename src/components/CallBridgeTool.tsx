import { useState } from "react";
import { useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import {
  PhoneCall,
  PhoneForwarded,
  Loader2,
  ArrowLeftRight,
  Info,
} from "lucide-react";

// أداة تحويل مكالمة بين رقمين — للأدمن
// بيكتب رقم المتصل ورقم اللي عايز يوصله، والتطبيق يربطهم ببعض
export default function CallBridgeTool() {
  const connect = useAction(api.callBridge.connect);
  const [caller, setCaller] = useState("");
  const [callee, setCallee] = useState("");
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ caller: string; callee: string } | null>(
    null,
  );

  const swap = () => {
    setCaller(callee);
    setCallee(caller);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caller.trim() || !callee.trim()) {
      toast.error("اكتب الرقمين الأول");
      return;
    }
    setBusy(true);
    try {
      const res = await connect({
        callerPhone: caller.trim(),
        calleePhone: callee.trim(),
      });
      setLast({ caller: res.caller, callee: res.callee });
      toast.success("المكالمة بدأت — أول ما يرد هيتوصل بالطرف التاني");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذّر بدء المكالمة");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-emerald-200 bg-gradient-to-b from-emerald-50 to-white p-6 shadow-sm">
      <div className="flex items-start gap-4">
        <div className="rounded-lg bg-emerald-100 p-3">
          <PhoneForwarded className="h-6 w-6 text-emerald-700" />
        </div>
        <div>
          <h2 className="text-xl font-semibold text-gray-900">
            تحويل مكالمة بين رقمين
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-gray-600">
            اكتب رقم المتصل ورقم اللي عايز تكلّمه. التطبيق هيتصل بالرقم الأول،
            وأول ما يرد هيتوصل بالرقم التاني — من غير ما أي طرف يشوف رقم التاني.
            تقدر توصل مندوب بعميل أو العكس.
          </p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-gray-500">
              رقم المتصل (اللي هيرن عليه الأول)
            </label>
            <input
              value={caller}
              onChange={(e) => setCaller(e.target.value)}
              inputMode="tel"
              dir="ltr"
              placeholder="01012345678"
              className="w-full rounded-lg border-2 border-gray-200 px-4 py-3 text-start focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </div>
          <div>
            <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-gray-500">
              رقم الطرف التاني (اللي هيتحوّل له)
            </label>
            <input
              value={callee}
              onChange={(e) => setCallee(e.target.value)}
              inputMode="tel"
              dir="ltr"
              placeholder="01123456789"
              className="w-full rounded-lg border-2 border-gray-200 px-4 py-3 text-start focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-3 font-semibold text-white shadow-lg transition-all hover:scale-105 disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <PhoneCall className="h-5 w-5" />
            )}
            {busy ? "جاري التحويل..." : "حوّل المكالمة"}
          </button>
          <button
            type="button"
            onClick={swap}
            className="inline-flex items-center gap-2 rounded-lg border-2 border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition-all hover:border-emerald-300 hover:text-emerald-700"
          >
            <ArrowLeftRight className="h-4 w-4" />
            اقلب الرقمين
          </button>
        </div>
      </form>

      {last && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-white px-4 py-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <p className="text-sm text-gray-700">
            آخر تحويل:{" "}
            <span dir="ltr" className="font-semibold">
              {last.caller}
            </span>{" "}
            ←{" "}
            <span dir="ltr" className="font-semibold">
              {last.callee}
            </span>
          </p>
        </div>
      )}
    </div>
  );
}
