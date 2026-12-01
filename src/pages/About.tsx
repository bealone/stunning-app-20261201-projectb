import { motion } from "framer-motion";
import {
  Target,
  Eye,
  Heart,
  Award,
  Users,
  Globe2,
  ShieldCheck,
} from "lucide-react";
import { usePageMeta } from "../lib/usePageMeta";

const teamImg =
  "https://polished-pony-114.convex.cloud/api/storage/52b338a5-70f8-4669-a093-0438e1e5939e";

const values = [
  {
    icon: Target,
    title: "رسالتنا",
    desc: "تقديم حلول شحن موثوقة وسريعة تربط عملاءنا بالعالم، مع التزام كامل بالجودة والاحترافية.",
  },
  {
    icon: Eye,
    title: "رؤيتنا",
    desc: "أن نكون الشركة الرائدة في مجال الشحن والخدمات اللوجستية في المنطقة بحلول عام 2030.",
  },
  {
    icon: Heart,
    title: "قيمنا",
    desc: "النزاهة، الالتزام، الابتكار، ورضا العملاء هي الركائز التي نبني عليها نجاحنا.",
  },
];

const highlights = [
  { icon: Award, value: "+15", label: "عاماً من الخبرة" },
  { icon: Users, value: "+500", label: "عميل سعيد" },
  { icon: Globe2, value: "+120", label: "وجهة عالمية" },
  { icon: ShieldCheck, value: "99.8%", label: "نسبة النجاح" },
];

export function About() {
  usePageMeta(
    "من نحن | بيرجو",
    "تعرف على بيرجو — شركة شحن رائدة بخبرة تتجاوز 15 عاماً في تقديم حلول لوجستية متكاملة.",
  );

  return (
    <div>
      <section className="bg-gradient-to-l from-blue-700 to-indigo-800 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="text-4xl sm:text-5xl font-extrabold text-white">
            من نحن
          </h1>
          <p className="mt-4 text-lg text-blue-100 max-w-2xl mx-auto">
            قصة نجاح بدأت قبل أكثر من 15 عاماً وما زالت مستمرة.
          </p>
        </div>
      </section>

      <section className="bg-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
            >
              <h2 className="text-3xl font-extrabold text-slate-900">
                شركة شحن بخبرة عالمية
              </h2>
              <p className="mt-5 text-lg text-slate-600 leading-relaxed">
                تأسست بيرجو بهدف واحد واضح: جعل الشحن أسهل وأكثر موثوقية
                للجميع. على مدى أكثر من 15 عاماً، نمونا من شركة محلية صغيرة إلى
                مزود خدمات لوجستية متكامل يخدم مئات العملاء في جميع أنحاء
                العالم.
              </p>
              <p className="mt-4 text-lg text-slate-600 leading-relaxed">
                اليوم، نفخر بفريق من الخبراء المتخصصين، وأسطول حديث من الشاحنات،
                وشبكة شراكات عالمية تمكننا من تقديم خدمة لا مثيل لها في السرعة
                والموثوقية والأمان.
              </p>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="relative"
            >
              <img
                src={teamImg}
                alt="فريق عمل بيرجو"
                className="rounded-2xl shadow-2xl w-full object-cover"
              />
              <div className="absolute -bottom-6 -right-6 bg-gradient-to-br from-blue-600 to-indigo-600 text-white rounded-2xl p-6 shadow-xl">
                <div className="text-3xl font-extrabold">+15</div>
                <div className="text-sm text-blue-100">عاماً من التميز</div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      <section className="bg-slate-50 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {values.map((v, i) => (
              <motion.div
                key={v.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="p-8 rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-lg transition-all"
              >
                <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-600/20">
                  <v.icon className="w-7 h-7" />
                </div>
                <h3 className="mt-5 text-xl font-bold text-slate-900">
                  {v.title}
                </h3>
                <p className="mt-3 text-slate-600 leading-relaxed">{v.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {highlights.map((h, i) => (
              <motion.div
                key={h.label}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className="text-center p-6 rounded-2xl bg-gradient-to-b from-blue-50 to-white border border-blue-100"
              >
                <div className="mx-auto w-12 h-12 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center">
                  <h.icon className="w-6 h-6" />
                </div>
                <div className="mt-4 text-3xl font-extrabold bg-gradient-to-l from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                  {h.value}
                </div>
                <div className="mt-1 text-sm text-slate-600 font-medium">
                  {h.label}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
