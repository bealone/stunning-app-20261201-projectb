import { useEffect, useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import { Bell, BellOff, ShieldCheck, Truck, User, Headphones, Save } from "lucide-react";

type Settings = {
  adminEnabled: boolean;
  courierEnabled: boolean;
  customerEnabled: boolean;
  supportEnabled: boolean;
};

const ROWS: { key: keyof Settings; label: string; hint: string; icon: typeof Bell }[] = [
  {
    key: "adminEnabled",
    label: "إشعارات الإدارة",
    hint: "تنبيهات الطلبات الجديدة والطلبات المعلّقة",
    icon: ShieldCheck,
  },
  {
    key: "courierEnabled",
    label: "إشعارات المناديب",
    hint: "تنبيهات الطلبات المسندة للمندوب",
    icon: Truck,
  },
  {
    key: "customerEnabled",
    label: "إشعارات العملاء",
    hint: "تحديثات حالة الطلب للعميل",
    icon: User,
  },
  {
    key: "supportEnabled",
    label: "إشعارات الدعم",
    hint: "تنبيهات المحادثات والطلبات الواردة",
    icon: Headphones,
  },
];

export function NotifySettingsPanel() {
  const saved = useQuery(api.notifySettings.get);
  const save = useMutation(api.notifySettings.save);
  const muteAll = useMutation(api.notifySettings.muteAll);

  const [form, setForm] = useState<Settings>({
    adminEnabled: true,
    courierEnabled: true,
    customerEnabled: true,
    supportEnabled: true,
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (saved) setForm(saved);
  }, [saved]);

  const allOff =
    !form.adminEnabled &&
    !form.courierEnabled &&
    !form.customerEnabled &&
    !form.supportEnabled;

  const onSave = async () => {
    setBusy(true);
    try {
      await save(form);
      toast.success("تم حفظ إعدادات الإشعارات");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حدث خطأ ما");
    } finally {
      setBusy(false);
    }
  };

  const onMuteAll = async () => {
    setBusy(true);
    try {
      await muteAll({});
      setForm({
        adminEnabled: false,
        courierEnabled: false,
        customerEnabled: false,
        supportEnabled: false,
      });
      toast.success("تم إيقاف كل إشعارات الموقع");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "حدث خطأ ما");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-gray-200 bg-gradient-to-b from-white to-gray-50 p-6 shadow-sm">
        <div className="flex items-start gap-4">
          <span
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg ${
              allOff ? "bg-red-100 text-red-600" : "bg-blue-100 text-blue-600"
            }`}
          >
            {allOff ? <BellOff className="h-6 w-6" /> : <Bell className="h-6 w-6" />}
          </span>
          <div>
            <h2 className="text-xl font-semibold text-gray-900">إشعارات الموقع</h2>
            <p className="mt-1 text-sm text-gray-500">
              من هنا تتحكم في الإشعارات اللي بيبعتها موقع بيرجو نفسه. لو قفلت دور،
              مفيش أي إشعار هيوصله من الموقع.
            </p>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 shadow-sm">
        <div className="divide-y divide-gray-100 bg-white">
          {ROWS.map((row) => {
            const Icon = row.icon;
            const on = form[row.key];
            return (
              <div
                key={row.key}
                className="flex items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-gray-50"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                      on ? "bg-blue-50 text-blue-600" : "bg-gray-100 text-gray-400"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-semibold text-gray-900">{row.label}</p>
                    <p className="text-sm text-gray-500">{row.hint}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, [row.key]: !f[row.key] }))}
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                    on ? "bg-blue-600" : "bg-gray-300"
                  }`}
                  aria-label={row.label}
                >
                  <span
                    className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      on ? "start-6" : "start-1"
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onSave}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 font-semibold text-white shadow-lg transition-all hover:scale-105 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          حفظ الإعدادات
        </button>
        <button
          type="button"
          onClick={onMuteAll}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-lg border-2 border-red-200 bg-white px-5 py-2.5 font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
        >
          <BellOff className="h-4 w-4" />
          إيقاف كل الإشعارات
        </button>
      </div>

      <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
        ملاحظة: الإيميلات والإشعارات اللي جاية من ستانينج أو من ليلى مش بتتوقف من هنا —
        دي بتتظبط من إعدادات حسابك في ستانينج.
      </p>
    </div>
  );
}
