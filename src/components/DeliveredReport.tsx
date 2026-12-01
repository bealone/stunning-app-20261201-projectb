import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import {
  PackageCheck,
  Wallet,
  Banknote,
  CreditCard,
  Bike,
  TrendingUp,
  CalendarDays,
  Clock,
  Search,
  Download,
  Route,
  Trash2,
  Pencil,
  Check,
  X,
  Loader2,
  ChevronRight,
  ChevronLeft,
  ChevronsRight,
  ChevronsLeft,
} from "lucide-react";
import { formatDateTime } from "../lib/utils";
import * as XLSX from "xlsx";

type Mode = "today" | "yesterday" | "custom";

function money(n: number) {
  return `${n.toLocaleString("ar-EG")} ج.م`;
}

// بداية اليوم (منتصف الليل) لتاريخ معين
function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function toDateInput(ts: number) {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

const HOURS = Array.from({ length: 24 }, (_, h) => h);

// عدد المشاوير في الصفحة الواحدة
const PAGE_SIZE = 10;

export function DeliveredReport() {
  const [mode, setMode] = useState<Mode>("today");
  const [day, setDay] = useState(toDateInput(Date.now()));
  const [fromHour, setFromHour] = useState(0);
  const [toHour, setToHour] = useState(23);
  const [courierId, setCourierId] = useState<string>("");
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    customerName: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [page, setPage] = useState(0);

  const updateTotal = useMutation(api.reports.updateOrderTotal);
  const deleteOrder = useMutation(api.reports.deleteDeliveredOrder);

  const startEdit = (id: string, total: number) => {
    setEditingId(id);
    setEditValue(String(total));
  };

  const saveEdit = async (id: string) => {
    const value = Number(editValue);
    if (!Number.isFinite(value) || value < 0) {
      toast.error("اكتب مبلغ صحيح");
      return;
    }
    setSavingId(id);
    try {
      await updateTotal({ id: id as any, total: value });
      toast.success("تم تعديل مبلغ التحصيل");
      setEditingId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    } finally {
      setSavingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteOrder({ id: deleteTarget.id as any });
      toast.success("تم حذف الطلب");
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    } finally {
      setDeleting(false);
    }
  };

  const couriers = useQuery(api.couriers.listLite) || [];

  const range = useMemo(() => {
    const now = new Date();
    const base =
      mode === "today"
        ? now
        : mode === "yesterday"
          ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
          : new Date(day + "T00:00:00");
    const start = startOfDay(base);
    const end = start + 24 * 60 * 60 * 1000 - 1;
    if (mode === "custom") {
      return {
        from: start + fromHour * 60 * 60 * 1000,
        to: start + toHour * 60 * 60 * 1000 + 59 * 60 * 1000 + 59000,
      };
    }
    return { from: start, to: end };
  }, [mode, day, fromHour, toHour]);

  const report = useQuery(api.reports.deliveredReport, {
    from: range.from,
    to: range.to,
    courierId: courierId ? (courierId as any) : undefined,
  });

  const loading = report === undefined;
  const data = report ?? null;

  const filteredTrips = (data?.trips ?? []).filter((t) => {
    if (!search.trim()) return true;
    const q = search.trim();
    return (
      t.customerName.includes(q) ||
      t.area.includes(q) ||
      t.courierName.includes(q)
    );
  });

  // تقسيم المشاوير على صفحات — 10 في كل صفحة
  const totalPages = Math.max(1, Math.ceil(filteredTrips.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageTrips = filteredTrips.slice(
    safePage * PAGE_SIZE,
    safePage * PAGE_SIZE + PAGE_SIZE,
  );

  // أي تغيير في الفلاتر أو البحث يرجّعنا لأول صفحة
  useEffect(() => {
    setPage(0);
  }, [search, mode, day, fromHour, toHour, courierId]);

  // تصدير التقرير كملف إكسيل
  const exportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    const summary = [
      ["تقرير الباكت المتسلمة"],
      ["من", formatDateTime(range.from)],
      ["إلى", formatDateTime(range.to)],
      [
        "المندوب",
        courierId
          ? (couriers.find((c) => c.userId === courierId)?.name ?? "الكل")
          : "كل المناديب",
      ],
      [],
      ["عدد المشاوير", data.tripCount],
      ["عدد الباكت المتسلمة", data.bucketCount],
      ["إجمالي الفلوس المحصّلة", data.collected],
      ["منها كاش", data.cashTotal ?? 0],
      ["منها تحويل", data.transferTotal ?? 0],
      ["خصم التوصيل", data.deliveryTotal],
      ["الباقي بعد خصم التوصيل", data.net],
      ["ثمن التوصيل للمشوار", data.deliveryFee],
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summary);
    wsSummary["!cols"] = [{ wch: 28 }, { wch: 26 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, "الملخص");

    const courierRows = [
      [
        "المندوب",
        "عدد المشاوير",
        "عدد الباكت",
        "التحصيل",
        "كاش",
        "تحويل",
        "خصم التوصيل",
        "الصافي",
      ],
      ...data.couriers.map((c) => [
        c.name,
        c.trips,
        c.buckets,
        c.collected,
        c.cash ?? 0,
        c.transfer ?? 0,
        c.deliveryTotal,
        c.net,
      ]),
    ];
    const wsCouriers = XLSX.utils.aoa_to_sheet(courierRows);
    wsCouriers["!cols"] = [
      { wch: 22 },
      { wch: 14 },
      { wch: 12 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, wsCouriers, "حسب المندوب");

    const tripRows = [
      [
        "العميل",
        "الهاتف",
        "المنطقة",
        "المندوب",
        "المنتجات",
        "عدد الباكت",
        "المبلغ",
        "وقت التسليم",
      ],
      ...filteredTrips.map((t) => [
        t.customerName,
        t.customerPhone,
        t.area,
        t.courierName,
        t.items,
        t.buckets,
        t.total,
        formatDateTime(t.at),
      ]),
    ];
    const wsTrips = XLSX.utils.aoa_to_sheet(tripRows);
    wsTrips["!cols"] = [
      { wch: 22 },
      { wch: 16 },
      { wch: 18 },
      { wch: 18 },
      { wch: 34 },
      { wch: 12 },
      { wch: 12 },
      { wch: 22 },
    ];
    XLSX.utils.book_append_sheet(wb, wsTrips, "المشاوير");

    const fileName = `تقرير-الباكت-المتسلمة-${toDateInput(range.from)}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };

  const modeBtn = (m: Mode, label: string) => (
    <button
      onClick={() => setMode(m)}
      className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
        mode === m
          ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg"
          : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
      }`}
    >
      {label}
    </button>
  );

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center shadow-lg">
            <PackageCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              عدد الباكت المتسلمة
            </h2>
            <p className="text-sm text-slate-500">
              عدد المشاوير وعدد الباكت اللي اتباعت جوه كل مشوار والفلوس المحصّلة
            </p>
          </div>
        </div>
        <button
          onClick={exportExcel}
          disabled={loading || !data || data.tripCount === 0}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 shadow-lg hover:scale-105 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Download className="w-5 h-5" />
          تصدير إكسيل
        </button>
      </div>

      {/* أدوات الفلترة */}
      <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-5 mb-6">
        <div className="flex flex-wrap items-center gap-2 mb-4">
          {modeBtn("today", "النهاردة")}
          {modeBtn("yesterday", "أمس")}
          {modeBtn("custom", "تاريخ وساعات مخصصة")}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              التاريخ
            </label>
            <input
              type="date"
              value={
                mode === "today"
                  ? toDateInput(Date.now())
                  : mode === "yesterday"
                    ? toDateInput(Date.now() - 24 * 60 * 60 * 1000)
                    : day
              }
              disabled={mode !== "custom"}
              onChange={(e) => setDay(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none text-sm disabled:bg-slate-50 disabled:text-slate-400"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              من الساعة
            </label>
            <select
              value={fromHour}
              disabled={mode !== "custom"}
              onChange={(e) => setFromHour(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none text-sm disabled:bg-slate-50 disabled:text-slate-400"
            >
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, "0")}:00
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              إلى الساعة
            </label>
            <select
              value={toHour}
              disabled={mode !== "custom"}
              onChange={(e) => setToHour(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none text-sm disabled:bg-slate-50 disabled:text-slate-400"
            >
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, "0")}:59
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              المندوب
            </label>
            <select
              value={courierId}
              onChange={(e) => setCourierId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none text-sm"
            >
              <option value="">كل المناديب</option>
              {couriers.map((c) => (
                <option key={c._id} value={c.userId ?? ""}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
          <Clock className="w-4 h-4" />
          الفترة: {formatDateTime(range.from)} — {formatDateTime(range.to)}
        </div>
      </div>

      {/* الأرقام */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl bg-slate-100 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="rounded-xl p-5 bg-gradient-to-b from-white to-slate-50 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
                <PackageCheck className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-slate-500">
                عدد الباكت المتسلمة
              </span>
            </div>
            <p className="text-3xl font-extrabold text-slate-900">
              {data?.bucketCount ?? 0}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              في {data?.tripCount ?? 0} مشوار
            </p>
          </div>

          <div className="rounded-xl p-5 bg-gradient-to-b from-white to-slate-50 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-9 h-9 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center">
                <Route className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-slate-500">
                عدد المشاوير
              </span>
            </div>
            <p className="text-3xl font-extrabold text-slate-900">
              {data?.tripCount ?? 0}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              متوسط {(data && data.tripCount > 0
                ? Math.round((data.bucketCount / data.tripCount) * 10) / 10
                : 0)}{" "}
              باكت للمشوار
            </p>
          </div>

          <div className="rounded-xl p-5 bg-gradient-to-b from-white to-slate-50 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <Wallet className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-slate-500">
                إجمالي الفلوس
              </span>
            </div>
            <p className="text-2xl font-extrabold text-emerald-700">
              {money(data?.collected ?? 0)}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
                <Banknote className="w-3.5 h-3.5" />
                كاش {money(data?.cashTotal ?? 0)}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold">
                <CreditCard className="w-3.5 h-3.5" />
                تحويل {money(data?.transferTotal ?? 0)}
              </span>
            </div>
          </div>

          <div className="rounded-xl p-5 bg-gradient-to-br from-blue-600 to-indigo-700 border border-blue-700 shadow-lg">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-9 h-9 rounded-lg bg-white/20 text-white flex items-center justify-center">
                <TrendingUp className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-blue-100">
                الباقي بعد خصم التوصيل
              </span>
            </div>
            <p className="text-2xl font-extrabold text-white">
              {money(data?.net ?? 0)}
            </p>
            <p className="text-xs text-blue-100 mt-1 flex items-center gap-1">
              <Bike className="w-3.5 h-3.5" />
              خصم {money(data?.deliveryTotal ?? 0)} ({data?.deliveryFee ?? 0} ج.م
              × {data?.tripCount ?? 0} مشوار)
            </p>
          </div>
        </div>
      )}

      {/* حسب المندوب */}
      {!loading && (data?.couriers.length ?? 0) > 0 && (
        <div className="rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-6 bg-white">
          <div className="px-5 py-3 bg-gradient-to-b from-slate-50 to-slate-100 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-700">
              التفصيل حسب المندوب
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-slate-500">
                  <th className="px-5 py-2 text-start font-semibold">المندوب</th>
                  <th className="px-5 py-2 text-start font-semibold">
                    المشاوير
                  </th>
                  <th className="px-5 py-2 text-start font-semibold">الباكت</th>
                  <th className="px-5 py-2 text-start font-semibold">
                    التحصيل
                  </th>
                  <th className="px-5 py-2 text-start font-semibold">كاش</th>
                  <th className="px-5 py-2 text-start font-semibold">تحويل</th>
                  <th className="px-5 py-2 text-start font-semibold">
                    التوصيل
                  </th>
                  <th className="px-5 py-2 text-start font-semibold">الصافي</th>
                </tr>
              </thead>
              <tbody>
                {data?.couriers.map((c) => (
                  <tr
                    key={c.name}
                    className="border-t border-slate-100 hover:bg-slate-50"
                  >
                    <td className="px-5 py-3 font-semibold text-slate-800">
                      {c.name}
                    </td>
                    <td className="px-5 py-3 text-slate-700">{c.trips}</td>
                    <td className="px-5 py-3">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-bold">
                        {c.buckets} باكت
                      </span>
                    </td>
                    <td className="px-5 py-3 text-emerald-700 font-semibold">
                      {money(c.collected)}
                    </td>
                    <td className="px-5 py-3 text-emerald-700">
                      {money(c.cash ?? 0)}
                    </td>
                    <td className="px-5 py-3 text-indigo-700">
                      {money(c.transfer ?? 0)}
                    </td>
                    <td className="px-5 py-3 text-amber-700">
                      {money(c.deliveryTotal)}
                    </td>
                    <td className="px-5 py-3 font-bold text-slate-900">
                      {money(c.net)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* قائمة المشاوير */}
      <div className="rounded-xl border border-slate-200 shadow-sm overflow-hidden bg-white">
        <div className="px-5 py-3 bg-gradient-to-b from-slate-50 to-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2">
            <CalendarDays className="w-4 h-4" />
            المشاوير المسلّمة ({filteredTrips.length})
          </h3>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث باسم العميل أو المنطقة"
              className="ps-9 pe-3 py-2 rounded-lg border border-slate-200 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-5 space-y-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-10 rounded-lg bg-slate-100 animate-pulse"
              />
            ))}
          </div>
        ) : filteredTrips.length === 0 ? (
          <div className="text-center py-14">
            <div className="w-16 h-16 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <PackageCheck className="w-8 h-8" />
            </div>
            <p className="font-semibold text-slate-700">
              مفيش باكتات متسلمة في الفترة دي
            </p>
            <p className="text-sm text-slate-500 mt-1">
              جرّب تغيّر التاريخ أو الساعات
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-slate-500 bg-slate-50">
                  <th className="px-5 py-2 text-start font-semibold">العميل</th>
                  <th className="px-5 py-2 text-start font-semibold">
                    المنتجات
                  </th>
                  <th className="px-5 py-2 text-start font-semibold">الباكت</th>
                  <th className="px-5 py-2 text-start font-semibold">المندوب</th>
                  <th className="px-5 py-2 text-start font-semibold">المبلغ</th>
                  <th className="px-5 py-2 text-start font-semibold">
                    وقت التسليم
                  </th>
                  <th className="px-5 py-2 text-start font-semibold">حذف</th>
                </tr>
              </thead>
              <tbody>
                {pageTrips.map((t) => (
                  <tr
                    key={t._id}
                    className="border-t border-slate-100 hover:bg-slate-50"
                  >
                    <td className="px-5 py-3">
                      <div className="font-semibold text-slate-800">
                        {t.customerName}
                      </div>
                      <div className="text-xs text-slate-500">{t.area}</div>
                    </td>
                    <td className="px-5 py-3 text-slate-600 max-w-xs">
                      {t.items}
                    </td>
                    <td className="px-5 py-3">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-bold">
                        {t.buckets} باكت
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {t.courierName}
                    </td>
                    <td className="px-5 py-3">
                      {editingId === t._id ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            className="w-24 px-2 py-1.5 rounded-lg border-2 border-blue-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none text-sm font-semibold"
                          />
                          <button
                            onClick={() => saveEdit(t._id)}
                            disabled={savingId === t._id}
                            title="حفظ"
                            className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {savingId === t._id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            title="إلغاء"
                            className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => startEdit(t._id, t.total)}
                          title="تعديل المبلغ"
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-emerald-50 group"
                        >
                          <span className="font-semibold text-emerald-700">
                            {money(t.total)}
                          </span>
                          <Pencil className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-600" />
                        </button>
                      )}
                    </td>
                    <td className="px-5 py-3 text-slate-500 text-xs">
                      {formatDateTime(t.at)}
                    </td>
                    <td className="px-5 py-3">
                      <button
                        onClick={() =>
                          setDeleteTarget({
                            id: t._id,
                            customerName: t.customerName,
                          })
                        }
                        title="حذف الطلب"
                        className="p-2 rounded-lg text-red-500 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* التنقل بين الصفحات */}
        {!loading && filteredTrips.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-slate-200 bg-slate-50">
            <p className="text-xs text-slate-500">
              بتشوف{" "}
              <span className="font-bold text-slate-700">
                {safePage * PAGE_SIZE + 1}–
                {Math.min((safePage + 1) * PAGE_SIZE, filteredTrips.length)}
              </span>{" "}
              من {filteredTrips.length} مشوار
            </p>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage(0)}
                disabled={safePage === 0}
                title="الصفحة الأولى"
                className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setPage(safePage - 1)}
                disabled={safePage === 0}
                title="السابق"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
                السابق
              </button>
              <span className="px-3 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-bold shadow-sm">
                {safePage + 1} / {totalPages}
              </span>
              <button
                onClick={() => setPage(safePage + 1)}
                disabled={safePage >= totalPages - 1}
                title="التالي"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                التالي
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setPage(totalPages - 1)}
                disabled={safePage >= totalPages - 1}
                title="الصفحة الأخيرة"
                className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* نافذة تأكيد الحذف */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setDeleteTarget(null)}
          />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-xl bg-red-100 flex items-center justify-center">
                <Trash2 className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">حذف الطلب</h3>
                <p className="text-sm text-slate-500">
                  الطلب هيتمسح نهائياً من عندك ومن عند المندوب والعميل
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-sm text-slate-700">
              العميل: <span className="font-bold">{deleteTarget.customerName}</span>
            </div>

            <div className="mt-5 flex gap-3">
              <button
                onClick={confirmDelete}
                disabled={deleting}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-white bg-gradient-to-r from-red-500 to-rose-600 shadow-lg shadow-red-600/30 hover:scale-[1.02] transition-all disabled:opacity-50"
              >
                {deleting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                {deleting ? "جارٍ الحذف..." : "تأكيد الحذف"}
              </button>
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2.5 rounded-lg font-semibold text-slate-600 border-2 border-slate-200 hover:bg-slate-50 transition-colors"
              >
                تراجع
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
