import { useState } from "react";
import { useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import {
  PhoneCall,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Search,
  RefreshCw,
} from "lucide-react";
import CallBridgeTool from "./CallBridgeTool";

type Row = {
  name: string;
  phone: string;
  ok: boolean;
  reason: string;
  code: number | null;
};

// تبويب اختبار الاتصال — فحص أرقام المناديب
// بيقول مين رقمه فيه مشكلة عند شركة الاتصالات ومش بيقدر يستقبل مكالمات
export default function CallCheckTab() {
  const checkNumbers = useAction(api.callCheck.checkCourierNumbers);

  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");

  const runCheck = async () => {
    setBusy(true);
    try {
      const res = await checkNumbers({ only: search.trim() || undefined });
      if (!res.ok) {
        toast.error(res.error ?? "تعذّر إجراء الفحص");
        return;
      }
      setRows(res.rows);
      const bad = res.rows.filter((r) => !r.ok).length;
      if (bad === 0) toast.success("كل الأرقام سليمة وبتقبل المكالمات");
      else toast.warning(`${bad} رقم فيه مشكلة`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر إجراء الفحص");
    } finally {
      setBusy(false);
    }
  };

  const bad = rows?.filter((r) => !r.ok) ?? [];
  const good = rows?.filter((r) => r.ok) ?? [];

  return (
    <div className="space-y-6">
      {/* تحويل مكالمة بين رقمين */}
      <CallBridgeTool />

      {/* شرح */}
      <div className="rounded-xl border border-blue-200 bg-gradient-to-b from-blue-50 to-white p-6 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="rounded-lg bg-blue-100 p-3">
            <PhoneCall className="w-6 h-6 text-blue-700" />
          </div>
          <div>
            <h2 className="text-xl font-semibold text-gray-900">
              اختبار الاتصال
            </h2>
            <p className="mt-1 text-sm text-gray-600 leading-relaxed">
              بيفحص أرقام المناديب ويقولك مين رقمه فيه مشكلة عند شركة الاتصالات
              ومش بيقدر يستقبل مكالمات. الفحص بيعمل مكالمة تجريبية قصيرة جداً
              (ثواني) وبيقفلها فوراً.
            </p>
          </div>
        </div>
      </div>

      {/* أدوات الفحص */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-end">
          <div className="flex-1">
            <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-gray-500">
              ابحث باسم المندوب أو رقمه (اختياري)
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute end-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="مثال: sako22 أو 010..."
                className="w-full rounded-lg border-2 border-gray-200 px-4 py-3 pe-11 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>
          <button
            onClick={runCheck}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3 font-semibold text-white shadow-lg transition-all hover:scale-105 disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <PhoneCall className="h-5 w-5" />
            )}
            {busy ? "جاري الفحص..." : "افحص أرقام المناديب"}
          </button>
        </div>
      </div>

      {/* النتائج */}
      {rows && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-gray-200 bg-gradient-to-b from-white to-gray-50 p-6 shadow-sm">
              <p className="text-xs font-medium uppercase text-gray-500">
                إجمالي المفحوص
              </p>
              <p className="mt-1 text-2xl font-bold text-gray-900">
                {rows.length}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-gradient-to-b from-emerald-50 to-white p-6 shadow-sm">
              <p className="text-xs font-medium uppercase text-emerald-700">
                أرقام سليمة
              </p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">
                {good.length}
              </p>
            </div>
            <div className="rounded-xl border border-red-200 bg-gradient-to-b from-red-50 to-white p-6 shadow-sm">
              <p className="text-xs font-medium uppercase text-red-700">
                أرقام فيها مشكلة
              </p>
              <p className="mt-1 text-2xl font-bold text-red-700">
                {bad.length}
              </p>
            </div>
          </div>

          {bad.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-red-200 shadow-sm">
              <div className="flex items-center gap-2 bg-gradient-to-b from-red-50 to-red-100 px-6 py-3">
                <AlertTriangle className="h-5 w-5 text-red-700" />
                <h3 className="text-sm font-semibold uppercase tracking-wide text-red-800">
                  مناديب أرقامهم بترفض المكالمات
                </h3>
              </div>
              <div className="divide-y divide-gray-100 bg-white">
                {bad.map((r, i) => (
                  <div
                    key={`${r.phone}-${i}`}
                    className="flex flex-col gap-2 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-semibold text-gray-900">{r.name}</p>
                      <p className="text-sm text-gray-500" dir="ltr">
                        {r.phone || "—"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-800">
                        {r.reason}
                      </span>
                      {r.code && (
                        <span className="rounded-full bg-gray-100 px-2 py-1 text-xs text-gray-600">
                          {r.code}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {good.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-gray-200 shadow-sm">
              <div className="flex items-center gap-2 bg-gradient-to-b from-gray-50 to-gray-100 px-6 py-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-600">
                  أرقام سليمة
                </h3>
              </div>
              <div className="divide-y divide-gray-100 bg-white">
                {good.map((r, i) => (
                  <div
                    key={`${r.phone}-${i}`}
                    className="flex items-center justify-between px-6 py-3 hover:bg-gray-50"
                  >
                    <p className="font-medium text-gray-900">{r.name}</p>
                    <p className="text-sm text-gray-500" dir="ltr">
                      {r.phone}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            onClick={runCheck}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-lg border-2 border-gray-200 bg-white px-5 py-2.5 font-semibold text-gray-700 transition-all hover:border-blue-400 hover:text-blue-700 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
            إعادة الفحص
          </button>
        </div>
      )}

      {!rows && !busy && (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white py-16 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-blue-50">
            <PhoneCall className="h-8 w-8 text-blue-600" />
          </div>
          <h3 className="text-lg font-semibold text-gray-900">
            لسه مفيش فحص
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            اضغط «افحص أرقام المناديب» عشان تعرف مين رقمه فيه مشكلة
          </p>
        </div>
      )}
    </div>
  );
}
