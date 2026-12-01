import { useState, useEffect, useRef, useMemo } from "react";
import { motion } from "framer-motion";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import {
  Package,
  MapPin,
  Send,
  ShoppingCart,
  MessageCircle,
  Navigation,
  Plus,
  Minus,
  Trash2,
  Loader2,
  CheckCircle2,
  BellOff,
  Phone,
  ShieldAlert,
  BadgePercent,
  Clock,
  Settings,
  AlertTriangle,
} from "lucide-react";
import { usePageMeta } from "../lib/usePageMeta";
import { LoginForm } from "../components/LoginForm";
import { LocationPicker } from "../components/LocationPicker";
import { openLocationSettings } from "../lib/push";
import { PaginationBar } from "../components/PaginationBar";
import { usePagedOrders } from "../lib/usePagedOrders";
import { hasPhoneNumber, PHONE_BLOCKED_MESSAGE } from "../lib/phoneGuard";
import { playChime, startLoudAlert } from "../lib/sound";
import { formatDateTime, formatHour12 } from "../lib/utils";
import { supportWaLink } from "../lib/whatsapp";
import { CallTimer } from "../components/CallTimer";

type CartItem = { productId: string; name: string; price: number; qty: number };

// إرجاع الساعة الحالية بتوقيت مصر (Africa/Cairo)
// عشان المواعيد تتحسب صح وتتوافق مع حساب الخادم
function getCairoHour(): number {
  const cairoTime = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Cairo",
    hour: "numeric",
    hour12: false,
  }).format(new Date());
  return parseInt(cairoTime, 10) % 24;
}

