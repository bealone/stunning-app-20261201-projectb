import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Ship,
  Plane,
  Truck,
  ShieldCheck,
  Clock,
  Globe2,
  ArrowLeft,
  Package,
  Boxes,
} from "lucide-react";
import { usePageMeta } from "../lib/usePageMeta";

const heroVideo =
  "https://videos.pexels.com/video-files/11870833/11870833-hd_1280_720_24fps.mp4";

const stats = [
  { value: "+15", label: "عاماً من الخبرة" },
  { value: "+120", label: "وجهة حول العالم" },
  { value: "+50K", label: "شحنة سنوياً" },
  { value: "99.8%", label: "نسبة التسليم في الوقت" },
];

const services = [
  {
    icon: Ship,
    title: "الشحن البحري",
    desc: "نقل الحاويات والبضائع الضخمة عبر الموانئ العالمية بأفضل الأسعار وأعلى درجات الأمان.",
  },
  {
    icon: Plane,
    title: "الشحن الجوي",
    desc: "توصيل سريع للشحنات العاجلة والحساسة إلى أي مطار في العالم خلال أيام قليلة.",
  },
  {
    icon: Truck,
    title: "الشحن البري",
    desc: "شبكة نقل بري واسعة تغطي المملكة ودول الخليج بشاحنات حديثة ومجهزة.",
  },
  {
    icon: ShieldCheck,
    title: "التخليص الجمركي",
    desc: "فريق متخصص يتولى جميع إجراءات التخليص الجمركي بسرعة وسلاسة دون عناء.",
  },
  {
    icon: Package,
    title: "التغليف والتعبئة",
    desc: "خدمات تغليف احترافية تحمي بضائعكم من أي ضرر أثناء الرحلة.",
  },
  {
    icon: Boxes,
    title: "التخزين",
    desc: "مستودعات آمنة ومجهزة لتخزين بضائعكم لفترات قصيرة أو طويلة.",
  },
];

const features = [
  {
    icon: Clock,
    title: "تسليم في الموعد",
    desc: "نلتزم بمواعيد التسليم بدقة متناهية.",
  },
  {
    icon: Globe2,
    title: "تغطية عالمية",
    desc: "نصل إلى أكثر من 120 وجهة حول العالم.",
  },
  {
    icon: ShieldCheck,
    title: "أمان تام",
    desc: "تأمين شامل على جميع الشحنات.",
  },
];

export function Home() {
  usePageMeta(
    "بيرجو | شركة الشحن الرائدة",
    "بيرجو لخدمات الشحن والتوصيل — حلول شحن بري وبحري وجوي موثوقة وسريعة في جميع أنحاء المملكة والعالم.",
  );

  return (
    <div>
      {/* Hero */}
      <section className="relative min-h-[90vh] flex items-center overflow-hidden">
        <video
          autoPlay
          loop
          muted
          playsInline
          src={heroVideo}
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-l from-slate-950/90 via-slate-900/70 to-blue-950/60" />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 w-full">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="max-w-2xl"
          >
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-sm text-blue-100 text-sm font-medium border border-white/20">
              <ShieldCheck className="w-4 h-4" />
              شريكك الموثوق في عالم الشحن
            </span>
            <h1 className="mt-6 text-4xl sm:text-5xl lg:text-6xl font-extrabold text-white leading-tight">
              نوصلك إلى العالم
              <span className="block bg-gradient-to-l from-blue-400 to-indigo-300 bg-clip-text text-transparent">
                بسرعة وأمان
              </span>
            </h1>
            <p className="mt-6 text-lg text-slate-200 leading-relaxed">
              بيرجو تقدم حلول شحن متكاملة برية وبحرية وجوية، مع تتبع لحظي
              لشحناتك وخدمة عملاء على مدار الساعة.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to="/portal"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-amber-950 bg-gradient-to-r from-amber-400 to-yellow-500 shadow-xl shadow-amber-500/40 hover:from-amber-500 hover:to-yellow-600 hover:scale-105 transition-all"
              >
                تسجيل الدخول
                <ArrowLeft className="w-5 h-5" />
              </Link>
              <Link
                to="/services"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-semibold text-white bg-white/10 backdrop-blur-sm border border-white/30 hover:bg-white/20 transition-all"
              >
                اكتشف خدماتنا
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Stats */}
      <section className="bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {stats.map((s, i) => (
              <motion.div
                key={s.label}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="text-center p-6 rounded-2xl bg-gradient-to-b from-slate-50 to-white border border-slate-200 shadow-sm"
              >
                <div className="text-3xl sm:text-4xl font-extrabold bg-gradient-to-l from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                  {s.value}
                </div>
                <div className="mt-2 text-sm text-slate-600 font-medium">
                  {s.label}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Services */}
      <section className="bg-slate-50 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
              خدماتنا المتكاملة
            </h2>
            <p className="mt-4 text-lg text-slate-600 max-w-2xl mx-auto">
              نقدم مجموعة شاملة من حلول الشحن المصممة لتلبية احتياجات أعمالكم
              مهما كان حجمها.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {services.map((s, i) => (
              <motion.div
                key={s.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className="group p-7 rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all"
              >
                <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-600/20 group-hover:scale-110 transition-transform">
                  <s.icon className="w-7 h-7" />
                </div>
                <h3 className="mt-5 text-xl font-bold text-slate-900">
                  {s.title}
                </h3>
                <p className="mt-3 text-slate-600 leading-relaxed">{s.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="bg-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
              لماذا تختار بيرجو؟
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {features.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="text-center p-8 rounded-2xl bg-gradient-to-b from-blue-50 to-white border border-blue-100"
              >
                <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-600/30">
                  <f.icon className="w-8 h-8" />
                </div>
                <h3 className="mt-5 text-xl font-bold text-slate-900">
                  {f.title}
                </h3>
                <p className="mt-3 text-slate-600">{f.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative py-20 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-l from-blue-700 to-indigo-800" />
        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white">
            جاهز لشحن بضاعتك؟
          </h2>
          <p className="mt-4 text-lg text-blue-100">
            تواصل معنا اليوم واحصل على عرض سعر مخصص خلال 24 ساعة.
          </p>
          <Link
            to="/contact"
            className="mt-8 inline-flex items-center gap-2 px-8 py-4 rounded-xl font-semibold text-blue-700 bg-white shadow-xl hover:scale-105 transition-all"
          >
            اطلب عرض سعر
            <ArrowLeft className="w-5 h-5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
