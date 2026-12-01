import { useState } from "react";
import { useQuery, useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import {
  Headphones,
  Package,
  Phone,
  Clock,
  Loader2,
  User,
  Bike,
  AlertTriangle,
} from "lucide-react";
import { usePageMeta } from "../lib/usePageMeta";
import { LoginForm } from "../components/LoginForm";
import { formatDateTime } from "../lib/utils";

export function SupportPortal() {
  usePageMeta("الدعم | بيرجو", "متابعة الطلبات المتأخرة والتواصل مع العملاء والمناديب.");

  const user = useQuery(api.auth.loggedInUser);
  // فحص الحساب على الخادم: لو اتحذف من لوحة التحكم بيتقفل فوراً
  const account = useQuery(api.accountGuard.myAccount);
  const isSupport = useQuery(api.support.isSupport);
  const lateOrders = useQuery(api.support.lateOrders);

  if (user === undefined || isSupport === undefined || account === undefined) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  // لو مش مسجل دخول
  if (user === null) {
    return (
      <div className="min-h-[80vh] bg-gradient-to-b from-blue-50 to-white flex items-center justify-center py-16">
        <div className="w-full max-w-md px-4">
          <div className="text-center mb-8">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-600/30">
              <Headphones className="w-8 h-8" />
            </div>
            <h1 className="mt-5 text-3xl font-extrabold text-slate-900">
              بوابة الدعم
            </h1>
            <p className="mt-2 text-slate-600">
              سجّل الدخول لمتابعة الطلبات المتأخرة
            </p>
          </div>
          <LoginForm />
        </div>
      </div>
    );
  }

  // لو مش موظف دعم ولا أدمن — أو حسابه اتحذف من لوحة التحكم
  if (account.state === "removed" || (!isSupport && !user.isAdmin)) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto" />
          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            ليس لديك صلاحية الوصول
          </h1>
          <p className="mt-2 text-slate-600">
            هذه الصفحة مخصصة لموظفي الدعم فقط.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <section className="bg-gradient-to-l from-blue-700 to-indigo-800 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
              مرحباً، {user?.name ?? "موظف الدعم"}
            </h1>
            {lateOrders && lateOrders.length > 0 && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-red-500 text-white text-sm font-bold shadow-lg">
                {lateOrders.length} طلب متأخر
              </span>
            )}
          </div>
          <p className="mt-2 text-blue-100">
            تابع الطلبات المتأخرة وتواصل مع العملاء والمناديب.
          </p>
        </div>
      </section>

      <section className="bg-slate-50 py-12 min-h-[60vh]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-2">
            <Clock className="w-6 h-6 text-red-600" />
            الطلبات المتأخرة (أكثر من ساعة)
          </h2>

          {lateOrders === undefined ? (
            <div className="space-y-4">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="animate-pulse h-28 bg-slate-200 rounded-2xl" />
              ))}
            </div>
          ) : lateOrders.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
              <Headphones className="w-12 h-12 text-slate-300 mx-auto" />
              <h3 className="mt-4 text-xl font-bold text-slate-900">
                لا توجد طلبات متأخرة
              </h3>
              <p className="mt-2 text-slate-600">
                كل الطلبات تسير بشكل طبيعي حالياً.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {lateOrders.map((o) => (
                <LateOrderCard key={o._id} order={o} />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function LateOrderCard({ order }: { order: any }) {
  const callParty = useAction(api.support.callParty);
  const [calling, setCalling] = useState<"customer" | "courier" | null>(null);

  const onCall = async (party: "customer" | "courier") => {
    setCalling(party);
    try {
      await callParty({ orderId: order._id, party });
      toast.success(
        party === "customer"
          ? "جارٍ الاتصال بالعميل — سيرن هاتفك الآن"
          : "جارٍ الاتصال بالمندوب — سيرن هاتفك الآن",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر بدء المكالمة");
    } finally {
      setCalling(null);
    }
  };

  const statusColor =
    order.status === "وصل المندوب"
      ? "bg-purple-100 text-purple-800"
      : order.status === "جاري التوصيل"
        ? "bg-blue-100 text-blue-800"
        : order.status === "تم التجهيز"
          ? "bg-cyan-100 text-cyan-800"
          : order.status === "بانتظار مندوب"
            ? "bg-amber-100 text-amber-800"
            : "bg-slate-100 text-slate-600";

  return (
    <div className="bg-white rounded-2xl border border-red-200 shadow-sm p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-red-50 flex items-center justify-center">
            <Package className="w-6 h-6 text-red-600" />
          </div>
          <div>
            <div className="font-bold text-slate-900">{order.items}</div>
            <div className="text-sm text-slate-500 mt-1">
              {order.area} · {order.total.toLocaleString("ar-EG")} ج.م
            </div>
            <div className="text-sm text-slate-500 mt-0.5">
              العميل: {order.customerName}
            </div>
            {order.courierName && (
              <div className="text-sm text-slate-500 mt-0.5">
                المندوب: {order.courierName}
              </div>
            )}
            <div className="text-xs text-slate-400 mt-1 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {formatDateTime(order.createdAt)}
            </div>
          </div>
        </div>
        <span className={`px-3 py-1 rounded-full text-xs font-semibold ${statusColor}`}>
          {order.status}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          onClick={() => onCall("customer")}
          disabled={calling !== null}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg hover:scale-105 transition-all disabled:opacity-50"
        >
          {calling === "customer" ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <User className="w-4 h-4" />
          )}
          {calling === "customer" ? "جارٍ الاتصال..." : "اتصال بالعميل"}
        </button>

        {order.courierId && (
          <button
            onClick={() => onCall("courier")}
            disabled={calling !== null}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-white bg-gradient-to-r from-emerald-500 to-green-600 shadow-lg hover:scale-105 transition-all disabled:opacity-50"
          >
            {calling === "courier" ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Bike className="w-4 h-4" />
            )}
            {calling === "courier" ? "جارٍ الاتصال..." : "اتصال بالمندوب"}
          </button>
        )}
      </div>
    </div>
  );
}
