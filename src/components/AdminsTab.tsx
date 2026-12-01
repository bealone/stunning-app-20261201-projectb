import { useState } from "react";
import { motion } from "framer-motion";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import {
  ShieldCheck,
  UserPlus,
  Trash2,
  X,
  Phone,
  KeyRound,
  User,
  Crown,
  ShieldAlert,
} from "lucide-react";

const COUNTRY_CODES = [
  { code: "+20", label: "مصر" },
  { code: "+966", label: "السعودية" },
  { code: "+971", label: "الإمارات" },
  { code: "+965", label: "الكويت" },
  { code: "+974", label: "قطر" },
  { code: "+973", label: "البحرين" },
  { code: "+968", label: "عُمان" },
  { code: "+962", label: "الأردن" },
  { code: "+961", label: "لبنان" },
  { code: "+964", label: "العراق" },
  { code: "+218", label: "ليبيا" },
  { code: "+216", label: "تونس" },
  { code: "+213", label: "الجزائر" },
  { code: "+212", label: "المغرب" },
  { code: "+249", label: "السودان" },
  { code: "+1", label: "أمريكا" },
  { code: "+44", label: "بريطانيا" },
  { code: "+49", label: "ألمانيا" },
  { code: "+33", label: "فرنسا" },
];

type AdminForm = {
  name: string;
  username: string;
  password: string;
  phone: string;
  countryCode: string;
};

const emptyForm: AdminForm = {
  name: "",
  username: "",
  password: "",
  phone: "",
  countryCode: "+20",
};

