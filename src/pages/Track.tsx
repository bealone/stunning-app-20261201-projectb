import { useState } from "react";
import { motion } from "framer-motion";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import {
  Search,
  Package,
  MapPin,
  Phone,
  User,
  Weight,
  CheckCircle2,
  Truck,
  Ship,
  Clock,
} from "lucide-react";
import { usePageMeta } from "../lib/usePageMeta";

const statusSteps = [
  { key: "تم الاستلام", label: "تم الاستلام", icon: Package },
  { key: "في الميناء", label: "في الميناء", icon: Ship },
  { key: "قيد النقل", label: "قيد النقل", icon: Truck },
  { key: "تم التسليم", label: "تم التسليم", icon: CheckCircle2 },
];

function statusIndex(status: string) {
  const idx = statusSteps.findIndex((s) => s.key === status);
  return idx === -1 ? 0 : idx;
}

export function Track() {
  usePageMeta(
    "تتبع الشحنة | بيرجو",
    "تتبع شحنتك لحظياً مع بيرجو — أدخل رقم التتبع لمعرفة حالة شحنتك وموقعها الحالي.",
  );

  const [trackingNumber, setTrackingNumber] = useState("");
  const [searched, setSearched] = useState("");

  const shipment = useQuery(
    api.shipments.track,
    searched ? { trackingNumber: searched } : "skip",
  );

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (trackingNumber.trim()) {
      setSearched(trackingNumber.trim());
    }
  };

  const currentIdx = shipment ? statusIndex(shipment.status) : 0;

  return (
    <div>
      <section className="bg-gradient-to-l from-blue-700 to-indigo-800 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="text-4xl sm:text-5xl font-extrabold text-white">
            تتبع شحنتك
          </h1>
          <p className="mt-4 text-lg text-blue-100 max-w-2xl mx-auto">
            أدخل رقم التتبع الخاص بك لمعرفة حالة شحنتك وموقعها الحالي لحظة بلحظة.
          </p>
        </div>
      </section>

      <section className="bg-slate-50 py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.form
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={onSubmit}
            className="flex flex-col sm:flex-row gap-3"
          >
            <div className="relative flex-1">
              <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="text"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="أدخل رقم التتبع (مثال: BRG-2024-0001)"
                className="w-full pl-4 pr-12 py-4 rounded-xl border-2 border-slate-200 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
              />
            </div>
            <button
              type="submit"
              className="px-8 py-4 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-600/30 hover:scale-105 transition-all"
            >
              تتبع
            </button>
          </motion.form>

          <p className="mt-4 text-center text-sm text-slate-500">
            جرّب رقم تتبع تجريبي:{" "}
            <button
              onClick={() => {
                setTrackingNumber("BRG-2024-0001");
                setSearched("BRG-2024-0001");
              }}
              className="font-semibold text-blue-600 hover:underline"
            >
              BRG-2024-0001
            </button>
          </p>

          {searched && shipment === undefined && (
            <div className="mt-10 flex justify-center">
              <div className="animate-pulse space-y-4 w-full">
                <div className="h-24 bg-slate-200 rounded-2xl" />
                <div className="h-40 bg-slate-200 rounded-2xl" />
              </div>
            </div>
          )}

          {searched && shipment === null && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mt-10 text-center py-16 rounded-2xl bg-white border border-slate-200"
            >
              <div className="mx-auto w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center">
                <Package className="w-8 h-8 text-slate-400" />
              </div>
              <h3 className="mt-4 text-xl font-bold text-slate-900">
                لم يتم العثور على الشحنة
              </h3>
              <p className="mt-2 text-slate-600">
                تأكد من رقم التتبع وحاول مرة أخرى.
              </p>
            </motion.div>
          )}

          {shipment && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-10 rounded-2xl bg-white border border-slate-200 shadow-lg overflow-hidden"
            >
              <div className="p-6 bg-gradient-to-l from-blue-600 to-indigo-600 text-white">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <div className="text-sm text-blue-100">رقم التتبع</div>
                    <div className="text-xl font-bold" dir="ltr">
                      {shipment.trackingNumber}
                    </div>
                  </div>
                  <span className="px-4 py-1.5 rounded-full bg-white/20 backdrop-blur-sm text-sm font-semibold">
                    {shipment.status}
                  </span>
                </div>
              </div>

              {/* Progress */}
              <div className="p-6">
                <div className="flex items-center justify-between">
                  {statusSteps.map((step, i) => {
                    const done = i <= currentIdx;
                    const active = i === currentIdx;
                    return (
                      <div
                        key={step.key}
                        className="flex flex-col items-center flex-1"
                      >
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                            done
                              ? "bg-blue-600 text-white"
                              : "bg-slate-100 text-slate-400"
                          } ${active ? "ring-4 ring-blue-100" : ""}`}
                        >
                          <step.icon className="w-5 h-5" />
                        </div>
                        <span
                          className={`mt-2 text-xs font-medium text-center ${
                            done ? "text-blue-700" : "text-slate-400"
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-4 h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-l from-blue-600 to-indigo-600 rounded-full transition-all duration-500"
                    style={{
                      width: `${(currentIdx / (statusSteps.length - 1)) * 100}%`,
                    }}
                  />
                </div>
              </div>

              {/* Details */}
              <div className="border-t border-slate-100 p-6 grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="flex items-start gap-3">
                  <User className="w-5 h-5 text-blue-600 mt-0.5" />
                  <div>
                    <div className="text-xs text-slate-500">المرسل</div>
                    <div className="font-semibold text-slate-900">
                      {shipment.senderName}
                    </div>
                    <div className="text-sm text-slate-600" dir="ltr">
                      {shipment.senderPhone}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <User className="w-5 h-5 text-blue-600 mt-0.5" />
                  <div>
                    <div className="text-xs text-slate-500">المستلم</div>
                    <div className="font-semibold text-slate-900">
                      {shipment.receiverName}
                    </div>
                    <div className="text-sm text-slate-600" dir="ltr">
                      {shipment.receiverPhone}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-blue-600 mt-0.5" />
                  <div>
                    <div className="text-xs text-slate-500">من</div>
                    <div className="font-semibold text-slate-900">
                      {shipment.origin}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-blue-600 mt-0.5" />
                  <div>
                    <div className="text-xs text-slate-500">إلى</div>
                    <div className="font-semibold text-slate-900">
                      {shipment.destination}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Weight className="w-5 h-5 text-blue-600 mt-0.5" />
                  <div>
                    <div className="text-xs text-slate-500">الوزن</div>
                    <div className="font-semibold text-slate-900">
                      {shipment.weight}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock className="w-5 h-5 text-blue-600 mt-0.5" />
                  <div>
                    <div className="text-xs text-slate-500">تاريخ الإنشاء</div>
                    <div className="font-semibold text-slate-900">
                      {new Date(shipment.createdAt).toLocaleDateString("ar-SA")}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </section>
    </div>
  );
}
