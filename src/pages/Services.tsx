import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import {
  Ship,
  Plane,
  Truck,
  ShieldCheck,
  Package,
  Boxes,
  ArrowLeft,
  Check,
} from "lucide-react";
import { usePageMeta } from "../lib/usePageMeta";

const seaImg =
  "https://polished-pony-114.convex.cloud/api/storage/35fdf9c5-2d74-463f-944d-afc8ddced083";
const truckImg =
  "https://polished-pony-114.convex.cloud/api/storage/5d665a59-684e-4a80-b4f1-a49f8fa870d0";
const airImg =
  "https://polished-pony-114.convex.cloud/api/storage/42468124-fd29-43be-864d-cd84209e34b3";
const warehouseImg =
  "https://polished-pony-114.convex.cloud/api/storage/45f04079-67ce-4130-a1bf-43fb29b4884e";

const services = [
  {
    icon: Ship,
    title: "الشحن البحري",
    img: seaImg,
    desc: "الحل الأمثل للبضائع الضخمة والثقيلة. ننقل حاوياتكم عبر الموانئ العالمية بأفضل الأسعار التنافسية.",
    points: [
      "شحن حاويات كاملة (FCL) وجزئية (LCL)",
      "تغطية جميع الموانئ الرئيسية",
      "أسعار تنافسية للشحنات الكبيرة",
      "تتبع لحظي لمسار الحاوية",
    ],
  },
  {
    icon: Plane,
    title: "الشحن الجوي",
    img: airImg,
    desc: "أسرع وسيلة لشحن البضائع العاجلة والحساسة. نضمن وصول شحنتك خلال أيام قليلة إلى أي مطار.",
    points: [
      "توصيل سريع خلال 2-5 أيام",
      "مثالي للبضائع الحساسة والعاجلة",
      "شراكات مع كبرى شركات الطيران",
      "تغليف خاص للشحنات الهشة",
    ],
  },
  {
    icon: Truck,
    title: "الشحن البري",
    img: truckImg,
    desc: "شبكة نقل بري واسعة تغطي المملكة ودول الخليج بشاحنات حديثة ومجهزة بأحدث التقنيات.",
    points: [
      "تغطية شاملة للمملكة والخليج",
      "أسطول شاحنات حديث ومجهز",
      "جدولة مرنة تناسب احتياجك",
      "تسليم من الباب إلى الباب",
    ],
  },
  {
    icon: ShieldCheck,
    title: "التخليص الجمركي",
    img: warehouseImg,
    desc: "فريق متخصص يتولى جميع إجراءات التخليص الجمركي بسرعة وسلاسة، لتصل بضاعتك دون تأخير.",
    points: [
      "إجراءات تخليص سريعة",
      "خبرة في جميع الأنظمة الجمركية",
      "استشارات جمركية مجانية",
      "متابعة كاملة حتى الإفراج",
    ],
  },
  {
    icon: Package,
    title: "التغليف والتعبئة",
    img: warehouseImg,
    desc: "خدمات تغليف احترافية تحمي بضائعكم من أي ضرر أثناء الرحلة، بمواد عالية الجودة.",
    points: [
      "مواد تغليف عالية الجودة",
      "تغليف خاص للبضائع الهشة",
      "صناديق خشبية للشحنات الثقيلة",
      "فحص شامل قبل الشحن",
    ],
  },
  {
    icon: Boxes,
    title: "التخزين",
    img: warehouseImg,
    desc: "مستودعات آمنة ومجهزة لتخزين بضائعكم لفترات قصيرة أو طويلة، مع أنظمة مراقبة حديثة.",
    points: [
      "مستودعات آمنة ومكيفة",
      "أنظمة مراقبة على مدار الساعة",
      "مرونة في فترات التخزين",
      "إدارة مخزون متكاملة",
    ],
  },
];

export function Services() {
  usePageMeta(
    "خدماتنا | بيرجو",
    "استكشف خدمات الشحن المتكاملة من بيرجو — شحن بحري وجوي وبري وتخليص جمركي وتغليف وتخزين.",
  );

  return (
    <div>
      <section className="bg-gradient-to-l from-blue-700 to-indigo-800 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="text-4xl sm:text-5xl font-extrabold text-white">
            خدماتنا
          </h1>
          <p className="mt-4 text-lg text-blue-100 max-w-2xl mx-auto">
            حلول شحن متكاملة مصممة لتلبية جميع احتياجاتك اللوجستية.
          </p>
        </div>
      </section>

      <section className="bg-slate-50 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {services.map((s, i) => (
              <motion.div
                key={s.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className="group overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-xl transition-all"
              >
                <div className="relative h-52 overflow-hidden">
                  <img
                    src={s.img}
                    alt={s.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/70 to-transparent" />
                  <div className="absolute bottom-4 right-4 flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-white/20 backdrop-blur-sm text-white flex items-center justify-center">
                      <s.icon className="w-6 h-6" />
                    </div>
                    <h2 className="text-2xl font-bold text-white">{s.title}</h2>
                  </div>
                </div>
                <div className="p-6">
                  <p className="text-slate-600 leading-relaxed">{s.desc}</p>
                  <ul className="mt-5 space-y-2.5">
                    {s.points.map((p) => (
                      <li key={p} className="flex items-start gap-2 text-sm">
                        <Check className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                        <span className="text-slate-700">{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>
            ))}
          </div>

          <div className="mt-16 text-center">
            <Link
              to="/contact"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-xl shadow-blue-600/30 hover:scale-105 transition-all"
            >
              اطلب عرض سعر مخصص
              <ArrowLeft className="w-5 h-5" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
