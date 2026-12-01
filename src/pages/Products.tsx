import { motion } from "framer-motion";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import {
  Package,
  Tag,
  Lock,
  Loader2,
  BadgePercent,
  TrendingDown,
  Clock,
} from "lucide-react";
import { usePageMeta } from "../lib/usePageMeta";
import { LoginForm } from "../components/LoginForm";

export function Products() {
  usePageMeta(
    "منتجاتنا | بيرجو",
    "تصفح منتجات بيرجو وخدمات الشحن بأسعار واضحة وشفافة.",
  );

  const user = useQuery(api.auth.loggedInUser);
  const products = useQuery(api.products.list);
  const promo = useQuery(api.promotions.get);

  if (user === undefined) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (user === null) {
    return (
      <div className="min-h-[80vh] bg-gradient-to-b from-blue-50 to-white flex items-center justify-center py-16">
        <div className="w-full max-w-md px-4">
          {/* شريط الخصومات — يظهر حتى قبل تسجيل الدخول */}
          {promo?.enabled && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-8 rounded-2xl bg-gradient-to-l from-red-600 to-rose-600 p-[2px] shadow-xl shadow-red-600/30"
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
          <div className="text-center mb-8">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-600/30">
              <Lock className="w-8 h-8" />
            </div>
            <h1 className="mt-5 text-3xl font-extrabold text-slate-900">
              المنتجات حصرية للعملاء
            </h1>
            <p className="mt-2 text-slate-600">
              سجّل الدخول لعرض منتجاتنا وتقديم طلبك
            </p>
          </div>
          <LoginForm />
        </div>
      </div>
    );
  }

  return (
    <div>
      <section className="bg-gradient-to-l from-blue-700 to-indigo-800 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="text-4xl sm:text-5xl font-extrabold text-white">
            منتجاتنا
          </h1>
          <p className="mt-4 text-lg text-blue-100 max-w-2xl mx-auto">
            تصفح منتجاتنا وخدماتنا بأسعار واضحة وشفافة.
          </p>
        </div>
      </section>

      <section className="bg-slate-50 py-16 min-h-[50vh]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* تنبيه نزول الأسعار — برتقالي مميز مع علامة خصم */}
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="mb-6 relative overflow-hidden rounded-2xl bg-gradient-to-l from-orange-500 via-orange-500 to-amber-500 p-[2px] shadow-xl shadow-orange-500/30"
          >
            <div className="rounded-2xl bg-gradient-to-l from-orange-50 via-amber-50 to-orange-50 px-5 py-5 sm:px-7 sm:py-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <div className="relative shrink-0">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-lg shadow-orange-500/40">
                    <BadgePercent className="w-7 h-7" />
                  </div>
                  <span className="absolute -top-1 -end-1 w-4 h-4 rounded-full bg-white ring-2 ring-orange-500" />
                </div>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg sm:text-xl font-extrabold text-orange-700">
                      الأسعار نزلت — خصومات لمدة محدودة
                    </h2>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-600 text-white text-[11px] font-bold">
                      <Clock className="w-3 h-3" />
                      عرض مؤقت
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm sm:text-base text-orange-800/90 leading-relaxed">
                    بعد شهرين من الاستقرار، قررنا نخفّض أسعار المنتجات ونعمل
                    خصومات إضافية لفترة محدودة — اطلب دلوقتي قبل ما العرض يخلص.
                  </p>
                </div>
                <div className="hidden lg:flex items-center gap-2 px-4 py-3 rounded-xl bg-white border border-orange-200 shadow-sm">
                  <TrendingDown className="w-5 h-5 text-orange-600" />
                  <div className="text-start">
                    <div className="text-[11px] font-semibold text-orange-500 uppercase tracking-wide">
                      سعر أقل
                    </div>
                    <div className="text-sm font-extrabold text-orange-700">
                      لفترة محدودة
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>

          {/* شريط العرض الخاص — يظهر طول ما الخصم مفعّل */}
          {promo?.enabled && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-8 rounded-2xl bg-gradient-to-l from-red-600 to-rose-600 p-[2px] shadow-xl shadow-red-600/30"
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
          {products === undefined && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[...Array(6)].map((_, i) => (
                <div
                  key={i}
                  className="animate-pulse rounded-2xl bg-white border border-slate-200 p-6"
                >
                  <div className="h-40 bg-slate-200 rounded-xl" />
                  <div className="mt-4 h-5 bg-slate-200 rounded w-3/4" />
                  <div className="mt-2 h-4 bg-slate-200 rounded w-full" />
                  <div className="mt-3 h-6 bg-slate-200 rounded w-1/3" />
                </div>
              ))}
            </div>
          )}

          {products && products.length === 0 && (
            <div className="text-center py-20">
              <div className="mx-auto w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center">
                <Package className="w-8 h-8 text-slate-400" />
              </div>
              <h3 className="mt-4 text-xl font-bold text-slate-900">
                لا توجد منتجات بعد
              </h3>
              <p className="mt-2 text-slate-600">
                سيتم إضافة المنتجات قريباً.
              </p>
            </div>
          )}

          {products && products.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {products.map((p, i) => (
                <motion.div
                  key={p._id}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.06 }}
                  className="group overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all"
                >
                  <div className="relative">
                    {p.image ? (
                      <div className="h-48 overflow-hidden">
                        <img
                          src={p.image}
                          alt={p.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      </div>
                    ) : (
                      <div className="h-48 bg-gradient-to-br from-blue-50 to-indigo-50 flex items-center justify-center">
                        <Package className="w-16 h-16 text-blue-300" />
                      </div>
                    )}
                    <span className="absolute top-3 start-3 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-gradient-to-l from-orange-500 to-amber-500 text-white text-xs font-extrabold shadow-lg shadow-orange-500/40">
                      <BadgePercent className="w-3.5 h-3.5" />
                      سعر مخفّض
                    </span>
                  </div>
                  <div className="p-6">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
                        <Tag className="w-3 h-3" />
                        {p.category}
                      </span>
                    </div>
                    <h2 className="mt-3 text-xl font-bold text-slate-900">
                      {p.name}
                    </h2>
                    <p className="mt-2 text-slate-600 leading-relaxed text-sm">
                      {p.description}
                    </p>
                    {p.unavailable && (
                      <div className="mt-3 flex items-start gap-2 text-red-600 text-sm font-semibold">
                        <span className="shrink-0 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center text-xs font-extrabold">
                          ✕
                        </span>
                        <span>المنتج غير متوفر حاليا، هيكون متوفر في خلال ٤٨ ساعة</span>
                      </div>
                    )}
                    <div className="mt-4 flex items-baseline gap-3">
                      <span className="text-2xl font-extrabold bg-gradient-to-l from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                        {p.price.toLocaleString("ar-EG")} ج.م
                      </span>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