export function AdminsTab() {
  const admins = useQuery(api.admins.list);
  const create = useAction(api.admins.createAdminAccount);
  const remove = useMutation(api.admins.removeAdmin);
  const changePassword = useAction(api.admins.changeAdminPassword);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<AdminForm>(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  const [pwTarget, setPwTarget] = useState<{
    userId: string;
    name: string;
  } | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  const openCreate = () => {
    setForm(emptyForm);
    setModalOpen(true);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("اسم الأدمن مطلوب");
      return;
    }
    if (!form.username.trim()) {
      toast.error("اسم المستخدم مطلوب");
      return;
    }
    if (form.password.length < 4) {
      toast.error("كلمة المرور يجب أن تكون 4 أحرف على الأقل");
      return;
    }
    setSubmitting(true);
    try {
      await create({
        name: form.name.trim(),
        username: form.username.trim(),
        password: form.password,
        phone: form.phone.trim()
          ? `${form.countryCode}${form.phone.trim()}`
          : undefined,
      });
      toast.success("تم إنشاء حساب الأدمن بكل الصلاحيات");
      setModalOpen(false);
      setForm(emptyForm);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const onDelete = async (userId: string) => {
    if (!confirm("هل أنت متأكد من حذف حساب الأدمن هذا نهائياً؟")) return;
    try {
      await remove({ userId: userId as any });
      toast.success("تم حذف حساب الأدمن");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    }
  };

  const onSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwTarget) return;
    if (newPassword.length < 4) {
      toast.error("كلمة المرور يجب أن تكون 4 أحرف على الأقل");
      return;
    }
    setSavingPw(true);
    try {
      await changePassword({
        userId: pwTarget.userId as any,
        newPassword,
      });
      toast.success("تم تغيير كلمة المرور");
      setPwTarget(null);
      setNewPassword("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <section className="bg-slate-50 py-12 min-h-[60vh]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-indigo-600" />
              حسابات الأدمن
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              كل حساب هنا بيدخل لوحة التحكم بكل الصلاحيات — أضف حساب جديد أو
              غيّر كلمة المرور.
            </p>
          </div>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 shadow-lg hover:scale-105 transition-all"
          >
            <UserPlus className="w-5 h-5" />
            إضافة حساب أدمن
          </button>
        </div>

        {admins === undefined && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[...Array(3)].map((_, i) => (
              <div
                key={i}
                className="animate-pulse h-40 bg-slate-200 rounded-2xl"
              />
            ))}
          </div>
        )}

        {admins && admins.length === 0 && (
          <div className="text-center py-20">
            <div className="mx-auto w-16 h-16 rounded-full bg-indigo-50 flex items-center justify-center">
              <ShieldCheck className="w-8 h-8 text-indigo-400" />
            </div>
            <h3 className="mt-4 text-xl font-bold text-slate-900">
              لا يوجد حسابات أدمن
            </h3>
            <p className="mt-2 text-slate-600">
              أضف أول حساب أدمن بكل الصلاحيات.
            </p>
          </div>
        )}

        {admins && admins.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {admins.map((a) => (
              <div
                key={a._id}
                className="rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all p-6"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center font-bold text-lg">
                      {(a.name || a.username || "أ").charAt(0)}
                    </div>
                    <div>
                      <div className="font-bold text-slate-900">
                        {a.name || "أدمن"}
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800">
                        <Crown className="w-3 h-3" />
                        {a.isMe ? "حسابك الحالي" : "أدمن — كل الصلاحيات"}
                      </span>
                      {a.username.trim().toLowerCase() === "vsrohost" && (
                        <span className="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800">
                          <ShieldAlert className="w-3 h-3" />
                          عنده زرار إيقاف الموقع
                        </span>
                      )}
                    </div>
                  </div>
                  {!a.isMe && (
                    <button
                      onClick={() => onDelete(a._id)}
                      className="p-2 rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors"
                      title="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="mt-5 space-y-2.5 text-sm">
                  <div className="flex items-center gap-2 text-slate-600">
                    <User className="w-4 h-4 text-indigo-500" />
                    <span dir="ltr">{a.username || "—"}</span>
                  </div>
                  {a.phone && (
                    <div className="flex items-center gap-2 text-slate-600">
                      <Phone className="w-4 h-4 text-indigo-500" />
                      <span dir="ltr">{a.phone}</span>
                    </div>
                  )}
                </div>

                <button
                  onClick={() => {
                    setPwTarget({ userId: a._id, name: a.name || a.username });
                    setNewPassword("");
                  }}
                  className="mt-5 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 transition-colors"
                >
                  <KeyRound className="w-4 h-4" />
                  تغيير كلمة المرور
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setModalOpen(false)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative z-10 w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-xl font-bold text-slate-900">
                إضافة حساب أدمن جديد
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={onSubmit} className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  اسم الأدمن
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all"
                  placeholder="الاسم الكامل"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    اسم المستخدم (للدخول)
                  </label>
                  <input
                    type="text"
                    required
                    value={form.username}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        username: e.target.value.toLowerCase(),
                      })
                    }
                    className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all"
                    placeholder="إنجليزي صغير فقط — مثال: admin2"
                    dir="ltr"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    حروف إنجليزية صغيرة فقط (بدون مسافات أو رموز)
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    كلمة المرور
                  </label>
                  <input
                    type="text"
                    required
                    value={form.password}
                    onChange={(e) =>
                      setForm({ ...form, password: e.target.value })
                    }
                    className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all"
                    placeholder="كلمة المرور"
                    dir="ltr"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  رقم الموبايل (اختياري)
                </label>
                <div className="flex gap-2">
                  <select
                    value={form.countryCode}
                    onChange={(e) =>
                      setForm({ ...form, countryCode: e.target.value })
                    }
                    className="px-3 py-3 rounded-lg border-2 border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all bg-white text-slate-700 font-semibold"
                    dir="ltr"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="flex-1 px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all"
                    placeholder="1XX XXX XXXX"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-indigo-50 border border-indigo-100 p-4 text-sm text-indigo-900">
                الحساب الجديد هيقدر يدخل لوحة التحكم ويدير كل حاجة: الطلبات،
                المناديب، العملاء، المناطق، الحسابات والإعدادات.
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 shadow-lg shadow-indigo-600/30 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? "جارٍ الإنشاء..." : "إنشاء حساب الأدمن"}
                </button>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-6 py-3 rounded-xl font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {pwTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setPwTarget(null)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative z-10 w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">
                كلمة مرور {pwTarget.name}
              </h2>
              <button
                onClick={() => setPwTarget(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={onSavePassword} className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  كلمة المرور الجديدة
                </label>
                <input
                  type="text"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all"
                  placeholder="4 أحرف على الأقل"
                  dir="ltr"
                />
              </div>
              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={savingPw}
                  className="flex-1 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 shadow-lg hover:scale-[1.02] transition-all disabled:opacity-50"
                >
                  {savingPw ? "جارٍ الحفظ..." : "حفظ كلمة المرور"}
                </button>
                <button
                  type="button"
                  onClick={() => setPwTarget(null)}
                  className="px-6 py-3 rounded-xl font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </section>
  );
}