export function CustomerPortal() {
  usePageMeta("طلباتي | بيرجو", "قدّم طلبك وتابع مندوبك وتواصل معه مباشرة.");

  const user = useQuery(api.auth.loggedInUser);
  // فحص الحساب على الخادم: لو اتحذف من لوحة التحكم بيتقفل فوراً
  const account = useQuery(api.accountGuard.myAccount);
  const products = useQuery(api.products.list);
  const areas = useQuery(api.areas.list);
  const [pageSize, setPageSize] = useState(20);
  const {
    orders,
    hasMore,
    loadMore,
    loadingMore,
    isLoading: ordersLoading,
  } = usePagedOrders(pageSize);
  const promo = useQuery(api.promotions.get);
  const orderSettings = useQuery(api.settings.get);

  // المندوب لا يرى صفحة تقديم الطلب — فقط العملاء
  const isCourier = user?.role === "courier";
  // الحساب المحذوف من لوحة التحكم: لسه مسجّل دخول لكن مبقاش عميل ولا مندوب
  const accountRemoved =
    account?.state === "removed" ||
    (user !== null &&
      user !== undefined &&
      !user.isAdmin &&
      user.role !== "customer" &&
      user.role !== "courier");

  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedArea, setSelectedArea] = useState("");
  const [location, setLocation] = useState<{
    lat: number;
    lng: number;
    label: string;
  } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationBlocked, setLocationBlocked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [mapLink, setMapLink] = useState("");
  const [mapOpen, setMapOpen] = useState(false);
  // نافذة خطوات السماح للموقع — تظهر لما المتصفح يرفض نهائياً
  const [settingsHelpOpen, setSettingsHelpOpen] = useState(false);
  // موافقة العميل على الدفع كاش فقط — إجباري قبل إرسال أي طلب
  const [cashAccepted, setCashAccepted] = useState(false);

  const createOrder = useMutation(api.orders.create);
  const customerResponded = useMutation(api.orders.customerResponded);

  // حالة مشاركة الموقع — الشرط الوحيد للطلب هو تحديد الموقع.
  const [geoPermission, setGeoPermission] = useState<
    PermissionState | "unsupported"
  >("prompt");

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.permissions) {
      setGeoPermission("unsupported");
      return;
    }
    let alive = true;
    navigator.permissions
      .query({ name: "geolocation" as PermissionName })
      .then((status) => {
        if (!alive) return;
        setGeoPermission(status.state);
        status.onchange = () => setGeoPermission(status.state);
      })
      .catch(() => setGeoPermission("unsupported"));
    return () => {
      alive = false;
    };
  }, []);

  // مفيش أي شرط على الإشعارات — العميل يطلب بمجرد ما يحدد منطقته وموقعه.
  // على آيفون المتصفح بيرجّع "denied" حتى لو العميل سمح فعلاً، فمينفعش
  // نعتمد على قراءة الصلاحية لوحدها — الأهم إن العميل يكون حدّد موقعه
  // (مشاركة أو خريطة). ده اللي كان بيقفل زرار الإرسال على آيفون.
  const locationReady = location !== null || geoPermission === "granted";
  // زرار الإرسال مفتوح دايماً — لو العميل لسه محددش موقعه، الضغط عليه
  // بيطلب السماح فوراً جوه اللمسة نفسها (شرط أساسي على آيفون)
  const canOrder = true;


  // مفيش سجل طلبات للعميل: الطلب المسلّم أو الملغي بيختفي بعد ساعة من انتهائه
  // (فلترة إضافية على الشاشة — الخادم كمان بيستبعدهم)
  const visibleOrders = useMemo(() => {
    const now = Date.now();
    const HOUR = 60 * 60 * 1000;
    return (orders ?? []).filter((o) => {
      if (o.status === "ملغي") {
        const at = o.cancelledAt ?? o.createdAt;
        return now - at <= HOUR;
      }
      if (o.status === "تم التسليم") {
        const at = o.deliveredAt ?? o.confirmedAt;
        if (!at) return true;
        return now - at <= HOUR;
      }
      return true;
    });
  }, [orders]);

  // إشعار + صوت للعميل عند تغيير حالة الطلب
  const prevStatusesRef = useRef<Record<string, string>>({});
  const stopAlertRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!orders) return;
    orders.forEach((o) => {
      const prev = prevStatusesRef.current[o._id];
      if (prev && prev !== o.status) {
        if (o.status === "تم التجهيز") {
          playChime();
          toast.success("تم تجهيز طلبك!", {
            description: "المندوب قبل طلبك وجاري تجهيزه",
            duration: 6000,
          });
        } else if (o.status === "جاري التوصيل") {
          playChime();
          toast.success("تم قبول الأوردر من المندوب", {
            description: "المندوب قبل طلبك وجاري توصيله لك الآن",
            duration: 8000,
          });
        } else if (o.status === "وصل المندوب") {
          // صوت عالٍ متكرر حتى يوقف العميل التنبيه
          stopAlertRef.current = startLoudAlert();
          toast.warning("المندوب وصل عند موقعك!", {
            description: "المندوب في انتظارك — اخرج لاستلام طلبك",
            duration: 30000,
            action: {
              label: "تمام، جاي",
              onClick: async () => {
                stopAlertRef.current?.();
                stopAlertRef.current = null;
                try {
                  await customerResponded({ id: o._id as any });
                  toast.success("تم إرسال ردك للمندوب — هو في انتظارك");
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "حدث خطأ");
                }
              },
            },
          });
        } else if (o.status === "تم التسليم") {
          // إيقاف التنبيه العالي عند التسليم
          stopAlertRef.current?.();
          stopAlertRef.current = null;
          playChime();
          toast.success("تم تسليم طلبك!", {
            description: "شكراً لتعاملك معنا",
            duration: 6000,
          });
        }
      }
      prevStatusesRef.current[o._id] = o.status;
    });
  }, [orders]);

  // تنظيف التنبيه عند مغادرة الصفحة
  useEffect(() => {
    return () => {
      stopAlertRef.current?.();
    };
  }, []);

  // المنتجات اللي اتقفلت بعد ما العميل حطّها في السلة — بتتشال تلقائياً
  // وبيظهرله تنبيه، عشان ميوصلش لآخر خطوة ويلاقي الطلب مرفوض
  const closedInCart = useMemo(() => {
    if (!products) return [] as string[];
    const closed = new Set(
      products.filter((p) => p.unavailable).map((p) => p.name),
    );
    return cart.filter((i) => closed.has(i.name)).map((i) => i.name);
  }, [products, cart]);

  useEffect(() => {
    if (closedInCart.length === 0) return;
    setCart((prev) =>
      prev.filter((i) => !closedInCart.includes(i.name)),
    );
    toast.error(
      `تم حذف «${closedInCart.join("، ")}» من سلتك لأنه غير متوفر حالياً`,
      { duration: 8000 },
    );
  }, [closedInCart]);

  const addToCart = (p: any) => {
    if (p.unavailable) {
      toast.error("المنتج غير متوفر حالياً — مش متاح للطلب دلوقتي");
      return;
    }
    setCart((prev) => {
      const found = prev.find((i) => i.productId === p._id);
      if (found) {
        return prev.map((i) =>
          i.productId === p._id ? { ...i, qty: i.qty + 1 } : i,
        );
      }
      return [...prev, { productId: p._id, name: p.name, price: p.price, qty: 1 }];
    });
  };

  const changeQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.productId === id ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0),
    );
  };

  const removeItem = (id: string) => {
    setCart((prev) => prev.filter((i) => i.productId !== id));
  };

  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);

  // حساب الخصم التلقائي: كل threshold باكت = خصم discountAmount
  // يُطبق بنسبة تناسبية على أي عدد فوق الحد الأدنى
  const totalQty = cart.reduce((s, i) => s + i.qty, 0);
  const discount = (() => {
    if (!promo?.enabled || totalQty < promo.threshold) return 0;
    const multiples = Math.floor(totalQty / promo.threshold);
    return multiples * promo.discountAmount;
  })();
  const finalTotal = total - discount;

  // هل الطلبات مفتوحة الآن؟ (حسب مواعيد لوحة التحكم وتوقيت مصر)
  const openHourNow = orderSettings?.openHour ?? 12;
  const closeHourNow = orderSettings?.closeHour ?? 22;
  const currentHour = getCairoHour();
  const isOpenNow =
    openHourNow < closeHourNow
      ? currentHour >= openHourNow && currentHour < closeHourNow
      : currentHour >= openHourNow || currentHour < closeHourNow;

  const shareLocation = () => {
    if (!navigator.geolocation) {
      toast.error("متصفحك لا يدعم مشاركة الموقع");
      return;
    }
    setLocating(true);
    setLocationBlocked(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setLocation({
          lat: latitude,
          lng: longitude,
          label: `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
        });
        setLocating(false);
        setLocationBlocked(false);
        toast.success("تم تحديد موقعك بنجاح");
      },
      (err) => {
        setLocating(false);
        // لو العميل رفض السماح أو المتصفح قافل الموقع، نعرض زرار التفعيل
        if (err.code === err.PERMISSION_DENIED) {
          setLocationBlocked(true);
          setSettingsHelpOpen(true);
        } else {
          toast.error(
            "تعذر تحديد موقعك — جرّب «تحديد الموقع على الخريطة» بدلاً منه",
            { duration: 8000 },
          );
        }
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  };

  // هل الصفحة مفتوحة جوه إطار (معاينة)؟ المتصفح بيمنع سؤال السماح بالموقع
  // جوه الإطارات، وبيظهر بدله صفحة تانية خالص. لازم نفتح الموقع في تاب لوحده.
  const isInsideFrame = (() => {
    try {
      return typeof window !== "undefined" && window.self !== window.top;
    } catch {
      return true;
    }
  })();

  // طلب الموقع من المتصفح — لازم يتنادى جوه اللمسة نفسها (شرط آيفون)
  const askBrowserLocation = () => {
    if (!navigator.geolocation) {
      toast.error("متصفحك لا يدعم مشاركة الموقع");
      return;
    }
    setLocating(true);
    setLocationBlocked(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setLocation({
          lat: latitude,
          lng: longitude,
          label: `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
        });
        setLocating(false);
        setLocationBlocked(false);
        setSettingsHelpOpen(false);
        toast.success("تم تفعيل مشاركة الموقع وتحديد موقعك بنجاح");
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationBlocked(true);
          // بنفتح نافذة الخطوات على طول — العميل مش هيعرف يوصل للإعدادات لوحده
          setSettingsHelpOpen(true);
        } else {
          toast.error(
            "تعذر تحديد موقعك — جرّب «تحديد الموقع على الخريطة» بدلاً منه",
            { duration: 9000 },
          );
        }
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  };

  // زرار «مشاركة موقعي الحالي»
  // لو إحنا جوه إطار معاينة، المتصفح مش هيسأل «سماح أو رفض» — فبنفتح
  // التطبيق في تاب مستقل، وهناك السؤال بيظهر عادي والعميل يدوس «السماح».
  const requestLocationPermission = () => {
    if (isInsideFrame) {
      const url = window.location.href;
      const win = window.open(url, "_blank");
      if (win) {
        toast.success(
          "فتحنا التطبيق في صفحة جديدة — اضغط «مشاركة موقعي الحالي» هناك ووافق على «السماح»",
          { duration: 12000 },
        );
        return;
      }
      toast.error(
        "المتصفح منع فتح صفحة جديدة — افتح رابط الموقع في تاب جديد ووافق على «السماح»",
        { duration: 12000 },
      );
      return;
    }
    askBrowserLocation();
  };

  // فتح الخريطة التفاعلية لتحديد الموقع
  const openMapPicker = () => {
    setMapOpen(true);
  };

  // عند اختيار الموقع من الخريطة
  const onMapSelect = (lat: number, lng: number) => {
    setLocation({
      lat,
      lng,
      label: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    });
    setMapOpen(false);
    toast.success("تم تحديد موقعك على الخريطة بنجاح");
  };

  const submitOrder = async () => {
    // الموقع إجباري — العميل لازم يدوس «مشاركة موقعي الحالي» الأول ويوافق
    // على «السماح»، أو يحدد مكانه على الخريطة. مفيش أي طلب موقع تلقائي هنا
    // عشان المتصفح ميعملش سؤال من غير ما العميل يدوس بنفسه.
    if (!location) {
      toast.error(
        "اضغط «مشاركة موقعي الحالي» ووافق على «السماح» الأول، أو حدد موقعك على الخريطة",
        { duration: 8000 },
      );
      return;
    }
    const finalLocation = location;
    // الإيقاف المؤقت: لو مفعّل، نمنع الإرسال فوراً
    if (orderSettings?.ordersPaused) {
      toast.error(
        "نعتذر، نعمل على تحديث سريع وسنعاود العمل قريباً.",
        { duration: 6000 },
      );
      return;
    }
    // قيد مواعيد التوصيل: حسب الإعدادات المحددة من لوحة التحكم
    const openHour = orderSettings?.openHour ?? 12;
    const closeHour = orderSettings?.closeHour ?? 22;
    // نستخدم توقيت مصر (Africa/Cairo) عشان يتوافق مع حساب الخادم
    const hour = getCairoHour();
    const isOpen =
      openHour < closeHour
        ? hour >= openHour && hour < closeHour
        : hour >= openHour || hour < closeHour;
    if (!isOpen) {
      toast.error(
        `نعتذر، مواعيد استقبال الطلبات من ${formatHour12(openHour)} حتى ${formatHour12(closeHour)} فقط. يرجى العودة خلال هذه الفترة.`,
        { duration: 6000 },
      );
      return;
    }
    if (cart.length === 0) {
      toast.error("أضف منتجات إلى السلة أولاً");
      return;
    }
    // موافقة الدفع كاش إجبارية — مفيش طلب من غير موافقة
    if (!cashAccepted) {
      toast.error("لازم توافق على الدفع كاش فقط قبل إرسال الطلب", {
        description:
          "الدفع كاش فقط للمندوب — التحويل ممنوع نهائياً. علّم على مربع الموافقة الأول.",
        duration: 9000,
      });
      return;
    }
    // المنطقة إجبارية
    if (!selectedArea) {
      toast.error("اختر منطقتك أولاً", { duration: 6000 });
      return;
    }
    // الموقع الجغرافي إجباري — لازم يشارك موقعه الحالي أو يحدده على الخريطة
    if (!finalLocation) {
      toast.error(
        "يجب تحديد موقع الاستلام — شارك موقعك الحالي أو حدده على الخريطة",
        { duration: 6000 },
      );
      return;
    }
    setSubmitting(true);
    try {
      const itemsText = cart
        .map((i) => `${i.name} × ${i.qty}`)
        .join("، ");
      await createOrder({
        area: selectedArea,
        areaId: areas?.find((a) => a.name === selectedArea)?._id,
        items: itemsText,
        total: finalTotal,
        location: finalLocation.label,
        locationLat: finalLocation.lat,
        locationLng: finalLocation.lng,
        cashAccepted: true,
      });
      toast.success("تم إرسال طلبك بنجاح");
      toast.warning("تنويه هام: لا تفصح عن رقمك الشخصي للمندوب", {
        duration: 10000,
        description: "حفاظاً على خصوصيتك، التواصل يتم عبر النظام فقط",
      });
      setCart([]);
      setSelectedArea("");
      setLocation(null);
      setMapLink("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    } finally {
      setSubmitting(false);
    }
  };

  if (user === undefined || account === undefined) {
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
              <Package className="w-8 h-8" />
            </div>
            <h1 className="mt-5 text-3xl font-extrabold text-slate-900">
              بوابة العملاء
            </h1>
            <p className="mt-2 text-slate-600">
              سجّل الدخول لتقديم طلبك ومتابعة مندوبك
            </p>
          </div>
          {accountRemoved && (
            <div className="mb-4 rounded-xl border-2 border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800 text-center">
              حسابك غير مسجّل عند إدارة بيرجو — تواصل مع الإدارة لإعادة تفعيله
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
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
                مرحباً
              </h1>
              <p className="mt-2 text-blue-100">
                اختر منتجاتك، حدد منطقتك، وأرسل موقعك ليصلك المندوب.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-slate-50 py-12 min-h-[60vh]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* رسالة الاعتذار — تظهر للعملاء عند إيقاف الطلبات مؤقتاً */}
          {!isCourier && orderSettings?.ordersPaused && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-8 rounded-2xl bg-gradient-to-l from-amber-500 to-orange-500 p-[2px] shadow-xl shadow-amber-500/30"
            >
              <div className="rounded-2xl bg-gradient-to-l from-amber-50 to-orange-50 px-6 py-6 flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-lg shadow-amber-500/30">
                  <ShieldAlert className="w-7 h-7" />
                </div>
                <div className="flex-1">
                  <div className="font-extrabold text-amber-800 text-lg">
                    نعتذر، نعمل على تحديث سريع
                  </div>
                  <div className="text-amber-700 text-sm mt-1">
                    سنعاود استقبال الطلبات قريباً — شكراً لصبرك وتفهمك.
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* المنتجات — تظهر للعملاء فقط */}
          {!isCourier && (
          <div className="lg:col-span-2">
            <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-2">
              <Package className="w-6 h-6 text-blue-600" />
              المنتجات المتاحة
            </h2>

            {/* تنبيه نزول الأسعار — برتقالي مميز مع علامة خصم */}
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="mb-4 rounded-2xl bg-gradient-to-l from-orange-500 via-orange-500 to-amber-500 p-[2px] shadow-xl shadow-orange-500/30"
            >
              <div className="rounded-2xl bg-gradient-to-l from-orange-50 via-amber-50 to-orange-50 px-5 py-4">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shrink-0 shadow-lg shadow-orange-500/40">
                    <BadgePercent className="w-6 h-6" />
                  </div>
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base sm:text-lg font-extrabold text-orange-700">
                        الأسعار نزلت — خصومات لمدة محدودة
                      </h3>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-600 text-white text-[11px] font-bold">
                        <Clock className="w-3 h-3" />
                        عرض مؤقت
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-orange-800/90 leading-relaxed">
                      بعد شهرين من الاستقرار، قررنا نخفّض أسعار المنتجات ونعمل
                      خصومات إضافية لفترة محدودة — اطلب دلوقتي قبل ما العرض يخلص.
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* شريط الخصومات — يظهر طول ما الخصم مفعّل */}
            {promo?.enabled && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-6 rounded-2xl bg-gradient-to-l from-red-600 to-rose-600 p-[2px] shadow-xl shadow-red-600/30"
              >
                <div className="rounded-2xl bg-gradient-to-l from-red-50 to-rose-50 px-6 py-5 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-red-600 to-rose-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-red-600/30">
                    <BadgePercent className="w-6 h-6" />
                  </div>
                  <div className="flex-1">
                    <div className="font-extrabold text-red-700 text-lg">
                      يوجد خصومات هائلة عند الطلب فوق الـ {promo.threshold} باكت
                    </div>
                    <div className="text-red-600 text-sm mt-0.5">
                      خصم {promo.discountAmount.toLocaleString("ar-EG")} ج.م على كل{" "}
                      {promo.threshold} باكت — يُطبق تلقائياً على أي عدد أكبر
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
            {products === undefined ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="animate-pulse h-40 bg-slate-200 rounded-2xl" />
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
                <Package className="w-12 h-12 text-slate-300 mx-auto" />
                <p className="mt-3 text-slate-500">لا توجد منتجات متاحة حالياً</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {products.map((p) => (
                  <div
                    key={p._id}
                    className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex gap-4"
                  >
                    {p.image ? (
                      <img
                        src={p.image}
                        alt={p.name}
                        className="w-20 h-20 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-xl bg-blue-50 flex items-center justify-center">
                        <Package className="w-8 h-8 text-blue-300" />
                      </div>
                    )}
                    <div className="flex-1">
                      <h3 className="font-bold text-slate-900">{p.name}</h3>
                      <p className="text-sm text-slate-500 line-clamp-2 mt-1">
                        {p.description}
                      </p>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="font-extrabold text-blue-700">
                          {p.price.toLocaleString("ar-EG")} ج.م
                        </span>
                        {!p.unavailable && (
                          <button
                            onClick={() => addToCart(p)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors"
                          >
                            <Plus className="w-4 h-4" />
                            أضف
                          </button>
                        )}
                      </div>
                      {p.unavailable && (
                        <div className="mt-2 flex items-start gap-2 text-red-600 text-sm font-semibold">
                          <span className="shrink-0 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center text-xs font-extrabold">
                            ✕
                          </span>
                          <span>المنتج غير متوفر حاليا، هيكون متوفر في خلال ٤٨ ساعة</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          )}

          {/* السلة والطلب — تظهر للعملاء فقط */}
          {!isCourier && (
          <div className="space-y-6">
            {/* تنبيه برتقالي بمواعيد استقبال الطلبات — الساعة من إعدادات لوحة التحكم */}
            <div className="rounded-2xl border-2 border-orange-300 bg-gradient-to-l from-orange-50 to-amber-50 p-5 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 shrink-0 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 text-white flex items-center justify-center shadow-lg shadow-orange-500/30">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-orange-900">
                    مواعيد استقبال الطلبات
                  </h3>
                  <p className="mt-1 text-orange-800 font-semibold">
                    من {formatHour12(orderSettings?.openHour ?? 12)} حتى{" "}
                    {formatHour12(orderSettings?.closeHour ?? 22)}
                  </p>
                  <p className="mt-1 text-sm text-orange-700">
                    {orderSettings?.ordersPaused
                      ? "استقبال الطلبات متوقف مؤقتاً — سنعاود العمل قريباً."
                      : isOpenNow
                        ? "الطلبات مفتوحة الآن — يمكنك إرسال طلبك."
                        : "الطلبات مغلقة حالياً — يرجى العودة خلال المواعيد المذكورة."}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
              <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2 mb-4">
                <ShoppingCart className="w-5 h-5 text-blue-600" />
                سلة الطلب
              </h2>

              {cart.length === 0 ? (
                <p className="text-slate-500 text-sm text-center py-6">
                  السلة فارغة — أضف منتجات من القائمة
                </p>
              ) : (
                <div className="space-y-3">
                  {cart.map((i) => (
                    <div key={i.productId} className="flex items-center justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-slate-800 truncate">{i.name}</div>
                        <div className="text-xs text-slate-500">
                          {i.price.toLocaleString("ar-EG")} ج.م
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => changeQty(i.productId, -1)}
                          className="p-1 rounded bg-slate-100 hover:bg-slate-200"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center text-sm font-semibold">{i.qty}</span>
                        <button
                          onClick={() => changeQty(i.productId, 1)}
                          className="p-1 rounded bg-slate-100 hover:bg-slate-200"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => removeItem(i.productId)}
                          className="p-1 rounded text-red-500 hover:bg-red-50"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {discount > 0 && (
                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      <div className="flex justify-between text-sm text-slate-500">
                        <span>الإجمالي الفرعي</span>
                        <span>{total.toLocaleString("ar-EG")} ج.م</span>
                      </div>
                      <div className="flex justify-between text-sm font-semibold text-emerald-700">
                        <span className="inline-flex items-center gap-1">
                          <BadgePercent className="w-4 h-4" />
                          خصم العرض ({totalQty} باكت)
                        </span>
                        <span>- {discount.toLocaleString("ar-EG")} ج.م</span>
                      </div>
                    </div>
                  )}
                  <div className="pt-3 border-t border-slate-100 flex justify-between font-bold text-slate-900">
                    <span>الإجمالي</span>
                    <span className="text-blue-700">{finalTotal.toLocaleString("ar-EG")} ج.م</span>
                  </div>
                </div>
              )}

              {/* اختيار المنطقة */}
              <div className="mt-5">
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  منطقتك <span className="text-red-500">*</span>
                </label>
                <select
                  value={selectedArea}
                  onChange={(e) => setSelectedArea(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none bg-white"
                >
                  <option value="">اختر منطقتك</option>
                  {areas?.map((a) => (
                    <option key={a._id} value={a.name} disabled={a.closed}>
                      {a.name}
                      {a.closed ? " — غير متاحة حالياً" : ""}
                    </option>
                  ))}
                </select>

                {/* المنطقة المقفولة مؤقتاً من الإدارة */}
                {areas?.find((a) => a.name === selectedArea)?.closed && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                    <span>
                      المنطقة المختارة غير متاحة حالياً مؤقتاً — تقدر تختار
                      لوكيشن تاني.
                    </span>
                  </div>
                )}
              </div>

              {/* إرسال الموقع */}
              <div className="mt-4">
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  موقع الاستلام <span className="text-red-500">*</span>
                </label>

                {/* زرار «مشاركة موقعي الحالي» — بيطلب الموقع فوراً جوه اللمسة
                    نفسها (شرط أساسي على آيفون). العميل يدوس عليه كل مرة يطلب،
                    ولازم يوافق على «السماح» عشان يقدر يبعت الطلب. */}
                <button
                  onClick={requestLocationPermission}
                  disabled={locating}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl font-bold text-white shadow-lg transition-all disabled:opacity-60 ${
                    location
                      ? "bg-gradient-to-r from-emerald-500 to-green-600 shadow-emerald-500/30"
                      : "bg-gradient-to-r from-amber-500 to-orange-500 shadow-amber-500/30 hover:scale-[1.02]"
                  }`}
                >
                  {locating ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : location ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <Navigation className="w-5 h-5" />
                  )}
                  {locating
                    ? "جارٍ التفعيل..."
                    : location
                      ? "تم مشاركة موقعي — اضغط للتحديث"
                      : "مشاركة موقعي الحالي"}
                </button>

                <button
                  onClick={openMapPicker}
                  className="mt-2 w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg font-semibold border-2 border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <MapPin className="w-4 h-4" />
                  تحديد الموقع على الخريطة
                </button>

                {!location && (
                  <p className="mt-2 text-xs text-slate-500 leading-relaxed">
                    {locationBlocked
                      ? "المتصفح رفض الوصول لموقعك — اضغط «تحديد الموقع على الخريطة» وحدد مكانك بنفسك، والطلب هيتبعت عادي."
                      : "اضغط «مشاركة موقعي الحالي» ووافق على «السماح» لما المتصفح يسألك — وبعدها تقدر تبعت الطلب."}
                  </p>
                )}

                {location && (
                  <div className="mt-2 flex items-center gap-2 text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2">
                    <MapPin className="w-4 h-4" />
                    <span dir="ltr">{location.label}</span>
                  </div>
                )}
              </div>

              {/* تحذير الدفع كاش فقط — أحمر وبخط واضح، والموافقة إجبارية */}
              <div className="mt-5 rounded-2xl border-4 border-red-600 bg-red-50 p-5">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-7 h-7 shrink-0 text-red-600" />
                  <div>
                    <h3 className="text-lg font-extrabold text-red-700 leading-snug">
                      تنبيه هام: الدفع كاش فقط للمندوب
                    </h3>
                    <p className="mt-2 text-base font-bold text-red-700 leading-relaxed">
                      الدفع هيكون كاش فقط للسواق — ممنوع التحويل نهائياً.
                    </p>
                    <p className="mt-2 text-sm font-bold text-red-700 leading-relaxed">
                      هذا إجراء أمني لحمايتكم. برجاء توافر المبلغ كاش فقط معك عند
                      استلام الطلب.
                    </p>
                    <p className="mt-2 text-sm font-bold text-red-700 leading-relaxed">
                      لا يمكن إرسال أي طلب من غير الموافقة على الدفع كاش.
                    </p>
                  </div>
                </div>

                <label
                  className={`mt-4 flex items-start gap-3 cursor-pointer rounded-xl border-2 p-3 transition-colors ${
                    cashAccepted
                      ? "border-red-600 bg-white"
                      : "border-red-300 bg-white/70 hover:border-red-500"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={cashAccepted}
                    onChange={(e) => setCashAccepted(e.target.checked)}
                    className="mt-0.5 w-5 h-5 shrink-0 accent-red-600 cursor-pointer"
                  />
                  <span className="text-sm font-extrabold text-red-700 leading-relaxed">
                    أوافق على الدفع كاش فقط للمندوب، وأتحمل مسؤولية توافر المبلغ
                    كاش كامل عند الاستلام.
                  </span>
                </label>
              </div>

              <button
                onClick={submitOrder}
                disabled={submitting || !canOrder || !location || !cashAccepted}
                className="mt-5 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg hover:scale-[1.02] transition-all disabled:opacity-50 disabled:hover:scale-100 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : location ? (
                  <Send className="w-5 h-5" />
                ) : (
                  <Navigation className="w-5 h-5" />
                )}
                {submitting
                  ? "جارٍ الإرسال..."
                  : !location
                    ? "شارك موقعك الأول"
                    : !cashAccepted
                      ? "وافق على الدفع كاش الأول"
                      : "إرسال الطلب"}
              </button>

              <p className="mt-3 text-xs text-slate-500 text-center leading-relaxed">
                {!location
                  ? "اضغط «مشاركة موقعي الحالي» فوق ووافق على «السماح» — وبعدها زرار الإرسال هيفتح."
                  : !cashAccepted
                    ? "علّم على مربع الموافقة على الدفع كاش فوق عشان تقدر تبعت الطلب."
                    : "موقعك متسجل — اضغط «إرسال الطلب» وطلبك هيوصل للمندوب."}
              </p>

            </div>
          </div>
          )}
          </div>
        </div>

        {/* طلباتي */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-12">
          <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-2">
            <MessageCircle className="w-6 h-6 text-blue-600" />
            طلباتي
          </h2>
          {orders === undefined ? (
            <div className="space-y-4">
              {[...Array(2)].map((_, i) => (
                <div key={i} className="animate-pulse h-24 bg-slate-200 rounded-2xl" />
              ))}
            </div>
          ) : visibleOrders.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
              <ShoppingCart className="w-12 h-12 text-slate-300 mx-auto" />
              <p className="mt-3 text-slate-500">لم تقدّم أي طلب بعد</p>
            </div>
          ) : (
            <div className="space-y-4">
              {visibleOrders.map((o) => (
                <OrderCard
                  key={o._id}
                  order={o}
                  active={activeOrderId === o._id}
                  onToggle={() =>
                    setActiveOrderId(activeOrderId === o._id ? null : o._id)
                  }
                  onStopAlert={() => {
                    stopAlertRef.current?.();
                    stopAlertRef.current = null;
                  }}
                  onCustomerResponded={async () => {
                    try {
                      await customerResponded({ id: o._id as any });
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "حدث خطأ");
                    }
                  }}
                />
              ))}
            </div>
          )}
          <PaginationBar
            count={visibleOrders.length}
            hasMore={hasMore}
            loadingMore={loadingMore}
            onLoadMore={loadMore}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
          />
        </div>
      </section>

      {/* نافذة خطوات السماح للموقع — تظهر لما المتصفح يرفض الوصول */}
      {settingsHelpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setSettingsHelpOpen(false)}
          />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5 text-amber-600" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold text-slate-900">
                  المتصفح رفض الوصول لموقعك
                </h3>
                <p className="text-sm text-slate-500 mt-1">
                  ده حصل لأنك اخترت «عدم السماح» قبل كده. عندك طريقتين:
                </p>
              </div>
            </div>

            {/* الطريقة الأولى: السماح من إعدادات المتصفح */}
            <div className="mt-5 rounded-xl border-2 border-slate-200 p-4">
              <div className="font-bold text-slate-900 text-sm">
                الطريقة الأولى — السماح من إعدادات المتصفح
              </div>
              <ol className="mt-2 space-y-1.5 text-xs text-slate-600 list-decimal ps-4 leading-relaxed">
                <li>اضغط زرار «افتح إعدادات الموقع» بالأسفل.</li>
                <li>اختار «الموقع» أو «Location» وحوّلها لـ «السماح».</li>
                <li>ارجع للتطبيق واضغط «مشاركة موقعي الحالي» تاني.</li>
              </ol>
              <button
                onClick={() => {
                  const res = openLocationSettings();
                  if (res.opened) {
                    toast.success("تم فتح الإعدادات — اسمح بالموقع وارجع للتطبيق");
                  } else {
                    toast.info(
                      "من سفاري: اضغط أيقونة «aA» جنب العنوان ← إعدادات الموقع ← الموقع ← السماح",
                      { duration: 12000 },
                    );
                  }
                }}
                className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-white bg-gradient-to-r from-amber-500 to-orange-500 shadow-lg shadow-amber-500/30 hover:scale-[1.02] transition-all"
              >
                <Settings className="w-4 h-4" />
                افتح إعدادات الموقع
              </button>
            </div>

            {/* الطريقة التانية: الخريطة — مضمونة 100% */}
            <div className="mt-3 rounded-xl border-2 border-blue-200 bg-blue-50 p-4">
              <div className="font-bold text-blue-900 text-sm">
                الطريقة التانية — حدد موقعك على الخريطة
              </div>
              <p className="mt-1 text-xs text-blue-700 leading-relaxed">
                مش محتاج أي سماح — اضغط الزرار وحدد مكانك بنفسك، والطلب هيتبعت
                عادي.
              </p>
              <button
                onClick={() => {
                  setSettingsHelpOpen(false);
                  setMapOpen(true);
                }}
                className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-600/30 hover:scale-[1.02] transition-all"
              >
                <MapPin className="w-4 h-4" />
                حدد موقعي على الخريطة
              </button>
            </div>

            <button
              onClick={() => setSettingsHelpOpen(false)}
              className="mt-4 w-full px-4 py-2.5 rounded-lg font-semibold text-slate-600 border-2 border-slate-200 hover:bg-slate-50 transition-colors"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}

      {/* نافذة الخريطة التفاعلية */}
      {mapOpen && (
        <LocationPicker
          onSelect={onMapSelect}
          onClose={() => setMapOpen(false)}
        />
      )}
    </div>
  );
}

function OrderCard({
  order,
  active,
  onToggle,
  onStopAlert,
  onCustomerResponded,
}: {
  order: any;
  active: boolean;
  onToggle: () => void;
  onStopAlert: () => void;
  onCustomerResponded: () => void;
}) {
  // رسائل الشات بتتحمّل بس لما كارت الطلب يتفتح (والمحادثة بتتقفل بعد التسليم)
  // التنبيه بالرسايل الجديدة بيوصل من التنبيه العام على الشاشة حتى لو الكارت مقفول
  const messages = useQuery(
    api.messages.listByOrder,
    active && order.status !== "تم التسليم" ? { orderId: order._id } : "skip",
  );
  const send = useMutation(api.messages.send);
  const confirmReceipt = useMutation(api.orders.confirmReceipt);
  const cancelOrder = useMutation(api.orders.cancelOrder);
  const startCall = useAction(api.twilio.startCall);
  const callSupport = useAction(api.support.callSupport);
  // عدّاد مكالماتي للمندوب النهاردة — بيظهر من أول اتصال
  const guard = useQuery(api.callGuard.check, { orderId: order._id });
  // مفتاح المكالمات العام — لو الإدارة قافلة المكالمات بيظهر سبب الإيقاف
  const callSwitch = useQuery(api.callSwitch.status);
  const [text, setText] = useState("");
  const [calling, setCalling] = useState(false);
  const [callingSupport, setCallingSupport] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages?.length]);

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
                : "bg-slate-100 text-slate-600";

  // مراحل تتبع الطلب
  const steps = [
    { key: "بانتظار مندوب", label: "تم الطلب" },
    { key: "تم التجهيز", label: "تم التجهيز" },
    { key: "جاري التوصيل", label: "جاري التوصيل" },
    { key: "وصل المندوب", label: "وصل المندوب" },
    { key: "تم التسليم", label: "تم التسليم" },
  ];
  const currentStepIndex = steps.findIndex((s) => s.key === order.status);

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

  const onConfirmReceipt = async () => {
    try {
      await confirmReceipt({ id: order._id });
      toast.success("تم تأكيد الاستلام بنجاح");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    }
  };

  const onCancel = async () => {
    if (!cancelReason.trim()) {
      toast.error("يرجى كتابة سبب الإلغاء");
      return;
    }
    setCancelling(true);
    try {
      await cancelOrder({ id: order._id, reason: cancelReason });
      toast.success("تم إرسال طلب الإلغاء — بانتظار موافقة الإدارة");
      setCancelOpen(false);
      setCancelReason("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    } finally {
      setCancelling(false);
    }
  };

  const onCall = async () => {
    if (!order.courierName) {
      toast.error("لسه مفيش مندوب مستلم طلبك — جرّب تاني بعد شوية");
      return;
    }
    // الاتصال مسموح بس بعد ما المندوب يعلّم إنه وصل عندك — توفيراً لرصيد المكالمات
    if (order.status !== "وصل المندوب") {
      toast.error(
        "لازم المندوب يوصلك الأول عشان تقدر تتصل بيه — استنى لحد ما يعلّم إنه وصل",
      );
      return;
    }
    // حماية الرصيد: كل عميل أقصى عدد مكالمات للمندوب في اليوم
    if (guard && !guard.allowed) {
      if (guard.reason === "callsOff") {
        toast.error(guard.message ?? "المكالمات متوقفة مؤقتاً من الإدارة", {
          duration: 9000,
        });
      } else if (guard.reason === "customerLimit") {
        toast.error(
          `خلي بالك: ليك ${guard.limit} مكالمات للمندوب بس يومياً — حافظ على رصيد مكالماتك. اتصلت بيه ${guard.used} مرات النهاردة.`,
          { duration: 8000 },
        );
      } else {
        toast.error("مش مسموح ببدء المكالمة دلوقتي");
      }
      return;
    }
    setCalling(true);
    try {
      await startCall({ orderId: order._id });
      toast.success("جارٍ الاتصال بالمندوب — سيرن هاتفك الآن");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر بدء المكالمة");
    } finally {
      setCalling(false);
    }
  };

  // التواصل مع الدعم بقى عبر واتساب — بيفتح محادثة جاهزة برسالة فيها بيانات الطلب
  const onContactSupport = () => {
    const message = `مرحباً، محتاج مساعدة بخصوص طلبي\nرقم الطلب: ${order._id}\nالمنطقة: ${order.area}\nالحالة: ${order.status}`;
    window.open(supportWaLink(message), "_blank", "noopener,noreferrer");
  };

  // هل مرّت 60 دقيقة على الطلب بدون تسليم؟
  const isLate =
    order.status !== "تم التسليم" &&
    order.status !== "ملغي" &&
    Date.now() - order.createdAt > 60 * 60 * 1000;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between p-5 hover:bg-slate-50 transition-colors"
      >
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center">
            <Package className="w-6 h-6 text-blue-600" />
          </div>
          <div className="text-right">
            <div className="font-bold text-slate-900">{order.items}</div>
            <div className="text-sm text-slate-500 mt-1">
              {order.area} · {order.total.toLocaleString("ar-EG")} ج.م
            </div>
            <div className="text-xs text-slate-400 mt-1">
              {formatDateTime(order.createdAt)}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className={`px-3 py-1 rounded-full text-xs font-semibold ${statusColor}`}>
            {order.status}
          </span>
          <MessageCircle className="w-5 h-5 text-slate-400" />
        </div>
      </button>

      {active && (
        <div className="border-t border-slate-100">
          {/* شريط تتبع الحالة */}
          <div className="px-5 py-4 bg-slate-50/50">
            <div className="flex items-center justify-between">
              {steps.map((s, i) => (
                <div key={s.key} className="flex flex-col items-center flex-1">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                      i <= currentStepIndex
                        ? "bg-blue-600 text-white"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    {i < currentStepIndex ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      i + 1
                    )}
                  </div>
                  <span
                    className={`mt-1 text-[10px] font-medium ${
                      i <= currentStepIndex ? "text-blue-700" : "text-slate-400"
                    }`}
                  >
                    {s.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* معلومات المندوب */}
          {order.courierName && (
            <div className="px-5 py-3 bg-blue-50/50 flex items-center gap-2 text-sm">
              <span className="font-semibold text-slate-700">المندوب:</span>
              <span>{order.courierName}</span>
            </div>
          )}

          {/* تنويه هام للعميل — عدم الإفصاح عن الرقم الشخصي للمندوب */}
          {order.status !== "تم التسليم" && order.status !== "ملغي" && (
            <div className="px-5 py-3 bg-amber-50/70 flex items-center gap-2 text-sm">
              <ShieldAlert className="w-5 h-5 shrink-0 text-amber-600" />
              <span className="font-semibold text-amber-800">
                تنويه هام: لا تفصح عن رقمك الشخصي للمندوب — حفاظاً على خصوصيتك، التواصل يتم عبر النظام فقط
              </span>
            </div>
          )}

          {/* زر الاتصال بالدعم — يظهر بعد مرور ساعة على الطلب بدون تسليم */}
          {isLate && (
            <div className="px-5 py-3 bg-red-50/70 flex items-center justify-between gap-2">
              <span className="text-sm text-red-700 font-medium">
                طلبك متأخر — تواصل مع الدعم
              </span>
              <button
                onClick={onContactSupport}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-white bg-gradient-to-r from-emerald-500 to-green-600 shadow-lg shadow-emerald-600/30 hover:scale-105 transition-all"
              >
                <MessageCircle className="w-4 h-4" />
                التواصل مع الدعم
              </button>
            </div>
          )}

          {/* عدّاد مدة المكالمة — بيظهر طول ما فيه مكالمة جارية على الطلب */}
          <div className="px-5 pt-3">
            <CallTimer orderId={order._id} />
          </div>

          {/* زر الاتصال — متاح من أول ما الطلب يتعمل، ويختفي بعد التسليم أو الإلغاء */}
          {order.status !== "تم التسليم" && order.status !== "ملغي" && (
            <div className="px-5 py-3 bg-emerald-50/50 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-slate-600">
                {!order.courierName
                  ? "تقدر تتصل بالمندوب بمجرد ما يستلم طلبك"
                  : order.status === "وصل المندوب"
                    ? "المندوب وصل — تقدر تتصل بيه الآن"
                    : "لازم المندوب يوصلك الأول عشان تقدر تتصل بيه"}
              </span>
              <button
                onClick={onCall}
                disabled={calling}
                className={
                  order.status === "وصل المندوب"
                    ? "inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-white bg-gradient-to-r from-emerald-500 to-green-600 shadow-lg shadow-emerald-600/30 hover:scale-105 transition-all disabled:opacity-50"
                    : "inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-slate-500 bg-slate-100 border border-slate-200 hover:bg-slate-200 transition-all disabled:opacity-50"
                }
              >
                {calling ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Phone className="w-4 h-4" />
                )}
                {calling ? "جارٍ الاتصال..." : "اتصال بالمندوب"}
              </button>
              </div>
              {callSwitch?.closed && (
                <span className="text-xs text-rose-700 font-semibold leading-relaxed">
                  {callSwitch.message}
                </span>
              )}
              {guard && (
                <span
                  className={
                    guard.allowed
                      ? "text-xs text-slate-500"
                      : "text-xs text-red-600 font-semibold"
                  }
                >
                  {guard.allowed
                    ? `ليك ${guard.limit} مكالمات للمندوب بس يومياً — حافظ على رصيد مكالماتك (استخدمت ${guard.used}، فاضل ${guard.remaining})`
                    : guard.reason === "callsOff"
                      ? (guard.message ?? "المكالمات متوقفة مؤقتاً من الإدارة")
                      : `خلي بالك: ليك ${guard.limit} مكالمات للمندوب بس يومياً — حافظ على رصيد مكالماتك`}
                </span>
              )}
            </div>
          )}

          {/* زر إيقاف التنبيه — يظهر عندما وصل المندوب والجرس يرن */}
          {order.status === "وصل المندوب" && (
            <div className="px-5 py-3 bg-amber-50/70 flex items-center justify-between gap-2">
              {order.customerRespondedAt ? (
                <span className="text-sm text-emerald-700 font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  تم إرسال ردك للمندوب — هو في انتظارك
                </span>
              ) : (
                <>
                  <span className="text-sm text-amber-800 font-medium">
                    الجرس يرن — المندوب وصل عندك
                  </span>
                  <button
                    onClick={() => {
                      onStopAlert();
                      onCustomerResponded();
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-white bg-amber-600 hover:bg-amber-700 transition-colors text-sm shadow-md"
                  >
                    <BellOff className="w-4 h-4" />
                    تمام، جاي
                  </button>
                </>
              )}
            </div>
          )}

          {/* زر تأكيد الاستلام — يظهر فقط بعد وصول المندوب للعميل */}
          {order.status === "وصل المندوب" && (
            <div className="px-5 py-3 bg-green-50/50 flex items-center justify-between gap-2">
              <span className="text-sm text-slate-600">
                المندوب وصل عندك — استلمت طلبك؟ أكّد الاستلام
              </span>
              <button
                onClick={onConfirmReceipt}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-white bg-green-600 hover:bg-green-700 transition-colors text-sm"
              >
                <CheckCircle2 className="w-4 h-4" />
                تأكيد الاستلام
              </button>
            </div>
          )}

          {/* زر إلغاء الطلب — يظهر للطلبات غير المسلّمة وغير الملغية */}
          {order.status !== "تم التسليم" &&
            order.status !== "ملغي" &&
            !order.cancelRequested && (
              <div className="px-5 py-3 bg-red-50/50 flex items-center justify-between gap-2">
                <span className="text-sm text-slate-600">
                  تريد إلغاء الطلب؟
                </span>
                <button
                  onClick={() => setCancelOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-red-600 border-2 border-red-200 hover:bg-red-50 transition-colors text-sm"
                >
                  <Trash2 className="w-4 h-4" />
                  إلغاء الطلب
                </button>
              </div>
            )}

          {/* طلب الإلغاء بانتظار موافقة الإدارة */}
          {order.cancelRequested && order.status !== "ملغي" && (
            <div className="px-5 py-3 bg-amber-50/70 flex items-start gap-2 text-sm">
              <Clock className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
              <div>
                <span className="font-semibold text-amber-800">
                  طلب الإلغاء وصل للإدارة — بانتظار الموافقة
                </span>
                {order.cancelReason && (
                  <p className="text-amber-700 mt-1">
                    سبب الإلغاء: {order.cancelReason}
                  </p>
                )}
                <p className="text-amber-700 mt-1">
                  الإدارة هتتواصل معاك قبل تنفيذ الإلغاء.
                </p>
              </div>
            </div>
          )}

          {/* تم رفض طلب الإلغاء */}
          {!order.cancelRequested &&
            order.cancelRejectedAt &&
            order.status !== "ملغي" && (
              <div className="px-5 py-3 bg-slate-50 flex items-start gap-2 text-sm">
                <ShieldAlert className="w-5 h-5 shrink-0 text-slate-500 mt-0.5" />
                <div>
                  <span className="font-semibold text-slate-700">
                    تم رفض طلب الإلغاء — الطلب مستمر
                  </span>
                  {order.cancelRejectReason && (
                    <p className="text-slate-600 mt-1">
                      ملاحظة الإدارة: {order.cancelRejectReason}
                    </p>
                  )}
                </div>
              </div>
            )}

          {/* سبب الإلغاء — يظهر للطلبات الملغية */}
          {order.status === "ملغي" && order.cancelReason && (
            <div className="px-5 py-3 bg-red-50/70 flex items-start gap-2 text-sm">
              <ShieldAlert className="w-5 h-5 shrink-0 text-red-500 mt-0.5" />
              <div>
                <span className="font-semibold text-red-700">تم إلغاء الطلب</span>
                <p className="text-red-600 mt-1">سبب الإلغاء: {order.cancelReason}</p>
              </div>
            </div>
          )}

          {/* الموقع */}
          {order.location && (
            <div className="px-5 py-3 flex items-center gap-2 text-sm text-green-700 bg-green-50/50">
              <MapPin className="w-4 h-4" />
              <span dir="ltr">{order.location}</span>
            </div>
          )}

          {/* المحادثة — تتقفل بعد التسليم */}
          {order.status === "تم التسليم" ? (
            <div className="px-5 py-4 text-center text-sm text-slate-500 bg-slate-50">
              <MessageCircle className="w-5 h-5 mx-auto text-slate-300" />
              <p className="mt-2">انتهت المحادثة — تم تسليم الطلب</p>
            </div>
          ) : (
            <div className="p-5">
              <div className="max-h-64 overflow-y-auto space-y-3 mb-4">
                {messages?.map((m) => (
                  <div
                    key={m._id}
                    className={`flex ${m.senderRole === "customer" ? "justify-start" : "justify-end"}`}
                  >
                    <div
                      className={`max-w-[75%] rounded-2xl px-4 py-2 text-sm ${
                        m.senderRole === "customer"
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
                  placeholder="اكتب رسالتك..."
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
      )}

      {/* نافذة تأكيد الإلغاء */}
      {cancelOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setCancelOpen(false)}
          />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-xl bg-red-100 flex items-center justify-center">
                <Trash2 className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">طلب إلغاء الطلب</h3>
                <p className="text-sm text-slate-500">
                  اكتب سبب الإلغاء — الطلب هيتبعت للإدارة للموافقة
                </p>
              </div>
            </div>

            <label className="block text-sm font-medium text-slate-700 mb-2">
              سبب الإلغاء <span className="text-red-500">*</span>
            </label>
            <textarea
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="اكتب سبب الإلغاء..."
              rows={3}
              className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-red-500 focus:ring-2 focus:ring-red-100 outline-none resize-none"
            />

            <div className="mt-5 flex gap-3">
              <button
                onClick={onCancel}
                disabled={cancelling}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-white bg-gradient-to-r from-red-500 to-rose-600 shadow-lg shadow-red-600/30 hover:scale-[1.02] transition-all disabled:opacity-50"
              >
                {cancelling ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                {cancelling ? "جارٍ الإرسال..." : "إرسال طلب الإلغاء"}
              </button>
              <button
                onClick={() => {
                  setCancelOpen(false);
                  setCancelReason("");
                }}
                className="px-4 py-2.5 rounded-lg font-semibold text-slate-600 border-2 border-slate-200 hover:bg-slate-50 transition-colors"
              >
                تراجع
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
