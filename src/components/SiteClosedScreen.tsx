import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { ShieldAlert, Lock, LogIn, X } from "lucide-react";
import { LoginForm } from "./LoginForm";

// شاشة الإيقاف الكامل — بتظهر لكل الزوار لما صاحب الصلاحية يقفل الموقع
// لكنها بتسمح لصاحب الصلاحية إنه يدخل من هنا ويرجّع الموقع
export function SiteClosedScreen() {
  const status = useQuery(api.siteControl.status);
  const isMaster = useQuery(api.siteControl.isMaster);
  const [loginOpen, setLoginOpen] = useState(false);

  // صاحب الصلاحية بيكمل استخدام الموقع عادي عشان يقدر يرجّعه
  if (isMaster) return null;

  // لسه بنحمّل الحالة — منعرضش حاجة عشان مفيش وميض
  if (status === undefined) return null;

  // الموقع شغال — مفيش شاشة إيقاف
  if (!status.closed) return null;

  const message =
    status.message?.trim() ||
    "الموقع متوقف مؤقتاً — بنعمل صيانة وهنرجع قريب جداً. شكراً لصبرك.";

  return (
    <div className="fixed inset-0 z-[9999] bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-lg text-center py-8">
        <div className="mx-auto w-20 h-20 rounded-3xl bg-gradient-to-br from-rose-600 to-red-700 text-white flex items-center justify-center shadow-2xl shadow-rose-900/50">
          <ShieldAlert className="w-10 h-10" />
        </div>

        <h1 className="mt-8 text-3xl sm:text-4xl font-extrabold text-white">
          الموقع متوقف مؤقتاً
        </h1>

        <p className="mt-4 text-lg text-slate-300 leading-relaxed">{message}</p>

        <div className="mt-8 inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 border border-white/15 text-slate-200 text-sm font-semibold">
          <Lock className="w-4 h-4" />
          كل الخدمات متوقفة لحد ما الإدارة ترجّعها
        </div>

        {/* دخول صاحب الصلاحية — عشان يقدر يرجّع الموقع من أي جهاز */}
        <div className="mt-10">
          {!loginOpen ? (
            <button
              onClick={() => setLoginOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl font-semibold text-slate-200 bg-white/10 border border-white/20 hover:bg-white/20 transition-all"
            >
              <LogIn className="w-4 h-4" />
              دخول الإدارة
            </button>
          ) : (
            <div className="relative mx-auto max-w-md text-start">
              <button
                onClick={() => setLoginOpen(false)}
                className="absolute -top-2 left-0 z-10 p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="rounded-2xl bg-white p-6 shadow-2xl">
                <LoginForm />
              </div>
            </div>
          )}
        </div>

        <p className="mt-8 text-sm text-slate-500">بيرجو — خدمة التوصيل</p>
      </div>
    </div>
  );
}
