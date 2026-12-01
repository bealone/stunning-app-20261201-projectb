import { useState } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import { toast } from "sonner";
import { LogIn, Loader2 } from "lucide-react";

/**
 * نموذج تسجيل دخول فقط (بدون خيار إنشاء حساب).
 * التسجيل يتم من لوحة التحكم فقط بواسطة الأدمن.
 */
export function LoginForm() {
  const { signIn } = useAuthActions();
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    const formData = new FormData(e.target as HTMLFormElement);
    formData.set("flow", "signIn");
    try {
      await signIn("password", formData);
    } catch (error: any) {
      let msg = "تعذر تسجيل الدخول، تحقق من بياناتك";
      if (error?.message?.includes("InvalidAccountId")) {
        msg = "لا يوجد حساب بهذا الاسم — تأكد من كتابة اسم المستخدم صحيحاً";
      } else if (
        error?.message?.includes("InvalidSecret") ||
        error?.message?.includes("Invalid password")
      ) {
        msg = "كلمة المرور غير صحيحة";
      } else if (error?.message?.includes("TooManyFailedAttempts")) {
        msg = "محاولات كثيرة فاشلة — انتظر قليلاً ثم حاول مرة أخرى";
      }
      toast.error(msg);
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-2 text-right">
          اسم المستخدم
        </label>
        <input
          type="text"
          name="email"
          placeholder="اسم المستخدم"
          required
          dir="ltr"
          autoCapitalize="none"
          autoCorrect="off"
          className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all text-left lowercase"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700 mb-2 text-right">
          كلمة المرور
        </label>
        <input
          type="password"
          name="password"
          placeholder="••••••••"
          required
          dir="ltr"
          className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all text-left"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-600/30 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {submitting ? (
          <Loader2 className="w-5 h-5 animate-spin" />
        ) : (
          <LogIn className="w-5 h-5" />
        )}
        {submitting ? "جارٍ الدخول..." : "تسجيل الدخول"}
      </button>
    </form>
  );
}
