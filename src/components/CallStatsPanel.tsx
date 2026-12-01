import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import {
  PhoneCall,
  Trophy,
  Users,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Loader2,
  CalendarDays,
  Trash2,
} from "lucide-react";

// ترتيب المناديب حسب عدد المكالمات النهاردة — بيتصفّر لوحده كل يوم
export default function CallStatsPanel() {
  const data = useQuery(api.callStats.today);
  const reset = useMutation(api.callStats.resetToday);
  const wipe = useMutation(api.callStats.wipeAll);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const rows = data?.rows ?? [];
  const totalCalls = data?.totalCalls ?? 0;

  const onReset = async () => {
    setBusy(true);
    try {
      await reset({});
      toast.success("تم تصفير عدّاد النهاردة");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر التصفير");
    } finally {
      setBusy(false);
    }
  };

  const onWipe = async () => {
    setBusy(true);
    try {
      const res = await wipe({});
      toast.success(`تم مسح السجل نهائياً (${res.deleted} سجل)`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر المسح");
    } finally {
      setBusy(false);
    }
  };

  const dayLabel = data?.day
    ? new Date(`${data.day}T00:00:00Z`).toLocaleDateString("ar-EG", {
        weekday: "long",
        day: "numeric",
        month: "long",
      })
    : "";

  const timeLabel = (ts?: number) =>
    ts
      ? new Date(ts).toLocaleTimeString("ar-EG", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : "—";

  return (
    <div className="space-y-6">
      {/* العنوان */}
      <div className="rounded-xl border border-indigo-200 bg-gradient-to-b from-indigo-50 to-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="rounded-lg bg-indigo-100 p-3">
              <Trophy className="h-6 w-6 text-indigo-700" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-gray-900">
                تقرير مكالمات المناديب
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-gray-600">
                التقرير بيبدأ 12 الضهر وينتهي 5 الصبح تاني يوم، وبعدها السجل
                بيتمسح نهائياً من التخزين. بيبان عدد مكالمات كل مندوب وعدد
                العملاء اللي اتصل بيهم — من غير أي أسماء أو أرقام عملاء.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={onReset}
              disabled={busy || rows.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-lg border-2 border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition-all hover:border-amber-300 hover:text-amber-700 disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              تصفير عدّاد يوم العمل
            </button>
            <button
              onClick={onWipe}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-lg border-2 border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 transition-all hover:border-red-400 hover:bg-red-50 disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              مسح السجل نهائياً
            </button>
          </div>
        </div>
      </div>

      {/* الأرقام */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-gradient-to-b from-white to-gray-50 p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-gray-400" />
            <p className="text-xs font-medium uppercase text-gray-500">
              يوم العمل
            </p>
          </div>
          <p className="mt-1 text-lg font-bold text-gray-900">
            {dayLabel || "—"}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            من {timeLabel(data?.start)} إلى {timeLabel(data?.end)}
          </p>
        </div>
        <div className="rounded-xl border border-indigo-200 bg-gradient-to-b from-indigo-50 to-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <PhoneCall className="h-4 w-4 text-indigo-600" />
            <p className="text-xs font-medium uppercase text-indigo-700">
              إجمالي المكالمات
            </p>
          </div>
          <p className="mt-1 text-2xl font-bold text-indigo-700">
            {totalCalls.toLocaleString("ar-EG")}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-gradient-to-b from-emerald-50 to-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-emerald-600" />
            <p className="text-xs font-medium uppercase text-emerald-700">
              مناديب اتصلوا
            </p>
          </div>
          <p className="mt-1 text-2xl font-bold text-emerald-700">
            {rows.length.toLocaleString("ar-EG")}
          </p>
        </div>
      </div>

      {/* الترتيب */}
      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white py-16 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-indigo-50">
            <PhoneCall className="h-8 w-8 text-indigo-600" />
          </div>
          <h3 className="text-lg font-semibold text-gray-900">
            لسه مفيش مكالمات في يوم العمل ده
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            أول ما مندوب يعمل مكالمة من طلب، هتظهر هنا بالترتيب
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 shadow-sm">
          <div className="bg-gradient-to-b from-gray-50 to-gray-100 px-6 py-3">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-600">
              الترتيب حسب عدد المكالمات
            </h3>
          </div>
          <div className="divide-y divide-gray-100 bg-white">
            {rows.map((r, i) => {
              const isOpen = open === r.courierId;
              const repeated = r.customers.filter((c) => c.count > 1).length;
              return (
                <div key={r.courierId}>
                  <button
                    onClick={() => setOpen(isOpen ? null : r.courierId)}
                    className="flex w-full items-center gap-4 px-6 py-4 text-start transition-colors hover:bg-gray-50"
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                        i === 0
                          ? "bg-gradient-to-br from-amber-400 to-amber-600 text-white"
                          : i === 1
                            ? "bg-gradient-to-br from-gray-300 to-gray-500 text-white"
                            : i === 2
                              ? "bg-gradient-to-br from-orange-300 to-orange-500 text-white"
                              : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-gray-900">
                        {r.name}
                      </p>
                      <p className="text-sm text-gray-500" dir="ltr">
                        {r.phone || "—"}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {repeated > 0 && (
                        <span className="hidden rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800 sm:inline">
                          {repeated} عميل متكرر
                        </span>
                      )}
                      <span className="rounded-full bg-indigo-100 px-3 py-1 text-sm font-bold text-indigo-800">
                        {r.total.toLocaleString("ar-EG")} مكالمة
                      </span>
                      {isOpen ? (
                        <ChevronUp className="h-5 w-5 text-gray-400" />
                      ) : (
                        <ChevronDown className="h-5 w-5 text-gray-400" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="bg-gray-50 px-6 pb-4 pt-1">
                      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">
                        ملخص مكالمات المندوب
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-lg border border-gray-200 bg-white px-4 py-3">
                          <p className="text-xs text-gray-500">إجمالي المكالمات</p>
                          <p className="mt-1 text-lg font-bold text-gray-900">
                            {r.total.toLocaleString("ar-EG")}
                          </p>
                        </div>
                        <div className="rounded-lg border border-gray-200 bg-white px-4 py-3">
                          <p className="text-xs text-gray-500">
                            عملاء اتصل بيهم
                          </p>
                          <p className="mt-1 text-lg font-bold text-gray-900">
                            {r.customers.length.toLocaleString("ar-EG")}
                          </p>
                        </div>
                        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
                          <p className="text-xs text-amber-700">
                            عملاء اتصل بيهم أكتر من مرة
                          </p>
                          <p className="mt-1 text-lg font-bold text-amber-800">
                            {repeated.toLocaleString("ar-EG")}
                          </p>
                        </div>
                        <div className="rounded-lg border border-gray-200 bg-white px-4 py-3">
                          <p className="text-xs text-gray-500">آخر مكالمة</p>
                          <p className="mt-1 text-lg font-bold text-gray-900">
                            {timeLabel(r.lastAt)}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
