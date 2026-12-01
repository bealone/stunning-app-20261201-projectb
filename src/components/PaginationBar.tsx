import { ChevronDown, Loader2 } from "lucide-react";

type Props = {
  count: number;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  pageSize: number;
  onPageSizeChange: (size: number) => void;
};

// شريط التحميل على دفعات — بيظهر تحت قوائم الطلبات
export function PaginationBar({
  count,
  hasMore,
  loadingMore,
  onLoadMore,
  pageSize,
  onPageSizeChange,
}: Props) {
  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-slate-50 border-t border-slate-200">
      <div className="flex items-center gap-2 text-sm text-slate-600">
        <span>عرض</span>
        <select
          value={pageSize}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
          className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 font-semibold focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
        >
          <option value={20}>20</option>
          <option value={50}>50</option>
        </select>
        <span>طلب في الصفحة</span>
        <span className="text-slate-400">•</span>
        <span className="font-semibold text-slate-800">
          {count.toLocaleString("ar-EG")} طلب محمّل
        </span>
      </div>

      {hasMore ? (
        <button
          onClick={onLoadMore}
          disabled={loadingMore}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-sm hover:shadow-md transition-all disabled:opacity-60"
        >
          {loadingMore ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
          تحميل المزيد
        </button>
      ) : (
        <span className="text-xs text-slate-500">وصلت لآخر الطلبات</span>
      )}
    </div>
  );
}
