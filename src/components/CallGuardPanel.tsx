import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import {
  ShieldCheck,
  PhoneOff,
  Phone,
  Save,
  Loader2,
  Gauge,
  Minus,
  Plus,
  AlertTriangle,
  Trash2,
  ChevronDown,
  ChevronUp,
  Clock,
} from "lucide-react";

// لوحة حماية رصيد المكالمات — الأدمن بس
// القاعدة: كل عميل أقصى عدد مكالمات في اليوم (افتراضي 2) — مفيش مدة انتظار.
export function CallGuardPanel() {
  const data = useQuery(api.callGuard.overview);
  const updateSettings = useMutation(api.callGuard.updateSettings);
  const setCourierLimit = useMutation(api.callGuard.setCourierLimit);
  const wipeAll = useMutation(api.callStats.wipeAll);
  const deleteCourier = useMutation(api.callStats.deleteCourier);

  const [limit, setLimit] = useState<string>("");
  // أقصى مدة للمكالمة بالدقايق
  const [minutes, setMinutes] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  // المندوب المفتوح سجله التفصيلي
  const [openId, setOpenId] = useState<string | null>(null);

  const timeLabel = (ts?: number) =>
    ts
      ? new Date(ts).toLocaleTimeString("ar-EG", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : "—";

  if (data === undefined) {
    return (
      <div className="space-y-3">
        <div className="h-24 bg-gray-200 rounded-xl animate-pulse" />
        <div className="h-40 bg-gray-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  const limitValue =
    limit === "" ? String(data.settings.maxPerCustomerPerDay) : limit;
  const numericLimit = Math.max(1, Math.min(50, Number(limitValue) || 1));

  const minutesValue =
    minutes === "" ? String(data.settings.maxCallMinutes) : minutes;
  const numericMinutes = Math.max(1, Math.min(30, Number(minutesValue) || 1));

  const onSave = async () => {
    setSaving(true);
    try {
      await updateSettings({
        maxPerCustomerPerDay: numericLimit,
        enabled: data.settings.enabled,
        maxCallMinutes: numericMinutes,
      });
      toast.success(
        `تم الحفظ — كل مندوب يقدر يتصل بالعميل ${numericLimit} مرات في اليوم، والمكالمة بتقطع بعد ${numericMinutes} دقيقة`,
      );
      setLimit("");
      setMinutes("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    } finally {
      setSaving(false);
    }
  };

  const onToggleEnabled = async () => {
    try {
      await updateSettings({
        maxPerCustomerPerDay: numericLimit,
        enabled: !data.settings.enabled,
        maxCallMinutes: numericMinutes,
      });
      toast.success(
        data.settings.enabled ? "تم إيقاف الحماية" : "تم تفعيل الحماية",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    }
  };

  const onToggleCourier = async (row: (typeof data.rows)[number]) => {
    if (!row.courierRowId) {
      toast.error("سجل المندوب غير موجود");
      return;
    }
    setBusyId(row.courierId);
    try {
      await setCourierLimit({
        courierId: row.courierRowId,
        callsBlocked: !row.blocked,
        dailyCallLimit: row.limit,
      });
      toast.success(
        row.blocked ? "تم تفعيل مكالمات المندوب" : "تم إيقاف مكالمات المندوب",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    } finally {
      setBusyId(null);
    }
  };

  const onSetCourierLimit = async (
    row: (typeof data.rows)[number],
    value: number,
  ) => {
    if (!row.courierRowId) return;
    setBusyId(row.courierId);
    try {
      await setCourierLimit({
        courierId: row.courierRowId,
        callsBlocked: row.blocked,
        dailyCallLimit: Math.max(1, Math.min(50, value)),
      });
      toast.success(`حد ${row.name} بقى ${Math.max(1, Math.min(50, value))} مكالمة لكل عميل`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    } finally {
      setBusyId(null);
    }
  };

  const onDeleteCourier = async (row: (typeof data.rows)[number]) => {
    setBusyId(row.courierId);
    try {
      await deleteCourier({ courierId: row.courierId });
      toast.success(`تم حذف سجل ${row.name}`);
      if (openId === row.courierId) setOpenId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* شرح */}
      <div className="rounded-xl p-5 bg-gradient-to-l from-emerald-50 to-teal-50 border border-emerald-200">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-600 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900">حماية رصيد المكالمات</h3>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              كل مندوب أقصى حاجة يقدر يتصل بنفس العميل عدد محدود من المرات في
              اليوم. لما يوصل للحد، المكالمة بتترفض قبل ما تتصل بـ Twilio — يعني
              مفيش رصيد بيتخصم، وبيظهرله تحذير واضح إنه يحافظ على الرصيد.
            </p>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              نفس الحد بيتطبّق على العميل كمان — العميل عنده نفس عدد المكالمات
              للمندوب في اليوم. والعدّاد بيتسجّل لحظة الضغط على «اتصال» قبل ما
              المكالمة تخرج، فمستحيل حد يعدّي الحد حتى لو دوس بسرعة ورا بعض.
            </p>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              وكمان كل مكالمة ليها مدة قصوى — لما تخلص، Twilio بيقطع المكالمة
              لوحده، فالرصيد مش بيصرف على مكالمة سايبها مفتوحة.
            </p>
            <p className="text-sm text-emerald-800 mt-2 leading-relaxed font-semibold">
              السجل بيبدأ 12 الظهر وينتهي 5 الصبح تاني يوم — وبعدها بيتمسح نهائياً
              من قاعدة البيانات عشان نقلل استهلاك البيانات.
            </p>
          </div>
        </div>
      </div>

      {/* الإعدادات */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm p-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h3 className="font-semibold text-slate-900 flex items-center gap-2">
            <Gauge className="w-4 h-4 text-emerald-600" />
            الحد المسموح لكل عميل في اليوم
          </h3>
          <button
            onClick={onToggleEnabled}
            className={
              data.settings.enabled
                ? "px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 transition-colors"
                : "px-4 py-2 rounded-lg text-sm font-semibold bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors"
            }
          >
            {data.settings.enabled ? "الحماية مفعّلة" : "الحماية موقوفة"}
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              عدد المكالمات المسموح بها لنفس العميل
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLimit(String(Math.max(1, numericLimit - 1)))}
                className="w-11 h-11 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center transition-colors"
                title="أقلل"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="number"
                min={1}
                max={50}
                value={limitValue}
                onChange={(e) => setLimit(e.target.value)}
                className="w-24 text-center px-4 py-3 rounded-lg border-2 border-gray-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none font-bold text-lg"
                dir="ltr"
              />
              <button
                type="button"
                onClick={() => setLimit(String(Math.min(50, numericLimit + 1)))}
                className="w-11 h-11 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center transition-colors"
                title="زوّد"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setLimit(String(n))}
                className={
                  numericLimit === n
                    ? "px-4 py-2.5 rounded-lg text-sm font-bold bg-emerald-600 text-white shadow-md"
                    : "px-4 py-2.5 rounded-lg text-sm font-semibold bg-white text-slate-700 border-2 border-slate-200 hover:border-emerald-300"
                }
              >
                {n}
              </button>
            ))}
          </div>

          <button
            onClick={onSave}
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 shadow-lg hover:scale-105 transition-all disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            حفظ
          </button>
        </div>

        <div className="mt-4 rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            الإعداد الحالي: كل مندوب يقدر يتصل بالعميل{" "}
            <span className="font-bold">{data.settings.maxPerCustomerPerDay}</span>{" "}
            {data.settings.maxPerCustomerPerDay === 1 ? "مرة" : "مرات"} في اليوم.
            مفيش أي مدة انتظار بين المكالمات — العدد اليومي هو الحارس.
          </span>
        </div>
      </div>

      {/* أقصى مدة للمكالمة */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm p-6">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-indigo-600" />
          <h3 className="font-semibold text-slate-900">
            أقصى مدة للمكالمة الواحدة
          </h3>
        </div>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          المكالمة بتتقطع تلقائياً عند المدة دي — من ناحية Twilio نفسها، يعني
          الرصيد بيتوقف عن الصرف حتى لو حد ساب المكالمة مفتوحة. الطرفين بيشوفوا
          عدّاد تنازلي بالوقت الباقي.
        </p>

        <div className="mt-5 flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              عدد الدقايق
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setMinutes(String(Math.max(1, numericMinutes - 1)))
                }
                className="w-11 h-11 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center transition-colors"
                title="أقلل"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="number"
                min={1}
                max={30}
                value={minutesValue}
                onChange={(e) => setMinutes(e.target.value)}
                className="w-24 text-center px-4 py-3 rounded-lg border-2 border-gray-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none font-bold text-lg"
                dir="ltr"
              />
              <button
                type="button"
                onClick={() =>
                  setMinutes(String(Math.min(30, numericMinutes + 1)))
                }
                className="w-11 h-11 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center transition-colors"
                title="زوّد"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 5, 10].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setMinutes(String(n))}
                className={
                  numericMinutes === n
                    ? "px-4 py-2.5 rounded-lg text-sm font-bold bg-indigo-600 text-white shadow-md"
                    : "px-4 py-2.5 rounded-lg text-sm font-semibold bg-white text-slate-700 border-2 border-slate-200 hover:border-indigo-300"
                }
              >
                {n} دقيقة
              </button>
            ))}
          </div>

          <button
            onClick={onSave}
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 shadow-lg hover:scale-105 transition-all disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            حفظ
          </button>
        </div>

        <div className="mt-4 rounded-lg bg-indigo-50 border border-indigo-200 px-4 py-3 text-sm text-indigo-900 flex items-start gap-2">
          <Clock className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            الإعداد الحالي: المكالمة بتتقطع بعد{" "}
            <span className="font-bold">{data.settings.maxCallMinutes}</span>{" "}
            {data.settings.maxCallMinutes === 1 ? "دقيقة" : "دقايق"} من بدايتها.
          </span>
        </div>
      </div>

      {/* استهلاك المناديب */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <div className="px-6 py-4 bg-gradient-to-b from-gray-50 to-gray-100 border-b border-gray-200 flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h3 className="font-semibold text-slate-900">سجل مكالمات المناديب النهاردة</h3>
            <p className="text-xs text-slate-500 mt-1">
              اضغط على أي مندوب تشوف كل عميل اتصل بيه: اسمه ورقمه وعدد المرات
              ووقت كل مكالمة
            </p>
          </div>
          <button
            onClick={async () => {
              try {
                const res = await wipeAll();
                toast.success(`تم مسح السجل نهائياً (${res.deleted} سجل)`);
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "حدث خطأ");
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            مسح السجل نهائياً
          </button>
        </div>

        {/* ملخص النهاردة */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 px-6 py-4 bg-white border-b border-gray-100">
          <div className="rounded-lg border border-emerald-200 bg-gradient-to-b from-emerald-50 to-white px-4 py-3">
            <p className="text-xs font-medium text-emerald-700">
              مكالمات النهاردة
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-800">
              {data.rows.reduce((s, r) => s + r.total, 0).toLocaleString("ar-EG")}
            </p>
          </div>
          <div className="rounded-lg border border-indigo-200 bg-gradient-to-b from-indigo-50 to-white px-4 py-3">
            <p className="text-xs font-medium text-indigo-700">
              مناديب اتصلوا
            </p>
            <p className="mt-1 text-2xl font-bold text-indigo-800">
              {data.rows.length.toLocaleString("ar-EG")}
            </p>
          </div>
          <div className="rounded-lg border border-amber-200 bg-gradient-to-b from-amber-50 to-white px-4 py-3">
            <p className="text-xs font-medium text-amber-700">
              عملاء اتصلوا بيهم
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-800">
              {data.rows
                .reduce((s, r) => s + (r.customersCount ?? 0), 0)
                .toLocaleString("ar-EG")}
            </p>
          </div>
        </div>

        {data.rows.length === 0 ? (
          <div className="text-center py-16">
            <div className="w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-4">
              <Phone className="w-7 h-7 text-emerald-600" />
            </div>
            <p className="font-semibold text-slate-900">مفيش أي مكالمات النهاردة</p>
            <p className="text-sm text-slate-500 mt-1">رصيدك في أمان</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {data.rows.map((row) => {
              const pct = Math.min(
                100,
                Math.round((row.topCustomerCount / Math.max(1, row.limit)) * 100),
              );
              return (
                <div key={row.courierId}>
                  <div className="px-6 py-4 flex items-center gap-4 flex-wrap">
                    <div className="flex-1 min-w-[180px]">
                      <p className="font-semibold text-slate-900">{row.name}</p>
                      <p className="text-xs text-slate-500" dir="ltr">
                        {row.phone}
                      </p>
                    </div>

                    <div className="w-40">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-slate-600">
                          {row.topCustomerCount} / {row.limit} لنفس العميل
                        </span>
                        <span
                          className={
                            pct >= 100
                              ? "text-red-600 font-semibold"
                              : pct >= 70
                                ? "text-amber-600 font-semibold"
                                : "text-emerald-600"
                          }
                        >
                          {pct}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                        <div
                          className={
                            pct >= 100
                              ? "h-full bg-red-500"
                              : pct >= 70
                                ? "h-full bg-amber-500"
                                : "h-full bg-emerald-500"
                          }
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        إجمالي مكالماته: {row.total} · عملاء:{" "}
                        {row.customersCount ?? 0}
                        {(row.repeatedCount ?? 0) > 0
                          ? ` · متكرر: ${row.repeatedCount}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => onSetCourierLimit(row, row.limit - 1)}
                        disabled={busyId === row.courierId || row.limit <= 1}
                        className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center transition-colors disabled:opacity-40"
                        title="أقلل حده"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-8 text-center font-bold text-slate-800">
                        {row.limit}
                      </span>
                      <button
                        onClick={() => onSetCourierLimit(row, row.limit + 1)}
                        disabled={busyId === row.courierId || row.limit >= 50}
                        className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center transition-colors disabled:opacity-40"
                        title="زوّد حده"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      onClick={() => onToggleCourier(row)}
                      disabled={busyId === row.courierId}
                      className={
                        row.blocked
                          ? "inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 transition-colors disabled:opacity-50"
                          : "inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold bg-red-50 text-red-700 hover:bg-red-100 transition-colors disabled:opacity-50"
                      }
                    >
                      {busyId === row.courierId ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : row.blocked ? (
                        <Phone className="w-4 h-4" />
                      ) : (
                        <PhoneOff className="w-4 h-4" />
                      )}
                      {row.blocked ? "تفعيل المكالمات" : "إيقاف المكالمات"}
                    </button>

                    <button
                      onClick={() =>
                        setOpenId(openId === row.courierId ? null : row.courierId)
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                      title="سجل المكالمات التفصيلي"
                    >
                      {openId === row.courierId ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                      السجل
                    </button>

                    <button
                      onClick={() => onDeleteCourier(row)}
                      disabled={busyId === row.courierId}
                      className="w-9 h-9 rounded-lg bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 flex items-center justify-center transition-colors disabled:opacity-40"
                      title="حذف سجل المندوب ده"
                    >
                      {busyId === row.courierId ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  {openId === row.courierId && (
                    <div className="px-6 pb-5 pt-1 bg-slate-50 border-t border-slate-100">
                      {row.customers.length === 0 ? (
                        <p className="text-sm text-slate-500 py-3">
                          لسه مفيش مكالمات مسجّلة للمندوب ده النهاردة
                        </p>
                      ) : (
                        <div className="space-y-2 mt-3">
                          {row.customers.map((c) => (
                            <div
                              key={c.phone}
                              className="rounded-lg border border-slate-200 bg-white px-4 py-3"
                            >
                              <div className="flex items-center justify-between gap-3 flex-wrap">
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 truncate">
                                    {c.name || "عميل بيرجو"}
                                  </p>
                                  <p
                                    className="text-sm text-slate-500"
                                    dir="ltr"
                                  >
                                    {c.phone || "—"}
                                  </p>
                                </div>
                                <span
                                  className={
                                    c.count >= row.limit
                                      ? "rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-800"
                                      : "rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800"
                                  }
                                >
                                  {c.count} من {row.limit} مكالمة
                                </span>
                              </div>
                              <div className="mt-2 flex flex-wrap items-center gap-2">
                                {c.times.map((t, idx) => (
                                  <span
                                    key={`${c.phone}-${idx}`}
                                    className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700"
                                  >
                                    <Clock className="w-3 h-3" />
                                    {timeLabel(t)}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
