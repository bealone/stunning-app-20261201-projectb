import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

export type OrderRow = {
  _id: string;
  _creationTime: number;
  customerId: string;
  customerName: string;
  customerPhone: string;
  area: string;
  areaId?: string;
  courierId?: string;
  courierName?: string;
  courierPhone?: string;
  items: string;
  total: number;
  location?: string;
  locationLat?: number;
  locationLng?: number;
  status: string;
  confirmedAt?: number;
  customerRespondedAt?: number;
  cancelReason?: string;
  cancelledAt?: number;
  cancelRequested?: boolean;
  cancelRequestedAt?: number;
  cancelRejectedAt?: number;
  cancelRejectReason?: string;
  pendingAcceptance?: boolean;
  acceptedAt?: number;
  deliveredAt?: number;
  createdAt: number;
};

type PageResult = { orders: OrderRow[]; nextCursor: number | null };

/**
 * تحميل الطلبات على دفعات (صفحات) بدل تحميل كل الطلبات مرة واحدة.
 * - كل صفحة بتتحمّل لوحدها، والصفحات القديمة بتفضل ثابتة (مش بتتعاد)
 * - التحديث بيحصل على الصفحة اللي فيها تغيير بس
 */
export function usePagedOrders(pageSize: number = 20) {
  const [cursors, setCursors] = useState<(number | null)[]>([null]);
  const [rows, setRows] = useState<OrderRow[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);

  // الصفحة الحالية اللي بنقراها (آخر مؤشر)
  const currentCursor = cursors[cursors.length - 1];

  const page = useQuery(api.orders.list, {
    limit: pageSize,
    cursor: currentCursor,
  }) as PageResult | undefined;

  // تجميع الصفحات — بنحتفظ بالصفوف اللي وصلت لكل صفحة
  const pagesRef = useRef<Map<number | null, PageResult>>(new Map());

  useEffect(() => {
    if (!page) return;
    pagesRef.current.set(currentCursor, page);
    const merged: OrderRow[] = [];
    const seen = new Set<string>();
    for (const c of cursors) {
      const p = pagesRef.current.get(c);
      if (!p) break;
      for (const o of p.orders) {
        if (seen.has(o._id)) continue;
        seen.add(o._id);
        merged.push(o);
      }
    }
    setRows(merged);
    setLoadingMore(false);
  }, [page, currentCursor, cursors]);

  // تغيير حجم الصفحة → نبدأ من الأول
  useEffect(() => {
    pagesRef.current.clear();
    setCursors([null]);
    setRows([]);
  }, [pageSize]);

  const loadMore = useCallback(() => {
    if (!page || page.nextCursor === null) return;
    setLoadingMore(true);
    setCursors((prev) => [...prev, page.nextCursor]);
  }, [page]);

  const hasMore = page ? page.nextCursor !== null : false;

  const reset = useCallback(() => {
    pagesRef.current.clear();
    setCursors([null]);
    setRows([]);
  }, []);

  return useMemo(
    () => ({
      orders: rows,
      hasMore,
      loadMore,
      loadingMore,
      isLoading: page === undefined && rows.length === 0,
      reset,
    }),
    [rows, hasMore, loadMore, loadingMore, page, reset],
  );
}
