import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import {
  Package,
  MapPin,
  Send,
  MessageCircle,
  Bike,
  Loader2,
  CheckCircle2,
  Clock,
  Navigation,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  History,
  Phone,
  AlertTriangle,
  Lock,
  Banknote,
  CreditCard,
} from "lucide-react";
import { usePageMeta } from "../lib/usePageMeta";
import { LoginForm } from "../components/LoginForm";
import { startRinging } from "../lib/sound";
import { formatDateTime } from "../lib/utils";
import { orderByNearest } from "../lib/route";
import { PaginationBar } from "../components/PaginationBar";
import { usePagedOrders } from "../lib/usePagedOrders";
import { hasPhoneNumber, PHONE_BLOCKED_MESSAGE } from "../lib/phoneGuard";
import { supportWaLink } from "../lib/whatsapp";
import { CallTimer } from "../components/CallTimer";


export function CourierPortal() {
  usePageMeta("طلباتي | بيرجو", "تابع طلبات منطقتك وتواصل مع العملاء.");

  const user = useQuery(api.auth.loggedInUser);
  // فحص الحساب على الخادم: لو اتحذف من لوحة التحكم بيتقفل فوراً
  const account = useQuery(api.accountGuard.myAccount);
  // هل الحساب لسه مندوب فعلاً في صفحة المناديب؟ (بيتحدّث لحظياً)
  const activeCourier = useQuery(api.couriers.isActiveCourier);
  // الحساب المحذوف من لوحة التحكم: لسه مسجّل دخول لكن مبقاش مندوب
  // أو حسابه اتشال من صفحة المناديب — البوابة بتتقفل فوراً
  const accountRemoved =
    account?.state === "removed" ||
    (user !== null &&
      user !== undefined &&
      !user.isAdmin &&
      (user.role !== "courier" || activeCourier === false));
  const [pageSize, setPageSize] = useState(20);
  const {
    orders,
    hasMore,
    loadMore,
    loadingMore,
    isLoading: ordersLoading,
  } = usePagedOrders(pageSize);
  const dailySummary = useQuery(api.orders.myDailySummary);

  // الطلبات اللي لسه محتاجة قبول: إما "بانتظار مندوب" (عام في المنطقة)
  // أو "بانتظار قبول المندوب" (محوّل/مُسند لي تحديداً)
  const pendingCount =
    orders?.filter(
      (o) => o.status === "بانتظار مندوب" || o.status === "بانتظار قبول المندوب",
    ).length ?? 0;
  const totalOrders = orders?.length ?? 0;

  // معرف الطلب الجديد المعلّق للتمرير إليه وفتحه عند الضغط على الإشعار
  const [highlightOrderId, setHighlightOrderId] = useState<string | null>(null);

  // حالة طي قسم الطلبات المسلّمة
  const [deliveredOpen, setDeliveredOpen] = useState(true);

  // موقع المندوب الحالي — أساس ترتيب الطلبات بالأقرب
  const [myLocation, setMyLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [locating, setLocating] = useState(false);

  const locateMe = () => {
    if (!navigator.geolocation) {
      toast.error("متصفحك لا يدعم تحديد الموقع");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMyLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setLocating(false);
        toast.success("تم تحديد موقعك — الطلبات اترتبت بالأقرب ليك");
      },
      () => {
        setLocating(false);
        toast.error("تعذر تحديد موقعك — اسمح للمتصفح بالوصول للموقع");
      },
      { enableHighAccuracy: true },
    );
  };

  // إشعار فوري + رنين متكرر عند وصول طلب جديد معلّق في منطقة المندوب
  const prevPendingRef = useRef<number | null>(null);
  const stopRingRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (prevPendingRef.current === null) {
      prevPendingRef.current = pendingCount;
      return;
    }
    if (pendingCount > prevPendingRef.current) {
      // إيجاد أحدث طلب معلّق للتمرير إليه عند الضغط
      const newestPending = orders
        ?.filter((o) => o.status === "بانتظار مندوب")
        .sort((a, b) => b.createdAt - a.createdAt)[0];
      const newestId = newestPending?._id ?? null;

      toast.success("وصل طلب جديد في منطقتك!", {
        description: "اضغط هنا لفتح الطلب وقبوله",
        duration: 15000,
        action: {
          label: "فتح الطلب",
          onClick: () => {
            setHighlightOrderId(newestId);
            // إيقاف الرنين عند فتح الطلب
            stopRingRef.current?.();
            stopRingRef.current = null;
          },
        },
      });
      // بدء الرنين المتكرر
      stopRingRef.current = startRinging();
    }
    // عند قبول الطلب (نقص عدد المعلّق) يتوقف الرنين
    if (pendingCount < prevPendingRef.current && stopRingRef.current) {
      stopRingRef.current();
      stopRingRef.current = null;
    }
    prevPendingRef.current = pendingCount;
  }, [pendingCount, orders]);

  // إزالة التمييز تلقائياً عندما يُقبل الطلب (يتغير من "بانتظار مندوب")
  useEffect(() => {
    if (highlightOrderId && orders) {
      const highlighted = orders.find((o) => o._id === highlightOrderId);
      if (highlighted && highlighted.status !== "بانتظار مندوب") {
        setHighlightOrderId(null);
      }
    }
  }, [orders, highlightOrderId]);

  // إشعار + رنين للمندوب عندما يرد العميل "تمام، جاي"
  const prevRespondedRef = useRef<Record<string, number | undefined>>({});
  const initializedRef = useRef(false);
  useEffect(() => {
    if (!orders) return;
    orders.forEach((o) => {
      const prev = prevRespondedRef.current[o._id];
      // نتجاهل أول تحميل (لا نعرض إشعارات قديمة)
      if (initializedRef.current && o.customerRespondedAt && prev !== o.customerRespondedAt) {
        // رنين قصير للمندوب
        const stop = startRinging();
        setTimeout(() => stop(), 4000);
        toast.success("العميل رد: تمام، جاي", {
          description: `${o.customerName} في طريقه لاستلام الطلب`,
          duration: 10000,
        });
      }
      prevRespondedRef.current[o._id] = o.customerRespondedAt;
    });
    initializedRef.current = true;
  }, [orders]);

  // إشعار للمندوب عند إلغاء العميل للطلب
  const prevCancelledRef = useRef<Record<string, number | undefined>>({});
  const cancelledInitRef = useRef(false);
  useEffect(() => {
    if (!orders) return;
    orders.forEach((o) => {
      const prev = prevCancelledRef.current[o._id];
      if (
        cancelledInitRef.current &&
        o.status === "ملغي" &&
        o.cancelledAt &&
        prev !== o.cancelledAt
      ) {
        toast.error("تم إلغاء طلب من قبل العميل", {
          description: `${o.customerName} ألغى الطلب${o.cancelReason ? ` — السبب: ${o.cancelReason}` : ""}`,
          duration: 10000,
        });
      }
      prevCancelledRef.current[o._id] = o.cancelledAt;
    });
    cancelledInitRef.current = true;
  }, [orders]);

  // إشعار + رنين للمندوب عند تحويل طلب إليه من مندوب آخر
  // نكتشف الطلبات الجديدة المخصصة له (courierId === userId) التي ظهرت حديثاً
  const prevAssignedRef = useRef<Record<string, string | undefined>>({});
  const assignedInitRef = useRef(false);
  useEffect(() => {
    if (!orders || !user) return;
    orders.forEach((o) => {
      // الطلب المخصص لي فقط (مش المعلّق في المنطقة)
      if (o.courierId !== user._id) return;
      const prev = prevAssignedRef.current[o._id];
      // نتجاهل أول تحميل
      if (assignedInitRef.current && prev === undefined) {
        // طلب جديد أُسند لي الآن (تحويل أو قبول)
        const stop = startRinging();
        setTimeout(() => stop(), 6000);
        const isAwaitingAcceptance = o.status === "بانتظار قبول المندوب";
        toast.success(
          isAwaitingAcceptance
            ? "تم تحويل طلب إليك — بانتظار قبولك"
            : "تم إسناد طلب جديد إليك",
          {
            description: isAwaitingAcceptance
              ? `${o.customerName} — ${o.items}. اضغط "قبول الطلب المحوّل إليك" لبدء التوصيل.`
              : `${o.customerName} — ${o.items}`,
            duration: 15000,
          },
        );
      }
      prevAssignedRef.current[o._id] = o.courierId;
    });
    assignedInitRef.current = true;
  }, [orders, user]);

  // تنظيف الرنين عند مغادرة الصفحة
  useEffect(() => {
    return () => {
      stopRingRef.current?.();
    };
  }, []);

  if (
    user === undefined ||
    account === undefined ||
    (user && !user.isAdmin && activeCourier === undefined)
  ) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (user === null || accountRemoved) {
    return (
      <div className="min-h-[80vh] bg-gradient-to-b from-blue-50 to-white flex items-center justify-center py-16">
        <div className="w-full max-w-md px-4">
          <div className="text-center mb-8">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-600/30">
              <Bike className="w-8 h-8" />
            </div>
            <h1 className="mt-5 text-3xl font-extrabold text-slate-900">
              بوابة المندوب
            </h1>
            <p className="mt-2 text-slate-600">
              سجّل الدخول لعرض طلبات منطقتك
            </p>
          </div>
          {accountRemoved && (
            <div className="mb-4 rounded-xl border-2 border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800 text-center">
              حسابك غير مسجّل في قائمة المناديب — تواصل مع إدارة بيرجو
            </div>
          )}
          <LoginForm />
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
              مرحباً، {user?.name ?? "مندوبنا"}
            </h1>
            {pendingCount > 0 && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-red-500 text-white text-sm font-bold shadow-lg">
                {pendingCount} طلب جديد
              </span>
            )}
          </div>
          <p className="mt-2 text-blue-100">
            هذه طلبات منطقتك — تواصل مع العملاء وحدّث حالة كل طلب.
          </p>
        </div>
      </section>

      <section className="bg-slate-50 py-12 min-h-[60vh]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* تحذير إلزامي لكل مندوب — أعلى الصفحة عشان يبان قبل أي طلب */}
          <div className="mb-6 rounded-2xl border-2 border-red-500 bg-red-50 p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="shrink-0 w-11 h-11 rounded-xl bg-red-600 text-white flex items-center justify-center shadow-md shadow-red-600/30">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-red-800">
                  تحذير هام — اقرأه قبل أي طلب
                </h2>
                <p className="mt-2 text-sm sm:text-base font-bold leading-7 text-red-700">
                  ممنوع منعاً باتاً إعطاء رقمك الشخصي لأي عميل، أو التحويل عليه أي
                  فلوس مهما كانت الظروف — لأنك بكده هتعرّض نفسك لمشكلة كبيرة جداً.
                </p>
              </div>
            </div>
          </div>

          {/* ملخص اليوم للمندوب — مشاويره وتحصيلاته وصافيه */}
          <DailySummaryCard summary={dailySummary} />

          {/* قسم الطلبات التي لم يتم قبولها — تظهر في الأعلى بشكل بارز */}
          <div className="mb-8">
            <div className="flex items-center gap-2 mb-4">
              <Clock className="w-6 h-6 text-amber-600" />
              <h2 className="text-2xl font-bold text-slate-900">
                طلبات لم يتم قبولها
              </h2>
              <span className="text-sm font-semibold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full">
                {pendingCount}
              </span>
            </div>

            {pendingCount === 0 ? (
              <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
                <Clock className="w-12 h-12 text-slate-300 mx-auto" />
                <h3 className="mt-4 text-xl font-bold text-slate-900">
                  لا توجد طلبات بانتظار القبول
                </h3>
                <p className="mt-2 text-slate-600">
                  ستظهر هنا الطلبات الجديدة في منطقتك فور وصولها.
                </p>
              </div>
            ) : (
              <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-5">
                <p className="text-sm text-amber-700 mb-4">
                  اضغط على "قبول الأوردر الجديد" لقبول الطلب — أول مندوب يقبل يحصل عليه.
                </p>
                <div className="space-y-3">
                  {orders
                    ?.filter(
                      (o) =>
                        o.status === "بانتظار مندوب" ||
                        o.status === "بانتظار قبول المندوب",
                    )
                    .map((o) => (
                      <CourierOrderCard
                        key={o._id}
                        order={o}
                        highlight={highlightOrderId === o._id}
                      />
                    ))}
                </div>
              </div>
            )}
          </div>

          {orders === undefined ? (
            <div className="space-y-4">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="animate-pulse h-28 bg-slate-200 rounded-2xl" />
              ))}
            </div>
          ) : (
            <>
              {/* الطلبات الجارية — تظهر في الأعلى بشكل بارز */}
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <Package className="w-6 h-6 text-blue-600" />
                  الطلبات الجارية
                  <span className="text-sm font-semibold text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full">
                    {orders.filter((o) => o.status !== "تم التسليم" && o.status !== "بانتظار مندوب" && o.status !== "بانتظار قبول المندوب").length}
                  </span>
                </h2>

                {/* ترتيب المشوار بالأقرب — يبدأ من موقع المندوب الحالي */}
                {orders.filter((o) => o.status !== "تم التسليم" && o.status !== "بانتظار مندوب" && o.status !== "بانتظار قبول المندوب").length > 0 && (
                  <div className="mb-5 rounded-2xl border-2 border-indigo-200 bg-gradient-to-l from-indigo-50 to-blue-50 p-5">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-11 h-11 shrink-0 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-lg shadow-indigo-600/30">
                          <Navigation className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-extrabold text-indigo-900">
                            ترتيب المشوار بالأقرب
                          </h3>
                          <p className="text-sm text-indigo-700 mt-0.5">
                            {myLocation
                              ? "الطلبات مرقّمة من الأقرب لموقعك — سلّم بالترتيب"
                              : "حدّد موقعك الحالي عشان نرتّب الطلبات من الأقرب ليك"}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={locateMe}
                        disabled={locating}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 shadow-lg shadow-indigo-600/30 hover:scale-105 transition-all disabled:opacity-50 shrink-0"
                      >
                        {locating ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <MapPin className="w-4 h-4" />
                        )}
                        {locating
                          ? "جارٍ التحديد..."
                          : myLocation
                            ? "تحديث موقعي"
                            : "حدّد موقعي"}
                      </button>
                    </div>

                    <div className="mt-4 space-y-2">
                      {orderByNearest(
                        orders.filter(
                          (o) =>
                            o.status !== "تم التسليم" &&
                            o.status !== "بانتظار مندوب" &&
                            o.status !== "بانتظار قبول المندوب",
                        ),
                        myLocation,
                      ).map(({ order: o, rank, distanceFromPrev }) => (
                        <div
                          key={o._id}
                          className="flex items-center gap-3 bg-white rounded-xl border border-indigo-100 px-3 py-2.5"
                        >
                          <div className="w-8 h-8 shrink-0 rounded-full bg-indigo-600 text-white text-sm font-extrabold flex items-center justify-center">
                            {rank > 0 ? rank : "—"}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-bold text-slate-900 truncate">
                              {o.customerName} · {o.area}
                            </div>
                            <div className="text-xs text-slate-500 truncate">
                              {o.items}
                            </div>
                          </div>
                          {rank > 0 && (
                            <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-1 rounded-full shrink-0">
                              {distanceFromPrev < 1
                                ? `${Math.round(distanceFromPrev * 1000)} م`
                                : `${distanceFromPrev.toFixed(1)} كم`}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {orders.filter((o) => o.status !== "تم التسليم" && o.status !== "بانتظار مندوب" && o.status !== "بانتظار قبول المندوب").length === 0 ? (
                  <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
                    <Bike className="w-12 h-12 text-slate-300 mx-auto" />
                    <h3 className="mt-4 text-xl font-bold text-slate-900">
                      لا توجد طلبات جارية
                    </h3>
                    <p className="mt-2 text-slate-600">
                      ستظهر هنا طلباتك الجارية بعد قبولها.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {orderByNearest(
                      orders.filter(
                        (o) =>
                          o.status !== "تم التسليم" &&
                          o.status !== "بانتظار مندوب" &&
                          o.status !== "بانتظار قبول المندوب",
                      ),
                      myLocation,
                    ).map(({ order: o, rank }) => (
                      <CourierOrderCard
                        key={o._id}
                        order={o}
                        stopNumber={rank}
                        highlight={highlightOrderId === o._id}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* الطلبات المسلّمة — تظهر تحت في قسم قابل للطي */}
              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <button
                  onClick={() => setDeliveredOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-5 py-4 hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <History className="w-5 h-5 text-green-600" />
                    <span className="text-lg font-bold text-slate-900">
                      الطلبات المسلّمة
                    </span>
                    <span className="text-sm font-semibold text-green-700 bg-green-50 px-2.5 py-0.5 rounded-full">
                      {orders.filter((o) => o.status === "تم التسليم").length}
                    </span>
                  </div>
                  {deliveredOpen ? (
                    <ChevronUp className="w-5 h-5 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-slate-400" />
                  )}
                </button>

                {deliveredOpen && (
                  <div className="border-t border-slate-100 p-5 space-y-4">
                    {orders.filter((o) => o.status === "تم التسليم").length ===
                    0 ? (
                      <div className="text-center py-10">
                        <CheckCircle2 className="w-10 h-10 text-slate-300 mx-auto" />
                        <p className="mt-3 text-slate-500">
                          لا توجد طلبات مسلّمة بعد
                        </p>
                      </div>
                    ) : (
                      orders
                        .filter((o) => o.status === "تم التسليم")
                        .map((o) => (
                          <CourierOrderCard
                            key={o._id}
                            order={o}
                            highlight={highlightOrderId === o._id}
                          />
                        ))
                    )}
                    <PaginationBar
                      count={orders.length}
                      hasMore={hasMore}
                      loadingMore={loadingMore}
                      onLoadMore={loadMore}
                      pageSize={pageSize}
                      onPageSizeChange={setPageSize}
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

// بطاقة ملخص اليوم للمندوب: عدد المشاوير + التحصيل + خصم التوصيل + الصافي
function DailySummaryCard({ summary }: { summary: any }) {
  if (summary === undefined) {
    return (
      <div className="mb-8 grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="animate-pulse h-28 bg-slate-200 rounded-2xl" />
        ))}
      </div>
    );
  }

  if (summary === null) return null;

  return (
    <div className="mb-8 bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
      <div className="flex items-center gap-3 mb-5">
        <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-lg shadow-amber-600/20">
          <History className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900">ملخص اليوم</h2>
          <p className="text-sm text-slate-500">
            مشاويرك وتحصيلاتك وصافيك بعد خصم ثمن التوصيل (اليوم فقط)
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-100 p-4">
          <div className="text-xs font-medium text-blue-600 uppercase">
            عدد المشاوير
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900">
            {summary.trips}
          </div>
        </div>
        <div className="rounded-xl bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-100 p-4">
          <div className="text-xs font-medium text-emerald-600 uppercase">
            إجمالي التحصيل
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900">
            {summary.collected.toLocaleString("ar-EG")} ج.م
          </div>
        </div>
        <div className="rounded-xl bg-gradient-to-br from-red-50 to-rose-50 border border-red-100 p-4">
          <div className="text-xs font-medium text-red-600 uppercase">
            خصم التوصيل ({summary.deliveryFee} ج.م × {summary.trips})
          </div>
          <div className="mt-2 text-3xl font-extrabold text-red-600">
            − {summary.deliveryTotal.toLocaleString("ar-EG")} ج.م
          </div>
        </div>
        <div className="rounded-xl bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-100 p-4">
          <div className="text-xs font-medium text-amber-600 uppercase">
            الصافي المستحق
          </div>
          <div
            className={`mt-2 text-3xl font-extrabold ${
              summary.net >= 0 ? "text-emerald-700" : "text-red-600"
            }`}
          >
            {summary.net.toLocaleString("ar-EG")} ج.م
          </div>
        </div>
      </div>

      {/* تفصيل الفلوس اللي معاك: كاش و تحويل */}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-xl bg-gradient-to-br from-emerald-600 to-green-700 text-white p-5 shadow-lg shadow-emerald-600/20">
          <div className="flex items-center gap-2 text-emerald-50 text-sm font-semibold">
            <Banknote className="w-5 h-5" />
            كاش معاك
          </div>
          <div className="mt-2 text-3xl font-extrabold">
            {(summary.cash ?? 0).toLocaleString("ar-EG")} ج.م
          </div>
          <div className="mt-1 text-xs text-emerald-100">
            {summary.cashCount ?? 0} طلب دفع كاش
          </div>
        </div>
        <div className="rounded-xl bg-gradient-to-br from-indigo-600 to-blue-700 text-white p-5 shadow-lg shadow-indigo-600/20">
          <div className="flex items-center gap-2 text-indigo-50 text-sm font-semibold">
            <CreditCard className="w-5 h-5" />
            تحويلات معاك
          </div>
          <div className="mt-2 text-3xl font-extrabold">
            {(summary.transfer ?? 0).toLocaleString("ar-EG")} ج.م
          </div>
          <div className="mt-1 text-xs text-indigo-100">
            {summary.transferCount ?? 0} طلب دفع تحويل
          </div>
        </div>
      </div>
    </div>
  );
}

function CourierOrderCard({
  order,
  highlight,
  stopNumber,
}: {
  order: any;
  highlight?: boolean;
  stopNumber?: number;
}) {
  const [open, setOpen] = useState(false);
  // رسائل الشات بتتحمّل بس لما المحادثة تتفتح — بدل اشتراك مفتوح لكل كارت طلب
  const messages = useQuery(
    api.messages.listByOrder,
    open ? { orderId: order._id } : "skip",
  );
  const send = useMutation(api.messages.send);
  const updateStatus = useMutation(api.orders.updateStatus);
  const acceptOrder = useMutation(api.orders.acceptOrder);
  const startDelivery = useMutation(api.orders.startDelivery);
  const arrivedAtLocation = useMutation(api.orders.arrivedAtLocation);
  const confirmDelivery = useMutation(api.orders.confirmDelivery);
  const startCall = useAction(api.twilio.startCall);
  // فحص حماية الرصيد قبل أي مكالمة — بيتحدّث لوحده
  const guard = useQuery(api.callGuard.check, { orderId: order._id });
  // مفتاح المكالمات العام — لو الإدارة قافلة المكالمات بيظهر سبب الإيقاف
  const callSwitch = useQuery(api.callSwitch.status);
  const callSupport = useAction(api.support.callSupport);

  const [text, setText] = useState("");
  // نافذة طريقة الدفع عند التسليم
  const [payOpen, setPayOpen] = useState(false);
  const [payMethod, setPayMethod] = useState<"كاش" | "تحويل">("كاش");
  const [payAmount, setPayAmount] = useState("");
  const [savingPay, setSavingPay] = useState(false);
  const [calling, setCalling] = useState(false);
  const [callingSupport, setCallingSupport] = useState(false);
  // نافذة تنبيه: رقم المندوب فيه مشكلة عند شركة الاتصالات
  const [phoneIssueOpen, setPhoneIssueOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages?.length]);

  // عند الضغط على الإشعار: فتح الطلب والتمرير إليه وتمييزه
  useEffect(() => {
    if (highlight) {
      setOpen(true);
      // تمرير بعد تأخير بسيط لضمان اكتمال الرندر
      setTimeout(() => {
        cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 150);
    }
  }, [highlight]);

  const onSend = async () => {
    if (!text.trim()) return;
    if (hasPhoneNumber(text)) {
      toast.error(PHONE_BLOCKED_MESSAGE, { duration: 7000 });
      return;
    }
    try {
      await send({ orderId: order._id, text });
      setText("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    }
  };

  const changeStatus = async (status: string) => {
    try {
      await updateStatus({ id: order._id, status });
      toast.success("تم تحديث حالة الطلب");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    }
  };

  const onAccept = async () => {
    try {
      await acceptOrder({ id: order._id });
      toast.success("تم قبول الأوردر — جاري التوصيل للعميل");
      toast.error("تحذير هام: ممنوع منعاً باتاً طلب رقم العميل", {
        duration: 10000,
        description: "التواصل مع العميل يتم عبر النظام فقط",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    }
  };

  const onStartDelivery = async () => {
    try {
      await startDelivery({ id: order._id });
      toast.success("بدأت التوصيل — جاري التوصيل للعميل");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    }
  };

  const onArrived = async () => {
    try {
      await arrivedAtLocation({ id: order._id });
      toast.success("تم إشعار العميل بوصولك");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    }
  };

  const onConfirmDelivery = async () => {
    // لازم المندوب يكون سجّل وصوله عند العميل الأول
    if (order.status !== "وصل المندوب") {
      toast.error("يجب عليك التسليم للعميل أولا", {
        description:
          "اضغط زر (وصلت عند العميل) بعد ما توصل فعلاً، وبعدها سجّل التسليم.",
        duration: 8000,
      });
      return;
    }
    // التسليم لازم يكون في نفس يوم الطلب
    if (isFromPreviousDay) {
      toast.error("لا يمكن تسجيل التسليم — الطلب من يوم سابق", {
        description:
          "التسليم لازم يكون في نفس يوم الطلب عشان الحسابات تطلع مظبوطة. تواصل مع الإدارة.",
        duration: 9000,
      });
      return;
    }
    try {
      await confirmDelivery({ id: order._id });
      toast.success("تم تسليم الطرد للعميل بنجاح");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    }
  };

  // فتح نافذة طريقة الدفع بعد التأكد من صحة التسليم
  const openPayment = () => {
    if (order.status !== "وصل المندوب") {
      toast.error("يجب عليك التسليم للعميل أولا", {
        description:
          "اضغط زر (وصلت عند العميل) بعد ما توصل فعلاً، وبعدها سجّل التسليم.",
        duration: 8000,
      });
      return;
    }
    if (isFromPreviousDay) {
      toast.error("لا يمكن تسجيل التسليم — الطلب من يوم سابق", {
        description:
          "التسليم لازم يكون في نفس يوم الطلب عشان الحسابات تطلع مظبوطة. تواصل مع الإدارة.",
        duration: 9000,
      });
      return;
    }
    setPayMethod("كاش");
    setPayAmount(String(order.total));
    setPayOpen(true);
  };

  // حفظ التسليم مع طريقة الدفع والمبلغ
  const savePayment = async () => {
    const amount = Number(payAmount);
    if (!payAmount.trim() || isNaN(amount) || amount < 0) {
      toast.error("اكتب المبلغ المدفوع صح");
      return;
    }
    if (amount > order.total) {
      toast.error("المبلغ أكبر من إجمالي الطلب", {
        description: `إجمالي الطلب ${order.total.toLocaleString("ar-EG")} ج.م`,
      });
      return;
    }
    setSavingPay(true);
    try {
      await confirmDelivery({
        id: order._id,
        paymentMethod: payMethod,
        cashAmount: payMethod === "كاش" ? amount : undefined,
        transferAmount: payMethod === "تحويل" ? amount : undefined,
      });
      toast.success("تم تسليم الطرد للعميل بنجاح", {
        description: `${payMethod} — ${amount.toLocaleString("ar-EG")} ج.م`,
      });
      setPayOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    } finally {
      setSavingPay(false);
    }
  };

  const onCall = async () => {
    // الاتصال مسموح بس بعد تعليم «وصلت عند العميل» — توفيراً لرصيد المكالمات
    if (order.status !== "وصل المندوب") {
      toast.error(
        "لازم توصل عند لوكيشن العميل الأول عشان تقدر تتصل بيه — دوس «وصلت عند العميل» وبعدها اتصل",
        { duration: 7000 },
      );
      return;
    }
    // حماية الرصيد: كل عميل أقصى عدد مكالمات في اليوم (بيحدده الأدمن)
    if (guard && !guard.allowed) {
      if (guard.reason === "callsOff") {
        toast.error(guard.message ?? "المكالمات متوقفة مؤقتاً من الإدارة", {
          duration: 9000,
        });
      } else if (guard.reason === "customerLimit") {
        toast.error(
          `خلي بالك: كل عميل أخرك تتصل بيه ${guard.limit} مرات في اليوم بس — حافظ على رصيدك. اتصلت بالعميل ده ${guard.used} مرات النهاردة.`,
          { duration: 8000 },
        );
      } else if (guard.reason === "blocked") {
        toast.error("مكالماتك موقوفة من الإدارة — كلّم الإدارة لتفعيلها تاني");
      } else {
        toast.error("غير مسموح ببدء المكالمة دلوقتي");
      }
      return;
    }
    setCalling(true);
    try {
      await startCall({ orderId: order._id });
      toast.success("جارٍ الاتصال بالعميل — سيرن هاتفك الآن");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "تعذر بدء المكالمة";
      // لو شركة المحمول رافضة المكالمة: بنقول للمندوب إن رقمه فيه مشكلة
      // في الاتصال الدولي ويغيّره ويبعته للإدارة — من غير أي إشعارات زيادة.
      if (msg.includes("شركة المحمول") || msg.includes("21216")) {
        setPhoneIssueOpen(true);
      } else {
        toast.error(msg);
      }
    } finally {
      setCalling(false);
    }
  };

  // التواصل مع الدعم بقى عبر واتساب — بيفتح محادثة جاهزة برسالة فيها بيانات الطلب
  const onContactSupport = () => {
    const message = `مرحباً، محتاج مساعدة بخصوص طلب متأخر\nرقم الطلب: ${order._id}\nالمنطقة: ${order.area}\nالحالة: ${order.status}`;
    window.open(supportWaLink(message), "_blank", "noopener,noreferrer");
  };

  // هل مرّت 60 دقيقة على الطلب بدون تسليم؟
  const isLate =
    order.status !== "تم التسليم" &&
    order.status !== "ملغي" &&
    Date.now() - order.createdAt > 60 * 60 * 1000;

  // هل الطلب من يوم سابق؟ (بنقارن تاريخ اليوم بتوقيت مصر)
  const dayKey = (ms: number) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(ms));
  const isFromPreviousDay = dayKey(order.createdAt) !== dayKey(Date.now());

  const statusColor =
    order.status === "تم التسليم"
      ? "bg-green-100 text-green-800"
      : order.status === "وصل المندوب"
        ? "bg-purple-100 text-purple-800"
        : order.status === "جاري التوصيل"
          ? "bg-blue-100 text-blue-800"
          : order.status === "تم التجهيز"
            ? "bg-cyan-100 text-cyan-800"
            : order.status === "قيد التنفيذ"
              ? "bg-blue-100 text-blue-800"
              : order.status === "بانتظار مندوب"
                ? "bg-amber-100 text-amber-800"
                : order.status === "بانتظار قبول المندوب"
                  ? "bg-orange-100 text-orange-800"
                  : "bg-slate-100 text-slate-600";

  return (
    <div
      ref={cardRef}
      className={`bg-white rounded-2xl border shadow-sm overflow-hidden transition-all ${
        highlight
          ? "border-blue-500 ring-4 ring-blue-200"
          : "border-slate-200"
      }`}
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center">
                <Package className="w-6 h-6 text-blue-600" />
              </div>
              {stopNumber !== undefined && stopNumber > 0 && (
                <span className="absolute -top-2 -start-2 w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-extrabold flex items-center justify-center shadow-md">
                  {stopNumber}
                </span>
              )}
            </div>
            <div>
              <div className="font-bold text-slate-900">{order.items}</div>
              <div className="text-sm text-slate-500 mt-1">
                {order.area} · {order.total.toLocaleString("ar-EG")} ج.م
              </div>
              <div className="text-sm text-slate-500 mt-0.5">
                العميل: {order.customerName}
              </div>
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

        {/* تنبيه: الطلب من يوم سابق — التسليم لازم يكون في نفس يوم الطلب */}
        {isFromPreviousDay &&
          order.status !== "تم التسليم" &&
          order.status !== "ملغي" && (
            <div className="mt-3 flex items-center gap-2 text-sm text-amber-900 bg-amber-50 border-2 border-amber-300 rounded-lg px-3 py-2.5">
              <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600" />
              <span className="font-bold">
                هذا الطلب من يوم سابق — لا يمكن تسجيل التسليم. تواصل مع الإدارة.
              </span>
            </div>
          )}

        {/* تحذير هام للمندوب بعد استلام الأوردر — ممنوع طلب رقم العميل */}
        {order.status !== "بانتظار مندوب" &&
          order.status !== "تم التسليم" &&
          order.status !== "ملغي" && (
            <div className="mt-3 flex items-center gap-2 text-sm text-red-800 bg-red-50 border-2 border-red-300 rounded-lg px-3 py-2.5">
              <AlertTriangle className="w-5 h-5 shrink-0 text-red-600" />
              <span className="font-bold">
                تحذير هام: ممنوع منعاً باتاً طلب رقم العميل — التواصل عبر النظام فقط
              </span>
            </div>
          )}

        {order.customerRespondedAt && (
          <div className="mt-3 flex items-center gap-2 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="font-semibold">
              العميل رد: تمام، جاي — في طريقه لاستلام الطلب
            </span>
            <span className="text-xs text-emerald-600 ms-auto">
              {formatDateTime(order.customerRespondedAt)}
            </span>
          </div>
        )}

        {/* رد العميل "تمام، جاي" — يظهر بشكل دائم حتى التسليم */}
        {order.customerRespondedAt && order.status !== "تم التسليم" && (
          <div className="mt-3 flex items-center gap-2 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span className="font-semibold">
              العميل رد: تمام، جاي — في طريقه لاستلام الطلب
            </span>
            <span className="text-xs text-emerald-600 ms-auto shrink-0">
              {formatDateTime(order.customerRespondedAt)}
            </span>
          </div>
        )}

        {order.location && (
          <div className="mt-3 flex items-center justify-between gap-2 text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <MapPin className="w-4 h-4 shrink-0" />
              <span dir="ltr" className="truncate">
                {order.location}
              </span>
            </div>
            {order.locationLat && order.locationLng ? (
              <a
                href={`https://www.google.com/maps?q=${order.locationLat},${order.locationLng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-semibold hover:bg-green-700 transition-colors shrink-0"
              >
                <Navigation className="w-3.5 h-3.5" />
                فتح الموقع
              </a>
            ) : null}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            onClick={() => setOpen((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            المحادثة
          </button>

          {(order.status === "بانتظار مندوب" ||
            order.status === "بانتظار قبول المندوب") && (
            <button
              onClick={onAccept}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-bold text-white bg-gradient-to-r from-cyan-600 to-blue-600 shadow-lg shadow-cyan-600/30 hover:scale-105 transition-all animate-pulse"
            >
              <CheckCircle2 className="w-5 h-5" />
              {order.status === "بانتظار قبول المندوب"
                ? "قبول الطلب المحوّل إليك"
                : "قبول الأوردر الجديد"}
            </button>
          )}

          {order.status === "تم التجهيز" && (
            <button
              onClick={onStartDelivery}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors"
            >
              <Navigation className="w-4 h-4" />
              بدء التوصيل
            </button>
          )}

          {order.status === "جاري التوصيل" && (
            <button
              onClick={onArrived}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-white bg-purple-600 hover:bg-purple-700 transition-colors"
            >
              <MapPin className="w-4 h-4" />
              وصلت عند العميل
            </button>
          )}

          {/* زر الاتصال بالدعم — يظهر بعد مرور ساعة على الطلب بدون تسليم */}
          {isLate && (
            <button
              onClick={onContactSupport}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-white bg-gradient-to-r from-emerald-500 to-green-600 shadow-lg shadow-emerald-600/30 hover:scale-105 transition-all"
            >
              <MessageCircle className="w-4 h-4" />
              التواصل مع الدعم
            </button>
          )}

          {/* عدّاد مدة المكالمة — بيظهر طول ما فيه مكالمة جارية على الطلب */}
          <CallTimer orderId={order._id} />

          {/* زر الاتصال — بيشتغل بس بعد ما المندوب يعلّم إنه وصل عند العميل */}
          {order.status !== "تم التسليم" && order.status !== "ملغي" && (
            <div className="flex flex-col items-stretch gap-1">
              <button
                onClick={onCall}
                disabled={calling}
                className={
                  order.status === "وصل المندوب"
                    ? "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg font-semibold text-white bg-gradient-to-r from-emerald-500 to-green-600 shadow-lg shadow-emerald-600/30 hover:scale-105 transition-all disabled:opacity-50"
                    : "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg font-semibold text-slate-500 bg-slate-100 border border-slate-200 hover:bg-slate-200 transition-all disabled:opacity-50"
                }
              >
                {calling ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Phone className="w-4 h-4" />
                )}
                {calling ? "جارٍ الاتصال..." : "اتصال بالعميل"}
              </button>
              {order.status !== "وصل المندوب" && (
                <span className="text-xs text-amber-700 text-center">
                  لازم توصل عند لوكيشن العميل الأول — دوس «وصلت عند العميل»
                  وبعدها تقدر تتصل بيه
                </span>
              )}
              {order.status === "وصل المندوب" && callSwitch?.closed && (
                <span className="text-xs text-rose-700 text-center font-semibold leading-relaxed">
                  {callSwitch.message}
                </span>
              )}
              {order.status === "وصل المندوب" && guard && (
                <span
                  className={
                    guard.allowed
                      ? "text-xs text-slate-500 text-center"
                      : "text-xs text-red-600 text-center font-semibold"
                  }
                >
                  {guard.allowed
                    ? `مكالماتك للعميل ده النهاردة: ${guard.used} من ${guard.limit} — فاضل ${guard.remaining}`
                    : guard.reason === "callsOff"
                      ? (guard.message ?? "المكالمات متوقفة مؤقتاً من الإدارة")
                      : guard.reason === "customerLimit"
                        ? `خلي بالك: كل عميل أخرك تتصل بيه ${guard.limit} مرات في اليوم بس — حافظ على رصيدك`
                        : "مكالماتك موقوفة من الإدارة"}
                </span>
              )}
            </div>
          )}

          {/* تنبيه: رقم المندوب فيه مشكلة عند شركة الاتصالات */}
          {phoneIssueOpen && (
            <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
              <div
                className="absolute inset-0 bg-black/60"
                onClick={() => setPhoneIssueOpen(false)}
              />
              <div className="relative z-10 w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
                <div className="bg-gradient-to-l from-rose-600 to-red-700 px-6 py-5 flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-white/20 text-white flex items-center justify-center">
                    <AlertTriangle className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-extrabold text-white">
                      رقمك فيه مشكلة
                    </h3>
                    <p className="text-xs text-rose-100">
                      المكالمة العادية مش هتشتغل من رقمك
                    </p>
                  </div>
                </div>

                <div className="p-6 space-y-4">
                  <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-900 leading-relaxed">
                    رقمك فيه مشكلة في الاتصال الدولي من شركة الاتصالات، وعشان كده
                    المكالمات مش بتوصلك ولا بتوصل منك.
                    <span className="font-bold"> لازم تغيّر رقمك.</span>
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-700">
                    <p className="font-semibold text-slate-900 mb-1">
                      إيه اللي تعمله؟
                    </p>
                    <ol className="list-decimal list-inside space-y-1">
                      <li>غيّر رقمك من شركة الاتصالات.</li>
                      <li>ابعت الرقم الجديد للإدارة.</li>
                      <li>الإدارة هتحدّثه لك وتقدر تتصل عادي.</li>
                    </ol>
                  </div>

                  <p className="text-xs text-slate-500">
                    تم إرسال تنبيه للإدارة إن رقمك محتاج تغيير.
                  </p>

                  <button
                    onClick={() => setPhoneIssueOpen(false)}
                    className="w-full px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-slate-700 to-slate-900 shadow-lg hover:scale-[1.02] transition-all"
                  >
                    تمام، فهمت
                  </button>
                </div>
              </div>
            </div>
          )}

          {order.status === "وصل المندوب" && !isFromPreviousDay && (
            <button
              onClick={openPayment}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-white bg-green-600 hover:bg-green-700 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              سلمت الطرد للعميل
            </button>
          )}

          {/* الطلب من يوم سابق — التسليم مقفول عشان الحسابات */}
          {order.status === "وصل المندوب" && isFromPreviousDay && (
            <button
              onClick={openPayment}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-slate-500 bg-slate-100 border-2 border-dashed border-slate-300 hover:bg-slate-200 transition-colors"
              title="الطلب من يوم سابق — التسليم لازم يكون في نفس يوم الطلب"
            >
              <Lock className="w-4 h-4" />
              التسليم مقفول (طلب من يوم سابق)
            </button>
          )}

          {/* زر التسليم ظاهر دايماً — لو المندوب لسه مسجلش وصوله يطلعله تنبيه */}
          {order.status !== "وصل المندوب" &&
            order.status !== "تم التسليم" &&
            order.status !== "ملغي" &&
            order.status !== "بانتظار مندوب" &&
            order.status !== "بانتظار قبول المندوب" && (
              <button
                onClick={openPayment}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-slate-500 bg-slate-100 border-2 border-dashed border-slate-300 hover:bg-slate-200 transition-colors"
                title="لازم تسجل وصولك عند العميل الأول"
              >
                <Lock className="w-4 h-4" />
                تم التسليم للعميل
              </button>
            )}
        </div>

        {/* طريقة الدفع المسجّلة للطلب المسلّم */}
        {order.status === "تم التسليم" && order.paymentMethod && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
              <Banknote className="w-4 h-4" />
              كاش: {(order.cashAmount ?? 0).toLocaleString("ar-EG")} ج.م
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold">
              <CreditCard className="w-4 h-4" />
              تحويل: {(order.transferAmount ?? 0).toLocaleString("ar-EG")} ج.م
            </span>
          </div>
        )}

        {/* نافذة طريقة الدفع عند التسليم */}
        {payOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
            <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-6">
              <h3 className="text-xl font-extrabold text-slate-900">
                العميل دفع إزاي؟
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                إجمالي الطلب {order.total.toLocaleString("ar-EG")} ج.م
              </p>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  onClick={() => {
                    setPayMethod("كاش");
                    setPayAmount(String(order.total));
                  }}
                  className={`flex flex-col items-center gap-2 rounded-xl border-2 px-4 py-4 font-bold transition-all ${
                    payMethod === "كاش"
                      ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Banknote className="w-6 h-6" />
                  كاش
                </button>
                <button
                  onClick={() => {
                    setPayMethod("تحويل");
                    setPayAmount(String(order.total));
                  }}
                  className={`flex flex-col items-center gap-2 rounded-xl border-2 px-4 py-4 font-bold transition-all ${
                    payMethod === "تحويل"
                      ? "border-indigo-600 bg-indigo-50 text-indigo-800"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <CreditCard className="w-6 h-6" />
                  تحويل
                </button>
              </div>

              <label className="block mt-5 text-sm font-semibold text-slate-700">
                {payMethod === "تحويل" ? "مبلغ التحويل" : "المبلغ المدفوع كاش"}
              </label>
              <input
                type="number"
                inputMode="decimal"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="mt-2 w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none font-bold text-lg"
              />
              <p className="mt-2 text-xs text-slate-500">
                الباقي{" "}
                {Math.max(
                  0,
                  order.total - (Number(payAmount) || 0),
                ).toLocaleString("ar-EG")}{" "}
                ج.م هيتحسب {payMethod === "تحويل" ? "كاش" : "تحويل"}.
              </p>

              <div className="mt-6 flex gap-3">
                <button
                  onClick={savePayment}
                  disabled={savingPay}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg font-bold text-white bg-gradient-to-r from-emerald-600 to-green-600 shadow-lg hover:scale-[1.02] transition-all disabled:opacity-50"
                >
                  {savingPay ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5" />
                  )}
                  تأكيد التسليم
                </button>
                <button
                  onClick={() => setPayOpen(false)}
                  className="px-5 py-3 rounded-lg font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {open && (
        <div className="border-t border-slate-100 p-5">
          <div className="max-h-64 overflow-y-auto space-y-3 mb-4">
            {messages?.map((m) => (
              <div
                key={m._id}
                className={`flex ${m.senderRole === "courier" ? "justify-start" : "justify-end"}`}
              >
                <div
                  className={`max-w-[75%] rounded-2xl px-4 py-2 text-sm ${
                    m.senderRole === "courier"
                      ? "bg-blue-600 text-white rounded-tr-sm"
                      : "bg-slate-100 text-slate-800 rounded-tl-sm"
                  }`}
                >
                  <div className="text-xs opacity-70 mb-1">
                    {m.senderRole === "customer"
                      ? "عميل بيرجو"
                      : m.senderRole === "admin"
                        ? "إدارة بيرجو"
                        : m.senderName}
                  </div>
                  {m.text}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
          <div className="flex gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onSend()}
              placeholder="اكتب ردك..."
              className="flex-1 px-4 py-2.5 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
            />
            <button
              onClick={onSend}
              className="px-4 py-2.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
