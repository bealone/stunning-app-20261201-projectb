import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import { LoginForm } from "../components/LoginForm";
import {
  Package,
  Plus,
  Pencil,
  Trash2,
  X,
  Tag,
  LayoutDashboard,
  Bike,
  Phone,
  MapPin,
  Map,
  Users,
  User,
  UserPlus,
  ClipboardList,
  Wallet,
  TrendingUp,
  CalendarDays,
  Settings,
  KeyRound,
  Lock,
  ChevronDown,
  ChevronUp,
  Truck,
  XCircle,
  CheckCircle2,
  Headphones,
  BadgePercent,
  Upload,
  FileSpreadsheet,
  Loader2,
  MessageCircle,
  Send,
  Mic,
  Play,
  Pause,
  Trash,
  CheckCheck,
  Search,
  ArrowRightLeft,
  Clock,
  AlertTriangle,
  PackageCheck,
  PhoneCall,
  ShieldCheck,
  ShieldAlert,
  Unlock,
  Bell,
} from "lucide-react";
import { DeliveredReport } from "../components/DeliveredReport";
import CallCheckTab from "../components/CallCheckTab";
import { CallGuardPanel } from "../components/CallGuardPanel";
import { AdminsTab } from "../components/AdminsTab";
import { SiteControlPanel } from "../components/SiteControlPanel";
import { CallSwitchPanel } from "../components/CallSwitchPanel";
import { NotifySettingsPanel } from "../components/NotifySettingsPanel";
import { usePageMeta } from "../lib/usePageMeta";
import { formatDateTime } from "../lib/utils";
import {
  waLink,
  waSendLink,
  waNumber,
  buildWelcomeText,
  isValidWaNumber,
  DEFAULT_WELCOME_MESSAGE,
} from "../lib/whatsapp";
import { AreaBoundsPicker } from "../components/AreaBoundsPicker";
import { PaginationBar } from "../components/PaginationBar";
import { usePagedOrders } from "../lib/usePagedOrders";
import * as XLSX from "xlsx";

// أيقونة واتساب (SVG مضمّن لأن lucide لا يوفر أيقونة واتساب موثوقة)
function WhatsAppIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

// تنظيف رقم الهاتف: نحتفظ بالأرقام وعلامة + فقط
function cleanPhone(raw: string): string {
  if (!raw) return "";
  let s = String(raw).trim();
  // لو الرقم مكتوب بصيغة علمية (مثل 1.00123E+10) نصلحه
  if (/^\d+(\.\d+)?[eE]\+?\d+$/.test(s)) {
    const num = Number(s);
    if (Number.isFinite(num)) {
      s = String(Math.round(num));
    }
  }
  // نزيل كل شيء غير الأرقام وعلامة +
  s = s.replace(/[^\d+]/g, "");
  // لو الرقم طويل جداً (أكثر من 15 رقم) غالباً فيه أخطاء — نرجعه كما هو
  return s;
}

// هل النص يبدو كرقم هاتف صالح؟
function looksLikePhone(s: string): boolean {
  const digits = s.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

// هل النص يحتوي على حروف (عربي أو إنجليزي)؟ — عشان نتأكد إنه اسم مش رقم تسلسلي
function hasLetters(s: string): boolean {
  return /[a-zA-Z\u0600-\u06FF]/.test(s);
}

// قراءة ملف (إكسيل xlsx/xls أو CSV نصي) واستخراج قائمة عملاء (اسم + رقم)
// ياخد الاسم والرقم بس ويتجاهل أي أعمدة تانية
async function readCustomersFromFile(
  file: File,
): Promise<{ name: string; phone: string }[]> {
  const buffer = await file.arrayBuffer();
  const fileName = file.name.toLowerCase();

  // لو الملف إكسيل حقيقي (xlsx/xls) نقرأه بمكتبة الإكسيل
  if (fileName.endsWith(".xlsx") || fileName.endsWith(".xls")) {
    const workbook = XLSX.read(buffer, { type: "array" });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!firstSheet) return [];

    // نحول الورقة لمصفوفة صفوف (كل صف = مصفوفة خلايا)
    const rows: any[][] = XLSX.utils.sheet_to_json(firstSheet, {
      header: 1,
      raw: false,
      defval: "",
    });

    // نحدد فهرس عمود الاسم وعمود الرقم من سطر العناوين
    let nameCol = -1;
    let phoneCol = -1;
    let dataStart = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length === 0) continue;
      const cells = row.map((c) => String(c ?? "").trim());
      let foundName = -1;
      let foundPhone = -1;
      cells.forEach((cell, idx) => {
        const c = cell.toLowerCase();
        // نزيل المسافات الزائدة والرموز عشان نقارن العنوان بدقة
        const normalized = c.replace(/\s+/g, " ").trim();
        if (
          /(اسم|الاسم|name|full name|fullname|العميل|customer|الاسم الكامل)/.test(
            normalized,
          ) &&
          foundName === -1
        ) {
          foundName = idx;
        }
        if (
          /(رقم|الهاتف|الموبايل|موبايل|تليفون|تلفون|phone|mobile|رقم الموبايل|رقم الهاتف)/.test(
            normalized,
          ) &&
          foundPhone === -1
        ) {
          foundPhone = idx;
        }
      });
      if (foundName !== -1 && foundPhone !== -1) {
        nameCol = foundName;
        phoneCol = foundPhone;
        dataStart = i + 1;
        break;
      }
    }

    const customers: { name: string; phone: string }[] = [];

    // لو لقينا أعمدة محددة، ناخد منها مباشرة
    if (nameCol !== -1 && phoneCol !== -1) {
      for (let i = dataStart; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length === 0) continue;
        const name = String(row[nameCol] ?? "").trim();
        const phone = cleanPhone(String(row[phoneCol] ?? ""));
        // الاسم لازم يحتوي على حروف (مش أرقام تسلسلية بس)
        if (name && phone && looksLikePhone(phone) && hasLetters(name)) {
          customers.push({ name, phone });
        }
      }
      if (customers.length > 0) return customers;
    }

    // لو مفيش سطر عناوين واضح، نستخدم التخمين الذكي
    for (const row of rows) {
      if (!row || row.length === 0) continue;
      // نحول كل خلية لنص وننظفها
      const cells = row.map((c) => String(c ?? "").trim()).filter(Boolean);
      if (cells.length === 0) continue;

      // نتخطى سطر العناوين (اسم/رقم/هاتف/موبايل...)
      const joined = cells.join(" ");
      if (
        /^(اسم|الاسم|name|full name|fullname|رقم|الهاتف|phone|mobile|موبايل|تليفون)/i.test(
          joined,
        )
      ) {
        continue;
      }

      // نبحث عن رقم الهاتف في الخلايا (أول خلية تشبه رقم هاتف)
      let phone = "";
      let name = "";
      for (const cell of cells) {
        const cleaned = cleanPhone(cell);
        if (!phone && cleaned && looksLikePhone(cleaned)) {
          phone = cleaned;
        }
      }

      // الاسم = أول خلية تحتوي على حروف (مش أرقام تسلسلية)
      for (const cell of cells) {
        const cleaned = cleanPhone(cell);
        if (!looksLikePhone(cleaned) && hasLetters(cell)) {
          name = cell;
          break;
        }
      }
      // لو الاسم والرقم في نفس الخلية (مثل "أحمد محمد 01012345678")
      // نستخرج الرقم وناخد باقي النص كاسم
      if (!name && phone) {
        for (const cell of cells) {
          const cleaned = cleanPhone(cell);
          if (cleaned === phone) {
            const withoutPhone = cell
              .replace(new RegExp(phone.replace(/[+]/g, "\\+")), "")
              .replace(/\d+/g, "")
              .trim();
            if (withoutPhone) {
              name = withoutPhone;
              break;
            }
          }
        }
      }
      // لو مفيش اسم نصي، ناخد أول خلية
      if (!name && cells.length > 0) {
        name = cells[0];
      }

      if (name && phone) {
        customers.push({ name, phone });
      }
    }

    return customers;
  }

  // لو الملف CSV أو نص عادي
  const text = new TextDecoder("utf-8").decode(buffer);
  let content = text;
  if (content.charCodeAt(0) === 0xfeff) {
    content = content.slice(1);
  }
  if (!content.trim()) return [];

  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const customers: { name: string; phone: string }[] = [];
  for (const line of lines) {
    if (
      /^(اسم|الاسم|name|full name|fullname|رقم|الهاتف|phone|mobile|موبايل|تليفون)/i.test(
        line,
      )
    ) {
      continue;
    }
    const parts = line.split(/[,;\t]/).map((p) => p.trim()).filter(Boolean);
    if (parts.length === 0) continue;

    let name = "";
    let phone = "";
    if (parts.length === 1) {
      const single = parts[0];
      const m = single.match(/^(.*?)(\+?\d[\d\s-]{6,})$/);
      if (m) {
        name = m[1].trim();
        phone = cleanPhone(m[2]);
      } else {
        name = single;
      }
    } else {
      // نبحث عن رقم في الأجزاء
      for (const p of parts) {
        const cleaned = cleanPhone(p);
        if (!phone && cleaned && looksLikePhone(cleaned)) {
          phone = cleaned;
        }
      }
      // الاسم = أول جزء يحتوي على حروف (مش أرقام تسلسلية)
      for (const p of parts) {
        const cleaned = cleanPhone(p);
        if (!looksLikePhone(cleaned) && hasLetters(p)) {
          name = p;
          break;
        }
      }
      if (!name) name = parts[0];
    }

    if (name && phone) {
      customers.push({ name, phone });
    }
  }

  return customers;
}

type ProductForm = {
  name: string;
  description: string;
  price: string;
  category: string;
  image: string;
};

const emptyProduct: ProductForm = {
  name: "",
  description: "",
  price: "",
  category: "",
  image: "",
};

type CourierForm = {
  name: string;
  email: string;
  password: string;
  phone: string;
  countryCode: string;
  areaIds: string[];
  status: string;
};

const emptyCourier: CourierForm = {
  name: "",
  email: "",
  password: "",
  phone: "",
  countryCode: "+20",
  areaIds: [],
  status: "متاح",
};

type CustomerForm = {
  name: string;
  email: string;
  password: string;
  phone: string;
  countryCode: string;
  dataGroup: string;
};

const emptyCustomer: CustomerForm = {
  name: "",
  email: "",
  password: "",
  phone: "",
  countryCode: "+20",
  dataGroup: "واتس مصطفي",
};

// مجموعات البيانات (الداتا) المتاحة للعملاء
const DATA_GROUPS = ["واتس مصطفي", "واتس MK", "واتس كريم"];

// قائمة أكواد الدول الشائعة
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
  { code: "+963", label: "سوريا" },
  { code: "+967", label: "اليمن" },
  { code: "+218", label: "ليبيا" },
  { code: "+216", label: "تونس" },
  { code: "+213", label: "الجزائر" },
  { code: "+212", label: "المغرب" },
  { code: "+249", label: "السودان" },
  { code: "+1", label: "أمريكا" },
  { code: "+44", label: "بريطانيا" },
  { code: "+49", label: "ألمانيا" },
  { code: "+33", label: "فرنسا" },
  { code: "+39", label: "إيطاليا" },
  { code: "+90", label: "تركيا" },
  { code: "+420", label: "التشيك" },
  { code: "+421", label: "سلوفاكيا" },
  { code: "+7", label: "روسيا" },
  { code: "+375", label: "روسيا البيضاء" },
  { code: "+995", label: "جورجيا" },
  { code: "+374", label: "أرمينيا" },
  { code: "+994", label: "أذربيجان" },
  { code: "+998", label: "أوزبكستان" },
  { code: "+77", label: "كازاخستان" },
  { code: "+48", label: "بولندا" },
  { code: "+40", label: "رومانيا" },
  { code: "+30", label: "اليونان" },
  { code: "+31", label: "هولندا" },
  { code: "+32", label: "بلجيكا" },
  { code: "+34", label: "إسبانيا" },
  { code: "+43", label: "النمسا" },
  { code: "+41", label: "سويسرا" },
  { code: "+46", label: "السويد" },
  { code: "+47", label: "النرويج" },
  { code: "+45", label: "الدنمارك" },
  { code: "+380", label: "أوكرانيا" },
  { code: "+92", label: "باكستان" },
  { code: "+91", label: "الهند" },
  { code: "+60", label: "ماليزيا" },
  { code: "+62", label: "إندونيسيا" },
  { code: "+86", label: "الصين" },
];

export function Admin() {
  usePageMeta(
    "لوحة التحكم | بيرجو",
    "إدارة منتجات بيرجو والمناديب والمناطق والعملاء من لوحة التحكم.",
  );

  const user = useQuery(api.auth.loggedInUser);
  // فحص الحساب على الخادم: لو اتحذف من لوحة التحكم بيتقفل فوراً
  const account = useQuery(api.accountGuard.myAccount);
  // صلاحية إيقاف الموقع — لحساب واحد بس
  const isMaster = useQuery(api.siteControl.isMaster);

  const [tab, setTab] = useState<
    | "products"
    | "couriers"
    | "areas"
    | "customers"
    | "orders"
    | "accounts"
    | "support"
    | "admins"
    | "siteControl"
    | "callSwitch"
    | "promotions"
    | "welcome"
    | "welcomeSent"
    | "delivered"
    | "callCheck"
    | "callGuard"
    | "notifications"
    | "settings"
  >("products");

  // حماية الصفحة: لو المستخدم لسه بيتحمّل، اعرض شاشة تحميل
  if (user === undefined || account === undefined || isMaster === undefined) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="animate-pulse h-10 w-10 rounded-full bg-blue-200" />
      </div>
    );
  }

  // لو مش أدمن، اعرض شاشة تسجيل الدخول بدل لوحة التحكم
  if (!user || !user.isAdmin || account.state === "removed") {
    return (
      <div className="min-h-[70vh] flex items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md">
          <LoginForm />
        </div>
      </div>
    );
  }

  return (
    <div>
      <section className="bg-gradient-to-l from-blue-700 to-indigo-800 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-white/20 backdrop-blur-sm text-white flex items-center justify-center">
              <LayoutDashboard className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
                لوحة التحكم
              </h1>
              <p className="text-blue-100 text-sm mt-1">
                إدارة المنتجات والمناديب والمناطق والعملاء
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-2">
            <button
              onClick={() => setTab("products")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                tab === "products"
                  ? "bg-white text-blue-700 shadow-lg"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <Package className="w-5 h-5" />
              المنتجات
            </button>
            <button
              onClick={() => setTab("couriers")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                tab === "couriers"
                  ? "bg-white text-blue-700 shadow-lg"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <Bike className="w-5 h-5" />
              المناديب
            </button>
            <button
              onClick={() => setTab("areas")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                tab === "areas"
                  ? "bg-white text-blue-700 shadow-lg"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <Map className="w-5 h-5" />
              المناطق
            </button>
            <button
              onClick={() => setTab("customers")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                tab === "customers"
                  ? "bg-white text-blue-700 shadow-lg"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <Users className="w-5 h-5" />
              العملاء
            </button>
            <button
              onClick={() => setTab("orders")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                tab === "orders"
                  ? "bg-white text-blue-700 shadow-lg"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <ClipboardList className="w-5 h-5" />
              الطلبات
              <CancelRequestsBadge />
            </button>
            <button
              onClick={() => setTab("accounts")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                tab === "accounts"
                  ? "bg-white text-blue-700 shadow-lg"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <Wallet className="w-5 h-5" />
              الحسابات
            </button>
            <button
              onClick={() => setTab("support")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                tab === "support"
                  ? "bg-white text-blue-700 shadow-lg"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <Headphones className="w-5 h-5" />
              الدعم
            </button>
            {isMaster && (
              <button
                onClick={() => setTab("admins")}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                  tab === "admins"
                    ? "bg-white text-blue-700 shadow-lg"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                <ShieldCheck className="w-5 h-5" />
                حسابات الأدمن
              </button>
            )}
            {isMaster && (
              <button
                onClick={() => setTab("siteControl")}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                  tab === "siteControl"
                    ? "bg-white text-rose-700 shadow-lg"
                    : "bg-rose-500/30 text-white hover:bg-rose-500/50"
                }`}
              >
                <ShieldAlert className="w-5 h-5" />
                التحكم الكامل في الموقع
              </button>
            )}
            {isMaster && (
              <button
                onClick={() => setTab("callSwitch")}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                  tab === "callSwitch"
                    ? "bg-white text-indigo-700 shadow-lg"
                    : "bg-indigo-500/30 text-white hover:bg-indigo-500/50"
                }`}
              >
                <PhoneCall className="w-5 h-5" />
                مفتاح المكالمات
              </button>
            )}
            <button
              onClick={() => setTab("promotions")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                tab === "promotions"
                  ? "bg-white text-blue-700 shadow-lg"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <BadgePercent className="w-5 h-5" />
              العروض والخصومات
            </button>
            <button
              onClick={() => setTab("welcome")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                tab === "welcome"
                  ? "bg-white text-blue-700 shadow-lg"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <MessageCircle className="w-5 h-5" />
              رسالة الترحيب
            </button>
            <button
              onClick={() => setTab("welcomeSent")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                tab === "welcomeSent"
                  ? "bg-white text-blue-700 shadow-lg"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <CheckCheck className="w-5 h-5" />
              تم إرسال الترحيب
            </button>
            <button
              onClick={() => setTab("delivered")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                tab === "delivered"
                  ? "bg-white text-blue-700 shadow-lg"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <PackageCheck className="w-5 h-5" />
              عدد الباكت المتسلمة
            </button>
            {isMaster && (
              <button
                onClick={() => setTab("callCheck")}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                  tab === "callCheck"
                    ? "bg-white text-blue-700 shadow-lg"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                <PhoneCall className="w-5 h-5" />
                اختبار الاتصال
              </button>
            )}
            <button
              onClick={() => setTab("callGuard")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                tab === "callGuard"
                  ? "bg-white text-blue-700 shadow-lg"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <ShieldCheck className="w-5 h-5" />
              حماية الاتصال
            </button>
            <button
              onClick={() => setTab("notifications")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                tab === "notifications"
                  ? "bg-white text-blue-700 shadow-lg"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <Bell className="w-5 h-5" />
              إشعارات الموقع
            </button>
            <button
              onClick={() => setTab("settings")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all ${
                tab === "settings"
                  ? "bg-white text-blue-700 shadow-lg"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <Settings className="w-5 h-5" />
              الإعدادات
            </button>
          </div>
        </div>
      </section>

      {tab === "products" && <ProductsTab />}
      {tab === "couriers" && <CouriersTab />}
      {tab === "areas" && <AreasTab />}
      {tab === "customers" && <CustomersTab />}
      {tab === "orders" && <OrdersTab />}
      {tab === "accounts" && <AccountsTab />}
      {tab === "support" && <SupportTab />}
      {tab === "admins" && isMaster && <AdminsTab />}
      {tab === "siteControl" && isMaster && <SiteControlPanel />}
      {tab === "callSwitch" && isMaster && <CallSwitchPanel />}
      {tab === "promotions" && <PromotionsTab />}
      {tab === "welcome" && <WelcomeTab />}
      {tab === "welcomeSent" && <WelcomeSentTab />}
      {tab === "delivered" && <DeliveredReport />}
      {tab === "callCheck" && isMaster && <CallCheckTab />}
      {tab === "callGuard" && <CallGuardPanel />}
      {tab === "notifications" && <NotifySettingsPanel />}
      {tab === "settings" && <SettingsTab />}
    </div>
  );
}

// شارة صغيرة بعدد طلبات الإلغاء اللي بانتظار موافقة الإدارة
function CancelRequestsBadge() {
  const counters = useQuery(api.orders.counters);
  const count = counters?.cancelRequests ?? 0;
  if (count === 0) return null;
  return (
    <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-rose-500 text-white text-xs font-bold">
      {count}
    </span>
  );
}

function ProductsTab() {
  const products = useQuery(api.products.list);
  const create = useMutation(api.products.create);
  const update = useMutation(api.products.update);
  const remove = useMutation(api.products.remove);
  const setUnavailable = useMutation(api.products.setUnavailable);

  const toggleLock = async (p: any) => {
    try {
      await setUnavailable({ id: p._id, unavailable: !p.unavailable });
      toast.success(p.unavailable ? "تم فتح المنتج للعملاء" : "تم قفل المنتج");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    }
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyProduct);
  const [submitting, setSubmitting] = useState(false);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyProduct);
    setModalOpen(true);
  };

  const openEdit = (p: any) => {
    setEditingId(p._id);
    setForm({
      name: p.name,
      description: p.description,
      price: String(p.price),
      category: p.category,
      image: p.image ?? "",
    });
    setModalOpen(true);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseFloat(form.price);
    if (isNaN(price) || price < 0) {
      toast.error("يرجى إدخال سعر صحيح");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        price,
        category: form.category.trim() || "عام",
        image: form.image.trim() || undefined,
      };
      if (editingId) {
        await update({ id: editingId as any, ...payload });
        toast.success("تم تحديث المنتج بنجاح");
      } else {
        await create(payload);
        toast.success("تمت إضافة المنتج بنجاح");
      }
      setModalOpen(false);
      setForm(emptyProduct);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const onDelete = async (id: string) => {
    if (!confirm("هل أنت متأكد من حذف هذا المنتج؟")) return;
    try {
      await remove({ id: id as any });
      toast.success("تم حذف المنتج");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    }
  };

  return (
    <section className="bg-slate-50 py-12 min-h-[60vh]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-slate-900">المنتجات</h2>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg hover:scale-105 transition-all"
          >
            <Plus className="w-5 h-5" />
            إضافة منتج
          </button>
        </div>

        {products === undefined && (
          <div className="space-y-4">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="animate-pulse h-24 bg-slate-200 rounded-2xl"
              />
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
            <p className="mt-2 text-slate-600">ابدأ بإضافة أول منتج لك الآن.</p>
          </div>
        )}

        {products && products.length > 0 && (
          <div className="rounded-2xl border border-slate-200 shadow-sm overflow-hidden bg-white">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gradient-to-b from-slate-50 to-slate-100">
                  <tr>
                    <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                      المنتج
                    </th>
                    <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                      الفئة
                    </th>
                    <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                      السعر
                    </th>
                    <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                      إجراءات
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr
                      key={p._id}
                      className="border-t border-slate-100 hover:bg-slate-50 transition-colors"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          {p.image ? (
                            <img
                              src={p.image}
                              alt={p.name}
                              className="w-12 h-12 rounded-lg object-cover"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-lg bg-blue-50 flex items-center justify-center">
                              <Package className="w-6 h-6 text-blue-400" />
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-slate-900">
                              {p.name}
                            </div>
                            <div className="text-xs text-slate-500 line-clamp-1 max-w-xs">
                              {p.description}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
                          <Tag className="w-3 h-3" />
                          {p.category}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-bold text-slate-900">
                          {p.price.toLocaleString("ar-EG")} ج.م
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => toggleLock(p)}
                            className={
                              p.unavailable
                                ? "p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                                : "p-2 rounded-lg text-slate-600 hover:bg-amber-50 hover:text-amber-700 transition-colors"
                            }
                            title={p.unavailable ? "فتح المنتج" : "قفل المنتج"}
                          >
                            {p.unavailable ? (
                              <Lock className="w-4 h-4" />
                            ) : (
                              <Unlock className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            onClick={() => openEdit(p)}
                            className="p-2 rounded-lg text-slate-600 hover:bg-blue-50 hover:text-blue-700 transition-colors"
                            title="تعديل"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onDelete(p._id)}
                            className="p-2 rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors"
                            title="حذف"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
                {editingId ? "تعديل المنتج" : "إضافة منتج جديد"}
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
                  اسم المنتج
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                  placeholder="مثال: شحن بحري 20 قدم"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  الوصف
                </label>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all resize-none"
                  placeholder="وصف مختصر للمنتج أو الخدمة"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    السعر (ج.م)
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={form.price}
                    onChange={(e) =>
                      setForm({ ...form, price: e.target.value })
                    }
                    className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    placeholder="0.00"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    الفئة
                  </label>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value })
                    }
                    className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    placeholder="مثال: شحن بحري"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  رابط الصورة (اختياري)
                </label>
                <input
                  type="url"
                  value={form.image}
                  onChange={(e) => setForm({ ...form, image: e.target.value })}
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                  placeholder="https://..."
                  dir="ltr"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-600/30 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting
                    ? "جارٍ الحفظ..."
                    : editingId
                      ? "حفظ التعديلات"
                      : "إضافة المنتج"}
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
    </section>
  );
}

function CouriersTab() {
  const couriers = useQuery(api.couriers.listLite);
  const areas = useQuery(api.areas.list);
  const create = useAction(api.users.createCourierAccount);
  const remove = useMutation(api.couriers.remove);
  const updateAreas = useMutation(api.users.updateCourierAreas);
  const updatePhone = useMutation(api.couriers.updatePhone);
  const changePassword = useAction(api.users.changeCourierPassword);

  // حسابات مناديب ظاهرة كعملاء — بنصلّحها من هنا
  const mismatched = useQuery(api.courierFix.listMismatched);
  const fixAccount = useMutation(api.courierFix.fixCourierAccount);
  const [fixingId, setFixingId] = useState<string | null>(null);

  const onFixAccount = async (row: any) => {
    if (
      !confirm(
        `تصحيح حساب «${row.name}» لمندوب وإخفاء طلباته الجارية من شاشته؟`,
      )
    )
      return;
    setFixingId(row.userId);
    try {
      const res = await fixAccount({ userId: row.userId });
      toast.success("تم تصحيح الحساب لمندوب", {
        description: `اتشال ${res.hidden} طلب جاري من شاشته — البيانات محفوظة في التقارير`,
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setFixingId(null);
    }
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<CourierForm>(emptyCourier);
  const [submitting, setSubmitting] = useState(false);

  const [editAreasId, setEditAreasId] = useState<string | null>(null);
  const [editAreaIds, setEditAreaIds] = useState<string[]>([]);
  const [savingAreas, setSavingAreas] = useState(false);
  // تعديل رقم المندوب
  const [editPhoneId, setEditPhoneId] = useState<string | null>(null);
  const [editPhoneName, setEditPhoneName] = useState("");
  const [editPhoneValue, setEditPhoneValue] = useState("");
  const [savingPhone, setSavingPhone] = useState(false);

  const [passwordCourier, setPasswordCourier] = useState<any>(null);
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  // حسابات مناديب اتحذفوا من القائمة لكن حساب الدخول بتاعهم لسه شغال
  const orphans = useQuery(api.courierCleanup.listOrphanCourierAccounts);
  const removeOrphan = useMutation(
    api.courierCleanup.removeOrphanCourierAccount,
  );
  const removeAllOrphans = useMutation(
    api.courierCleanup.removeAllOrphanCourierAccounts,
  );
  const [cleaningOrphans, setCleaningOrphans] = useState(false);

  // حسابات يتيمة (مندوب/عميل/دعم) لسه بتفتح رغم حذفها من لوحة التحكم
  // الفحص بيقرأ كل الحسابات (آلاف العملاء) — فبيشتغل بس لما الأدمن يطلبه
  const [checkStale, setCheckStale] = useState(false);
  const staleResult = useQuery(
    api.staleAccounts.listStaleAccounts,
    checkStale ? {} : "skip",
  );
  // لو الفحص فشل، بنعرض رسالة واضحة بدل ما الزرار يفضل شكله مش شغال
  const stale = staleResult instanceof Error ? undefined : staleResult;
  const staleError = staleResult instanceof Error;
  const removeStale = useMutation(api.staleAccounts.removeStaleAccount);
  const removeAllStale = useMutation(api.staleAccounts.removeAllStaleAccounts);
  const [cleaningStale, setCleaningStale] = useState(false);

  const onRemoveStale = async (row: any) => {
    if (
      !confirm(
        `حذف حساب الدخول «${row.username || row.name}» نهائياً؟ مش هيقدر يفتح حسابه تاني.`,
      )
    )
      return;
    try {
      await removeStale({ userId: row.userId });
      toast.success("تم حذف حساب الدخول نهائياً");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    }
  };

  const onRemoveAllStale = async () => {
    if (
      !confirm(
        "حذف كل الحسابات اليتيمة؟ أي حد منهم مش هيقدر يفتح حسابه تاني.",
      )
    )
      return;
    setCleaningStale(true);
    try {
      const res = await removeAllStale({});
      toast.success(`تم حذف ${res.removed} حساب دخول`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setCleaningStale(false);
    }
  };

  const onRemoveOrphan = async (row: any) => {
    if (
      !confirm(
        `حذف حساب الدخول «${row.username || row.name}» نهائياً؟ مش هيقدر يدخل بوابة المناديب تاني.`,
      )
    )
      return;
    try {
      await removeOrphan({ userId: row.userId });
      toast.success("تم حذف حساب الدخول");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    }
  };

  const onRemoveAllOrphans = async () => {
    if (
      !confirm(
        "حذف كل حسابات المناديب اللي مش موجودة في القائمة؟ مش هيقدروا يدخلوا بوابة المناديب تاني.",
      )
    )
      return;
    setCleaningOrphans(true);
    try {
      const res = await removeAllOrphans({});
      toast.success(`تم حذف ${res.removed} حساب دخول`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setCleaningOrphans(false);
    }
  };

  const openCreate = () => {
    setForm(emptyCourier);
    setModalOpen(true);
  };

  const openEditAreas = (c: any) => {
    setEditAreasId(c._id);
    setEditAreaIds(c.areaIds ?? []);
  };

  // فتح نافذة تعديل رقم المندوب
  const openEditPhone = (c: any) => {
    setEditPhoneId(c._id);
    setEditPhoneName(c.name);
    setEditPhoneValue(c.phone ?? "");
  };

  // حفظ رقم المندوب الجديد — بيحدّث سجل المندوب وكل طلباته الشغالة
  const savePhone = async () => {
    if (!editPhoneId) return;
    const clean = editPhoneValue.trim();
    if (!clean) {
      toast.error("اكتب رقم المندوب الأول");
      return;
    }
    setSavingPhone(true);
    try {
      const res = await updatePhone({
        courierId: editPhoneId as any,
        phone: clean,
      });
      toast.success(
        `تم تحديث رقم ${editPhoneName} — اتحدّث في ${res.ordersUpdated} طلب`,
      );
      setEditPhoneId(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "تعذر تحديث الرقم، حاول تاني",
      );
    } finally {
      setSavingPhone(false);
    }
  };

  const toggleEditArea = (areaId: string) => {
    setEditAreaIds((prev) =>
      prev.includes(areaId)
        ? prev.filter((id) => id !== areaId)
        : [...prev, areaId],
    );
  };

  const saveAreas = async () => {
    if (!editAreasId) return;
    setSavingAreas(true);
    try {
      const areaNames = editAreaIds
        .map((id) => areas?.find((a) => a._id === id)?.name ?? "")
        .filter(Boolean);
      await updateAreas({
        courierId: editAreasId as any,
        areas: areaNames,
        areaIds: editAreaIds as any,
      });
      toast.success("تم تحديث مناطق المندوب بنجاح");
      setEditAreasId(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setSavingAreas(false);
    }
  };

  const savePassword = async () => {
    if (!passwordCourier) return;
    if (newPassword.length < 4) {
      toast.error("كلمة المرور يجب أن تكون 4 أحرف على الأقل");
      return;
    }
    setSavingPassword(true);
    try {
      await changePassword({
        userId: passwordCourier.userId as any,
        newPassword,
      });
      toast.success("تم تغيير كلمة مرور المندوب بنجاح");
      setPasswordCourier(null);
      setNewPassword("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.areaIds.length === 0) {
      toast.error("اختر منطقة عمل واحدة على الأقل للمندوب");
      return;
    }
    if (!form.email || !form.password) {
      toast.error("الإيميل وكلمة المرور مطلوبان لإنشاء حساب المندوب");
      return;
    }
    setSubmitting(true);
    try {
      const areaNames = form.areaIds
        .map((id) => areas?.find((a) => a._id === id)?.name ?? "")
        .filter(Boolean);
      await create({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        phone: `${form.countryCode}${form.phone.trim()}`,
        areas: areaNames,
        areaIds: form.areaIds as any,
      });
      toast.success("تم إنشاء حساب المندوب بنجاح");
      setModalOpen(false);
      setForm(emptyCourier);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const toggleArea = (areaId: string) => {
    setForm((prev) => ({
      ...prev,
      areaIds: prev.areaIds.includes(areaId)
        ? prev.areaIds.filter((id) => id !== areaId)
        : [...prev.areaIds, areaId],
    }));
  };

  const onDelete = async (id: string) => {
    if (
      !confirm(
        "هل أنت متأكد من حذف هذا المندوب؟ حساب الدخول بتاعه هيتقفل نهائياً ومش هيقدر يفتح بوابة المناديب تاني.",
      )
    )
      return;
    try {
      await remove({ id: id as any });
      toast.success("تم حذف المندوب وقفل حسابه");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    }
  };

  return (
    <section className="bg-slate-50 py-12 min-h-[60vh]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-slate-900">المناديب</h2>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg hover:scale-105 transition-all"
          >
            <UserPlus className="w-5 h-5" />
            إضافة مندوب
          </button>
        </div>

        {couriers === undefined && (
          <div className="space-y-4">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="animate-pulse h-24 bg-slate-200 rounded-2xl"
              />
            ))}
          </div>
        )}

        {/* حسابات يتيمة لسه بتفتح رغم حذفها من لوحة التحكم */}
        {!checkStale ? (
          <button
            type="button"
            onClick={() => setCheckStale(true)}
            className="mb-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
          >
            فحص الحسابات اليتيمة (حسابات محذوفة لسه بتفتح)
          </button>
        ) : staleError ? (
          <div className="mb-4 rounded-xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            تعذر إكمال الفحص — اضغط الزر تاني. لو المشكلة استمرت، جرّب تحديث
            الصفحة.
          </div>
        ) : stale === undefined ? (
          <p className="mb-4 text-sm text-slate-500">جارٍ فحص الحسابات...</p>
        ) : stale.length === 0 ? (
          <p className="mb-4 text-sm text-emerald-700">
            لا توجد حسابات يتيمة — كل الحسابات سليمة
          </p>
        ) : null}
        {stale && stale.length > 0 && (
          <div className="mb-6 rounded-2xl border-2 border-red-300 bg-red-50 p-5">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 shrink-0 rounded-xl bg-gradient-to-br from-red-500 to-rose-600 text-white flex items-center justify-center shadow-lg shadow-red-600/30">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h3 className="font-extrabold text-red-900">
                  حسابات محذوفة لسه بتفتح
                </h3>
                <p className="mt-1 text-sm text-red-800">
                  الحسابات دي اتحذفت من لوحة التحكم لكن حساب الدخول بتاعها لسه
                  شغال — يعني صاحبها يقدر يفتح حسابه عادي. اضغط «حذف الحساب»
                  عشان يتقفل نهائياً.
                </p>
                <div className="mt-4 space-y-2">
                  {stale.map((row) => (
                    <div
                      key={row.userId}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl bg-white border border-red-200 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">
                          {row.name || "بدون اسم"}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          اسم المستخدم:{" "}
                          <span dir="ltr" className="font-semibold">
                            {row.username || "—"}
                          </span>{" "}
                          · {row.role}
                        </div>
                      </div>
                      <button
                        onClick={() => onRemoveStale(row)}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-white bg-gradient-to-r from-red-600 to-rose-600 shadow-lg shadow-red-600/30 hover:scale-105 transition-all shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                        حذف الحساب
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  onClick={onRemoveAllStale}
                  disabled={cleaningStale}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-red-800 bg-white border-2 border-red-300 hover:bg-red-100 transition-colors disabled:opacity-50"
                >
                  {cleaningStale ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                  حذف كل الحسابات دي
                </button>
              </div>
            </div>
          </div>
        )}

        {/* حسابات مناديب اتحذفوا من القائمة لكن حساب الدخول بتاعهم لسه شغال */}
        {orphans && orphans.length > 0 && (
          <div className="mb-6 rounded-2xl border-2 border-red-300 bg-red-50 p-5">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 shrink-0 rounded-xl bg-gradient-to-br from-red-500 to-rose-600 text-white flex items-center justify-center shadow-lg shadow-red-600/30">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h3 className="font-extrabold text-red-900">
                  حسابات مناديب محذوفة لسه بتفتح
                </h3>
                <p className="mt-1 text-sm text-red-800">
                  الحسابات دي مش موجودة في قائمة المناديب لكن حساب الدخول بتاعها
                  لسه شغال — يعني صاحبها يقدر يفتح بوابة المناديب. اضغط «حذف
                  الحساب» عشان يتقفل نهائياً.
                </p>
                <div className="mt-4 space-y-2">
                  {orphans.map((row) => (
                    <div
                      key={row.userId}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl bg-white border border-red-200 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">
                          {row.name || "بدون اسم"}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          اسم المستخدم:{" "}
                          <span dir="ltr" className="font-semibold">
                            {row.username || "—"}
                          </span>
                          {row.phone ? ` · ${row.phone}` : ""}
                        </div>
                      </div>
                      <button
                        onClick={() => onRemoveOrphan(row)}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-white bg-gradient-to-r from-red-600 to-rose-600 shadow-lg shadow-red-600/30 hover:scale-105 transition-all shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                        حذف الحساب
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  onClick={onRemoveAllOrphans}
                  disabled={cleaningOrphans}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-red-800 bg-white border-2 border-red-300 hover:bg-red-100 transition-colors disabled:opacity-50"
                >
                  {cleaningOrphans ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                  حذف كل الحسابات دي
                </button>
              </div>
            </div>
          </div>
        )}

        {/* تنبيه: حسابات مناديب مسجّلة كعملاء — بتظهر لها الطلبات كأنها عميلة */}
        {mismatched && mismatched.length > 0 && (
          <div className="mb-6 rounded-2xl border-2 border-amber-300 bg-amber-50 p-5">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 shrink-0 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-lg shadow-amber-600/30">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h3 className="font-extrabold text-amber-900">
                  حسابات مناديب مسجّلة كعملاء
                </h3>
                <p className="mt-1 text-sm text-amber-800">
                  الحسابات دي موجودة في قائمة المناديب لكن دورها في النظام «عميل»
                  — عشان كده بتشوف الطلبات كأنها عميلة. اضغط «تصحيح الحساب»
                  وهيتحول لمندوب وتتشال طلباته الجارية من شاشته.
                </p>
                <div className="mt-4 space-y-2">
                  {mismatched.map((row) => (
                    <div
                      key={row.userId}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl bg-white border border-amber-200 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">
                          {row.name}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          اسم المستخدم:{" "}
                          <span dir="ltr" className="font-semibold">
                            {row.username || "—"}
                          </span>{" "}
                          · الدور الحالي: {row.role} · {row.activeOrders} طلب
                          جاري
                        </div>
                      </div>
                      <button
                        onClick={() => onFixAccount(row)}
                        disabled={fixingId === row.userId}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-white bg-gradient-to-r from-amber-500 to-orange-600 shadow-lg shadow-amber-600/30 hover:scale-105 transition-all disabled:opacity-50 shrink-0"
                      >
                        {fixingId === row.userId ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Bike className="w-4 h-4" />
                        )}
                        تصحيح الحساب
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {couriers && couriers.length === 0 && (
          <div className="text-center py-20">
            <div className="mx-auto w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center">
              <Bike className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="mt-4 text-xl font-bold text-slate-900">
              لا يوجد مناديب بعد
            </h3>
            <p className="mt-2 text-slate-600">
              ابدأ بإضافة أول مندوب لك الآن.
            </p>
          </div>
        )}

        {couriers && couriers.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {couriers.map((c) => (
              <div
                key={c._id}
                className="rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-lg transition-all p-6"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-lg">
                      {c.name.charAt(0)}
                    </div>
                    <div>
                      <div className="font-bold text-slate-900">{c.name}</div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          c.status === "متاح"
                            ? "bg-green-100 text-green-800"
                            : c.status === "مشغول"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() =>
                        setPasswordCourier({
                          userId: c.userId,
                          name: c.name,
                          username: c.name,
                        })
                      }
                      className="p-2 rounded-lg text-slate-600 hover:bg-amber-50 hover:text-amber-700 transition-colors"
                      title="تغيير كلمة المرور"
                    >
                      <KeyRound className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => openEditAreas(c)}
                      className="p-2 rounded-lg text-slate-600 hover:bg-blue-50 hover:text-blue-700 transition-colors"
                      title="تعديل المناطق"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onDelete(c._id)}
                      className="p-2 rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors"
                      title="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-5 space-y-2.5 text-sm">
                  <div className="flex items-center gap-2 text-slate-600">
                    <Phone className="w-4 h-4 text-blue-500" />
                    <span dir="ltr">{c.phone || "مفيش رقم"}</span>
                    <button
                      onClick={() => openEditPhone(c)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors text-xs font-semibold"
                      title="تغيير رقم المندوب"
                    >
                      <Pencil className="w-3 h-3" />
                      تغيير الرقم
                    </button>
                    {c.phone && (
                      <a
                        href={waLink(c.phone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-green-50 text-green-700 hover:bg-green-100 transition-colors text-xs font-semibold"
                        title="فتح محادثة واتساب"
                      >
                        <WhatsAppIcon className="w-3.5 h-3.5" />
                        واتساب
                      </a>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-slate-600">
                    <User className="w-4 h-4 text-blue-500" />
                    <span className="text-slate-500">اسم المستخدم:</span>
                    <span dir="ltr" className="font-semibold text-slate-800">
                      {c.name ?? "—"}
                    </span>
                  </div>

                  <div className="flex items-start gap-2 text-slate-600">
                    <MapPin className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
                    <div className="flex flex-wrap gap-1.5">
                      {(c.areas && c.areas.length > 0
                        ? c.areas
                        : c.area
                          ? [c.area]
                          : []
                      ).map((a) => (
                        <span
                          key={a}
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold"
                        >
                          {a}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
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
                إضافة مندوب جديد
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
                  اسم المندوب
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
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
                    value={form.email}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        email: e.target.value.toLowerCase(),
                      })
                    }
                    className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    placeholder="إنجليزي صغير فقط — مثال: ahmed"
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
                    className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    placeholder="كلمة المرور"
                    dir="ltr"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  رقم الهاتف
                </label>
                <div className="flex gap-2">
                  <select
                    value={form.countryCode}
                    onChange={(e) =>
                      setForm({ ...form, countryCode: e.target.value })
                    }
                    className="px-3 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all bg-white text-slate-700 font-semibold"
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
                    required
                    value={form.phone}
                    onChange={(e) =>
                      setForm({ ...form, phone: e.target.value })
                    }
                    className="flex-1 px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    placeholder="1XX XXX XXXX"
                    dir="ltr"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  مناطق العمل (يمكن اختيار أكثر من منطقة)
                </label>
                <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 rounded-lg border-2 border-slate-200">
                  {areas?.map((a) => (
                    <label
                      key={a._id}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer transition-colors ${
                        form.areaIds.includes(a._id)
                          ? "bg-blue-50 border border-blue-300"
                          : "hover:bg-slate-50 border border-transparent"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={form.areaIds.includes(a._id)}
                        onChange={() => toggleArea(a._id)}
                        className="w-4 h-4 text-blue-600 rounded"
                      />
                      <span className="text-sm text-slate-700">{a.name}</span>
                    </label>
                  ))}
                </div>
                {areas && areas.length === 0 && (
                  <p className="text-sm text-slate-500 mt-2">
                    لا توجد مناطق بعد — أضف مناطق من تبويب "المناطق" أولاً.
                  </p>
                )}
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-600/30 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? "جارٍ الإنشاء..." : "إنشاء حساب المندوب"}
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

      {editAreasId && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setEditAreasId(null)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative z-10 w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-xl font-bold text-slate-900">
                تعديل مناطق المندوب
              </h2>
              <button
                onClick={() => setEditAreasId(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6">
              <label className="block text-sm font-medium text-slate-700 mb-2">
                اختر المناطق التي يعمل بها المندوب
              </label>
              <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto p-2 rounded-lg border-2 border-slate-200">
                {areas?.map((a) => (
                  <label
                    key={a._id}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer transition-colors ${
                      editAreaIds.includes(a._id)
                        ? "bg-blue-50 border border-blue-300"
                        : "hover:bg-slate-50 border border-transparent"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={editAreaIds.includes(a._id)}
                      onChange={() => toggleEditArea(a._id)}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                    <span className="text-sm text-slate-700">{a.name}</span>
                  </label>
                ))}
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  onClick={saveAreas}
                  disabled={savingAreas}
                  className="flex-1 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-600/30 hover:scale-[1.02] transition-all disabled:opacity-50"
                >
                  {savingAreas ? "جارٍ الحفظ..." : "حفظ المناطق"}
                </button>
                <button
                  onClick={() => setEditAreasId(null)}
                  className="px-6 py-3 rounded-xl font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {editPhoneId && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setEditPhoneId(null)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative z-10 w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-xl font-bold text-slate-900">
                تغيير رقم {editPhoneName}
              </h2>
              <button
                onClick={() => setEditPhoneId(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  رقم الموبايل الجديد
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={editPhoneValue}
                  onChange={(e) => setEditPhoneValue(e.target.value)}
                  placeholder="01012345678"
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none text-start"
                />
                <p className="mt-2 text-xs text-slate-500">
                  الرقم بيتحدّث في حساب المندوب وفي كل طلباته الشغالة — عشان
                  المكالمات تروح للرقم الجديد على طول.
                </p>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={savePhone}
                  disabled={savingPhone}
                  className="flex-1 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-600/30 hover:scale-[1.02] transition-all disabled:opacity-50"
                >
                  {savingPhone ? "جارٍ الحفظ..." : "حفظ الرقم"}
                </button>
                <button
                  onClick={() => setEditPhoneId(null)}
                  className="px-6 py-3 rounded-xl font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {passwordCourier && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setPasswordCourier(null)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative z-10 w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-xl font-bold text-slate-900">
                تغيير كلمة مرور المندوب
              </h2>
              <button
                onClick={() => setPasswordCourier(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-sm">
                <div className="flex items-center gap-2 text-slate-700">
                  <span className="text-slate-500">المندوب:</span>
                  <span className="font-semibold">{passwordCourier.name}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700">
                  <span className="text-slate-500">اسم المستخدم:</span>
                  <span dir="ltr" className="font-semibold">
                    {passwordCourier.username ?? "—"}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  كلمة المرور الجديدة
                </label>
                <input
                  type="text"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                  placeholder="أدخل كلمة المرور الجديدة"
                  dir="ltr"
                />
                <p className="mt-1 text-xs text-slate-500">
                  4 أحرف على الأقل
                </p>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={savePassword}
                  disabled={savingPassword}
                  className="flex-1 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-600/30 hover:scale-[1.02] transition-all disabled:opacity-50"
                >
                  {savingPassword ? "جارٍ الحفظ..." : "حفظ كلمة المرور"}
                </button>
                <button
                  onClick={() => setPasswordCourier(null)}
                  className="px-6 py-3 rounded-xl font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

    </section>
  );
}

function AreasTab() {
  const areas = useQuery(api.areas.list);
  const create = useMutation(api.areas.create);
  const remove = useMutation(api.areas.remove);
  const updateBounds = useMutation(api.areas.updateBounds);
  const setClosed = useMutation(api.areas.setClosed);

  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // إغلاق مؤقت لمنطقة أو كذا منطقة مع بعض
  const [selected, setSelected] = useState<string[]>([]);
  const [closing, setClosing] = useState(false);

  const toggleSelect = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const applyClosed = async (ids: string[], closed: boolean) => {
    if (ids.length === 0) return;
    setClosing(true);
    try {
      await setClosed({ ids: ids as any, closed });
      toast.success(
        closed
          ? `تم إغلاق ${ids.length} منطقة مؤقتاً — مفيش طلبات فيها دلوقتي`
          : `تم فتح ${ids.length} منطقة — الطلبات رجعت تاني`,
      );
      setSelected([]);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setClosing(false);
    }
  };

  // حالة تعديل نطاق منطقة معينة (عبر الخريطة التفاعلية)
  const [editingArea, setEditingArea] = useState<any>(null);
  const [savingBounds, setSavingBounds] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await create({ name: name.trim() });
      toast.success("تمت إضافة المنطقة بنجاح");
      setName("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const onDelete = async (id: string) => {
    if (!confirm("هل أنت متأكد من حذف هذه المنطقة؟")) return;
    try {
      await remove({ id: id as any });
      toast.success("تم حذف المنطقة");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    }
  };

  const openEdit = (a: any) => {
    setEditingArea(a);
  };

  const saveBounds = async (lat: number, lng: number, radiusKm: number) => {
    if (!editingArea) return;
    setSavingBounds(true);
    try {
      await updateBounds({
        id: editingArea._id as any,
        centerLat: lat,
        centerLng: lng,
        radiusKm,
      });
      toast.success("تم حفظ نطاق المنطقة بنجاح");
      setEditingArea(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setSavingBounds(false);
    }
  };

  return (
    <section className="bg-slate-50 py-12 min-h-[60vh]">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-bold text-slate-900 mb-2">المناطق</h2>
        <p className="text-sm text-slate-500 mb-6">
          حدد مركز ونطاق كل منطقة (بالكيلومتر) حتى لا يستطيع العميل اختيار منطقة وتحديد موقع خارج نطاقها.
          وتقدر تقفل أي منطقة مؤقتاً — العميل مش هيقدر يطلب فيها.
        </p>

        {/* إغلاق/فتح مجموعة مناطق مع بعض */}
        {areas && areas.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 mb-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900">
                  إغلاق مؤقت للمناطق
                </h3>
                <p className="text-sm text-slate-500 mt-1">
                  {selected.length === 0
                    ? "اختار منطقة أو أكتر من تحت، وبعدها اقفلهم كلهم مرة واحدة"
                    : `مختار ${selected.length} منطقة`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => applyClosed(selected, true)}
                  disabled={closing || selected.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-white bg-gradient-to-r from-rose-600 to-red-600 shadow-lg shadow-rose-600/20 hover:scale-105 transition-all disabled:opacity-40 disabled:hover:scale-100"
                >
                  <Lock className="w-4 h-4" />
                  إغلاق المختار
                </button>
                <button
                  onClick={() => applyClosed(selected, false)}
                  disabled={closing || selected.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 transition-colors disabled:opacity-40"
                >
                  <Unlock className="w-4 h-4" />
                  فتح المختار
                </button>
              </div>
            </div>
          </div>
        )}

        <form
          onSubmit={onSubmit}
          className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 mb-8"
        >
          <label className="block text-sm font-medium text-slate-700 mb-2">
            اسم المنطقة الجديدة
          </label>
          <div className="flex gap-3">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="flex-1 px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
              placeholder="مثال: التجمع الخامس"
            />
            <button
              type="submit"
              disabled={submitting || !name.trim()}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg hover:scale-105 transition-all disabled:opacity-50"
            >
              <Plus className="w-5 h-5" />
              إضافة
            </button>
          </div>
        </form>

        {areas === undefined && (
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="animate-pulse h-16 bg-slate-200 rounded-2xl" />
            ))}
          </div>
        )}

        {areas && areas.length === 0 && (
          <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
            <Map className="w-12 h-12 text-slate-300 mx-auto" />
            <p className="mt-3 text-slate-500">لا توجد مناطق بعد — أضف أول منطقة</p>
          </div>
        )}

        {areas && areas.length > 0 && (
          <div className="space-y-3">
            {areas.map((a) => (
              <div
                key={a._id}
                className={`rounded-2xl border shadow-sm px-5 py-4 transition-colors ${
                  a.closed
                    ? "bg-rose-50/60 border-rose-200"
                    : "bg-white border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={selected.includes(a._id)}
                      onChange={() => toggleSelect(a._id)}
                      className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      aria-label={`اختيار منطقة ${a.name}`}
                    />
                    <div
                      className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                        a.closed ? "bg-rose-100" : "bg-blue-50"
                      }`}
                    >
                      {a.closed ? (
                        <Lock className="w-5 h-5 text-rose-600" />
                      ) : (
                        <MapPin className="w-5 h-5 text-blue-600" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-slate-900">
                          {a.name}
                        </span>
                        {a.closed && (
                          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800">
                            مقفولة مؤقتاً
                          </span>
                        )}
                      </div>
                      {a.radiusKm !== undefined && a.radiusKm > 0 ? (
                        <div className="text-xs text-slate-500 mt-0.5">
                          نطاق {a.radiusKm} كم
                        </div>
                      ) : (
                        <div className="text-xs text-amber-600 mt-0.5">
                          بدون نطاق محدد — أي موقع مقبول
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => applyClosed([a._id], !a.closed)}
                      disabled={closing}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 ${
                        a.closed
                          ? "text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                          : "text-rose-700 bg-rose-50 hover:bg-rose-100"
                      }`}
                    >
                      {a.closed ? (
                        <>
                          <Unlock className="w-4 h-4" />
                          فتح
                        </>
                      ) : (
                        <>
                          <Lock className="w-4 h-4" />
                          إغلاق
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => openEdit(a)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors"
                    >
                      <Map className="w-4 h-4" />
                      تحديد النطاق
                    </button>
                    <button
                      onClick={() => onDelete(a._id)}
                      className="p-2 rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors"
                      title="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* نافذة تحديد النطاق على الخريطة */}
      {editingArea && (
        <AreaBoundsPicker
          areaName={editingArea.name}
          initialLat={editingArea.centerLat}
          initialLng={editingArea.centerLng}
          initialRadius={editingArea.radiusKm}
          onSave={saveBounds}
          onClose={() => setEditingArea(null)}
        />
      )}
    </section>
  );
}

function OrdersTab() {
  const [pageSize, setPageSize] = useState(20);
  const {
    orders: pagedOrders,
    hasMore,
    loadMore,
    loadingMore,
    isLoading: ordersLoading,
  } = usePagedOrders(pageSize);
  const orders = pagedOrders;
  // كل الطلبات الجارية (من غير ترقيم صفحات) — عشان طلبات «جاري التسليم»
  // تظهر كلها مهما كان عددها عند المندوب
  const activeAll = useQuery(api.orders.adminActiveOrders);
  const updateStatus = useMutation(api.orders.updateStatus);
  const couriers = useQuery(api.couriers.listLite);
  const transferOrder = useMutation(api.orders.transferOrder);
  const resendToCourier = useMutation(api.orders.resendToCourier);
  const [resendingId, setResendingId] = useState<string | null>(null);

  const approveCancel = useMutation(api.orders.approveCancel);
  const rejectCancel = useMutation(api.orders.rejectCancel);
  const adminCancel = useMutation(api.orders.adminCancel);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // إلغاء الأدمن لأي طلب فوراً
  const onAdminCancel = async (o: any) => {
    const reason = window.prompt(
      `إلغاء طلب ${o.customerName} بمبلغ ${o.total.toLocaleString("ar-EG")} ج.م\nاكتب سبب الإلغاء (اختياري):`,
      "",
    );
    if (reason === null) return;
    setCancellingId(o._id);
    try {
      await adminCancel({ id: o._id, reason: reason.trim() || undefined });
      toast.success("تم إلغاء الطلب");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setCancellingId(null);
    }
  };

  // نافذة رفض طلب الإلغاء
  const [rejectTarget, setRejectTarget] = useState<any>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  // طلبات الإلغاء اللي بانتظار موافقة الإدارة
  const cancelRequests = (orders ?? []).filter(
    (o) => o.cancelRequested && o.status !== "ملغي" && o.status !== "تم التسليم",
  );

  const onApproveCancel = async (o: any) => {
    if (
      !confirm(
        `تأكيد إلغاء طلب ${o.customerName} بمبلغ ${o.total.toLocaleString("ar-EG")} ج.م؟`,
      )
    )
      return;
    setApprovingId(o._id);
    try {
      await approveCancel({ id: o._id });
      toast.success("تمت الموافقة على إلغاء الطلب");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setApprovingId(null);
    }
  };

  const onRejectCancel = async () => {
    if (!rejectTarget) return;
    setRejecting(true);
    try {
      await rejectCancel({
        id: rejectTarget._id,
        reason: rejectNote.trim() || undefined,
      });
      toast.success("تم رفض طلب الإلغاء — الطلب مستمر");
      setRejectTarget(null);
      setRejectNote("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setRejecting(false);
    }
  };

  // حالة نافذة تحويل الطلب
  const [transferTarget, setTransferTarget] = useState<any>(null);
  const [transferCourierId, setTransferCourierId] = useState("");
  const [transferring, setTransferring] = useState(false);

  // إشعار للأدمن عندما يقبل المندوب طلباً محوّلاً/مُسنداً
  // نكتشف الطلبات التي كانت "بانتظار قبول المندوب" وتحولت إلى "جاري التوصيل"
  const prevAcceptedRef = useRef<Record<string, number | undefined>>({});
  const acceptedInitRef = useRef(false);
  useEffect(() => {
    if (!orders) return;
    orders.forEach((o) => {
      const prev = prevAcceptedRef.current[o._id];
      // الطلب اللي اتقبل دلوقتي (عنده acceptedAt جديد) وكان محوّل
      if (
        acceptedInitRef.current &&
        o.acceptedAt &&
        prev !== o.acceptedAt
      ) {
        toast.success("تم قبول الطلب المحوّل", {
          description: `المندوب ${o.courierName ?? "الجديد"} قبل طلب ${o.customerName} وبدأ التوصيل.`,
          duration: 10000,
        });
      }
      prevAcceptedRef.current[o._id] = o.acceptedAt;
    });
    acceptedInitRef.current = true;
  }, [orders]);

  // فلترة الطلبات الجارية حسب مندوب معيّن
  const [courierFilter, setCourierFilter] = useState<string>("all");

  // حالة طي الأقسام
  const [unacceptedOpen, setUnacceptedOpen] = useState(true);
  const [activeOpen, setActiveOpen] = useState(true);
  const [cancelOpen, setCancelOpen] = useState(true);
  const [cancelledOpen, setCancelledOpen] = useState(true);
  const [deliveredOpen, setDeliveredOpen] = useState(true);

  // فلترة اليوم: اليوم أو أمس بس — مفيش أي خيار تالت
  // الافتراضي: طلبات اليوم تلقائياً
  const [dayFilter, setDayFilter] = useState<"today" | "yesterday">("today");
  const [fromTime, setFromTime] = useState("");
  const [toTime, setToTime] = useState("");

  // بداية يوم العمل: 11 صباحاً — أي طلب قبل كده بيتحسب على اليوم اللي قبله
  const WORK_START_HOUR = 11;

  // بداية ونهاية اليوم المحدد (بالتوقيت المحلي)
  // اليوم = من 11 صباحاً لحد 11 صباحاً اليوم اللي بعده
  const dayStart = (() => {
    const now = new Date();
    const offset = dayFilter === "yesterday" ? -1 : 0;
    return new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      WORK_START_HOUR,
    ).getTime();
  })();

  const dayEnd = (() => {
    const now = new Date();
    const offset = dayFilter === "yesterday" ? 0 : 1;
    return new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      WORK_START_HOUR,
    ).getTime();
  })();

  // فلترة الطلبات حسب اليوم والنطاق الزمني
  // نفس الفلتر بيتطبّق على كل الأقسام (الجارية / اللي لسه مقبلوهاش / الملغية / المسلّمة)
  const inSelectedDay = (ts: number) => {
    if (ts < dayStart || ts >= dayEnd) return false;
    // فلترة النطاق الزمني (من ساعة لساعة)
    if (fromTime || toTime) {
      const d = new Date(ts);
      const minutes = d.getHours() * 60 + d.getMinutes();
      if (fromTime) {
        const [fh, fm] = fromTime.split(":").map(Number);
        if (minutes < fh * 60 + fm) return false;
      }
      if (toTime) {
        const [th, tm] = toTime.split(":").map(Number);
        if (minutes > th * 60 + tm) return false;
      }
    }
    return true;
  };

  const filteredOrders = (orders ?? []).filter((o) => inSelectedDay(o.createdAt));

  const statusColor = (status: string) =>
    status === "تم التسليم"
      ? "bg-green-100 text-green-800"
      : status === "وصل المندوب"
        ? "bg-purple-100 text-purple-800"
        : status === "جاري التوصيل"
          ? "bg-blue-100 text-blue-800"
          : status === "تم التجهيز"
            ? "bg-cyan-100 text-cyan-800"
            : status === "قيد التنفيذ"
              ? "bg-blue-100 text-blue-800"
              : status === "بانتظار مندوب"
                ? "bg-amber-100 text-amber-800"
                : status === "بانتظار قبول المندوب"
                  ? "bg-orange-100 text-orange-800"
                  : status === "ملغي"
                    ? "bg-red-100 text-red-800"
                    : "bg-slate-100 text-slate-600";

  const changeStatus = async (id: string, status: string) => {
    try {
      await updateStatus({ id: id as any, status });
      toast.success("تم تحديث حالة الطلب");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    }
  };

  // إعادة إرسال الطلب لنفس المندوب اللي لسه مقبلوش
  const onResend = async (o: any) => {
    if (
      !confirm(
        `إعادة إرسال الطلب لـ ${o.courierName ?? "المندوب"} تاني؟ هيجيله تذكير إن الطلب مستني قبوله.`,
      )
    )
      return;
    setResendingId(o._id);
    try {
      const res = await resendToCourier({ id: o._id });
      toast.success(`تم إعادة إرسال الطلب لـ ${res.courierName}`, {
        description: "هيوصله تذكير إن الطلب لسه مستني قبوله.",
        duration: 8000,
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setResendingId(null);
    }
  };

  // فتح نافذة تحويل الطلب
  const openTransfer = (o: any) => {
    setTransferTarget(o);
    setTransferCourierId("");
  };

  // تنفيذ تحويل الطلب لمندوب آخر
  const onTransfer = async () => {
    if (!transferTarget) return;
    if (!transferCourierId) {
      toast.error("اختر المندوب الجديد أولاً");
      return;
    }
    setTransferring(true);
    try {
      await transferOrder({
        id: transferTarget._id as any,
        newCourierId: transferCourierId as any,
      });
      toast.success(
        transferTarget.status === "بانتظار مندوب"
          ? "تم إسناد الطلب للمندوب — بانتظار قبوله"
          : "تم تحويل الطلب للمندوب الجديد — بانتظار قبوله",
        {
          description:
            "سيصلك إشعار فور قبول المندوب للطلب وبدء التوصيل.",
          duration: 8000,
        },
      );
      setTransferTarget(null);
      setTransferCourierId("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setTransferring(false);
    }
  };

  // الطلبات اللي لسه المندوب مقبلهاش (بانتظار مندوب أو بانتظار قبول مندوب محوّل)
  // المُسندة لمندوب معيّن بتظهر الأول — عشان تعرف على طول مين لسه مقبلش
  // المصدر: كل الطلبات الجارية (مش صفحة واحدة) عشان مفيش طلب يختفي
  // وبنفلترها على اليوم المختار بس — مفيش طلبات قديمة تظهر
  const unacceptedSource = (activeAll ?? []).filter(
    (o) =>
      (o.status === "بانتظار مندوب" ||
        o.status === "بانتظار قبول المندوب") &&
      inSelectedDay(o.createdAt),
  );

  // الطلبات المعلّقة بتظهر كلها من غير فلترة يوم/ساعة — عشان مفيش طلب
  // مستني قبول يختفي لما الأدمن يفلتر يوم معيّن
  const unacceptedOrders = unacceptedSource.sort((a, b) => {
    const aAssigned = a.status === "بانتظار قبول المندوب" ? 1 : 0;
    const bAssigned = b.status === "بانتظار قبول المندوب" ? 1 : 0;
    if (aAssigned !== bAssigned) return bAssigned - aAssigned;
    return b.createdAt - a.createdAt;
  });

  // الطلبات الجارية (جاري التوصيل) — كلها من غير ترقيم صفحات
  // وبنفلترها على اليوم المختار بس (اليوم أو أمس) + نطاق الساعة
  const activeOrders = (activeAll ?? [])
    .filter(
      (o) =>
        o.status !== "تم التسليم" &&
        o.status !== "ملغي" &&
        o.status !== "بانتظار مندوب" &&
        o.status !== "بانتظار قبول المندوب",
    )
    .filter((o) => inSelectedDay(o.createdAt));
  // الطلبات الجارية بعد فلترة المندوب المختار
  const activeOrdersByCourier =
    courierFilter === "all"
      ? activeOrders
      : activeOrders.filter((o) => o.courierId === courierFilter);

  // عدد الطلبات الجارية المعروضة فعلاً لكل مندوب — من نفس القائمة اللي تحت
  // عشان الرقم اللي في القائمة المنسدلة يطابق عدد الصفوف اللي الأدمن شايفها
  // بالظبط (مفيش رقم بيشاور على طلبات مش ظاهرة)
  const shownCountByCourier: Record<string, number> = {};
  for (const o of activeOrders) {
    if (!o.courierId) continue;
    shownCountByCourier[o.courierId] =
      (shownCountByCourier[o.courierId] ?? 0) + 1;
  }

  // قائمة المناديب اللي عندهم طلبات جارية معروضة فعلاً
  const courierOptions: { id: string; name: string }[] = (() => {
    const map: Record<string, string> = {};
    for (const c of couriers ?? []) {
      const id = String(c.userId ?? c._id);
      map[id] = c.name;
    }
    for (const o of activeOrders) {
      if (o.courierId && !map[o.courierId]) {
        map[o.courierId] = o.courierName ?? "مندوب";
      }
    }
    return Object.keys(map).map((id) => ({ id, name: map[id] }));
  })();

  const cancelledOrders = filteredOrders.filter((o) => o.status === "ملغي");
  const deliveredOrders = filteredOrders.filter(
    (o) => o.status === "تم التسليم",
  );

  // إجمالي الطلبات المعروضة = الجارية (كلها) + الملغية والمسلّمة (من الصفحة المحمّلة)
  const totalShown =
    activeOrders.length + unacceptedOrders.length + cancelledOrders.length + deliveredOrders.length;

  const renderTable = (list: any[]) => (
    <div className="rounded-2xl border border-slate-200 shadow-sm overflow-hidden bg-white">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gradient-to-b from-slate-50 to-slate-100">
            <tr>
              <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                العميل
              </th>
              <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                المنتجات
              </th>
              <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                المنطقة
              </th>
              <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                المندوب
              </th>
              <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                الإجمالي
              </th>
              <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                التاريخ والوقت
              </th>
              <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                الحالة
              </th>
              <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                إجراءات
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((o) => (
              <tr
                key={o._id}
                className="border-t border-slate-100 hover:bg-slate-50 transition-colors"
              >
                <td className="px-6 py-4">
                  <div className="font-semibold text-slate-900">
                    {o.customerName}
                  </div>
                  {o.customerPhone && (
                    <div dir="ltr" className="text-xs text-slate-500">
                      {o.customerPhone}
                    </div>
                  )}
                </td>
                <td className="px-6 py-4 text-slate-600 text-sm">
                  {o.items}
                  {o.status === "ملغي" && o.cancelReason && (
                    <div className="mt-1 text-xs text-red-600 font-medium">
                      سبب الإلغاء: {o.cancelReason}
                    </div>
                  )}
                </td>
                <td className="px-6 py-4">
                  <span className="inline-flex items-center gap-1 text-slate-600 text-sm">
                    <MapPin className="w-3 h-3 text-blue-500" />
                    {o.area}
                  </span>
                </td>
                <td className="px-6 py-4 text-slate-600 text-sm">
                  <div>{o.courierName ?? "—"}</div>
                  {o.courierPhone && (
                    <div dir="ltr" className="text-xs text-slate-500">
                      {o.courierPhone}
                    </div>
                  )}
                  {o.status === "بانتظار قبول المندوب" && (
                    <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-800">
                      <Clock className="w-3 h-3" />
                      لسه مقبلش الطلب
                    </div>
                  )}
                  {o.status === "بانتظار قبول المندوب" && o.resentAt && (
                    <div className="mt-1 text-[11px] text-slate-500">
                      اتبعتله تاني: {formatDateTime(o.resentAt)}
                    </div>
                  )}
                </td>
                <td className="px-6 py-4">
                  <span className="font-bold text-slate-900">
                    {o.total.toLocaleString("ar-EG")} ج.م
                  </span>
                </td>
                <td className="px-6 py-4">
                  <span className="inline-flex items-center gap-1 text-slate-600 text-sm whitespace-nowrap">
                    <CalendarDays className="w-3.5 h-3.5 text-blue-500" />
                    {formatDateTime(o.createdAt)}
                  </span>
                </td>
                <td className="px-6 py-4">
                  <select
                    value={o.status}
                    onChange={(e) => changeStatus(o._id, e.target.value)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border-0 outline-none cursor-pointer ${statusColor(
                      o.status,
                    )}`}
                  >
                    <option value="بانتظار مندوب">بانتظار مندوب</option>
                    <option value="بانتظار قبول المندوب">بانتظار قبول المندوب</option>
                    <option value="تم التجهيز">تم التجهيز</option>
                    <option value="جاري التوصيل">جاري التوصيل</option>
                    <option value="وصل المندوب">وصل المندوب</option>
                    <option value="تم التسليم">تم التسليم</option>
                    <option value="ملغي">ملغي</option>
                  </select>
                </td>
                <td className="px-6 py-4">
                  {o.status !== "تم التسليم" && o.status !== "ملغي" ? (
                    <div className="flex items-center gap-2 flex-wrap">
                      {o.status === "بانتظار قبول المندوب" && (
                        <button
                          onClick={() => onResend(o)}
                          disabled={resendingId === o._id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-amber-800 bg-amber-100 hover:bg-amber-200 transition-colors text-xs disabled:opacity-50"
                          title="إعادة إرسال الطلب لنفس المندوب اللي لسه مقبلوش"
                        >
                          {resendingId === o._id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Send className="w-4 h-4" />
                          )}
                          إعادة إرسال
                        </button>
                      )}
                      <button
                        onClick={() => openTransfer(o)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 transition-colors text-xs"
                        title={
                          o.status === "بانتظار مندوب"
                            ? "إسناد الطلب لمندوب مباشرة"
                            : "تحويل الطلب لمندوب آخر"
                        }
                      >
                        <ArrowRightLeft className="w-4 h-4" />
                        {o.status === "بانتظار مندوب" ? "إسناد" : "تحويل"}
                      </button>
                      <button
                        onClick={() => onAdminCancel(o)}
                        disabled={cancellingId === o._id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 transition-colors text-xs disabled:opacity-50"
                        title="إلغاء الطلب نهائياً"
                      >
                        {cancellingId === o._id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <X className="w-4 h-4" />
                        )}
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <span className="text-slate-300 text-xs">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  const SectionHeader = ({
    icon,
    title,
    count,
    open,
    onToggle,
    colorClass,
  }: {
    icon: React.ReactNode;
    title: string;
    count: number;
    open: boolean;
    onToggle: () => void;
    colorClass: string;
  }) => (
    <button
      onClick={onToggle}
      className="w-full flex items-center justify-between px-5 py-4 bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-all"
    >
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${colorClass}`}>
          {icon}
        </div>
        <span className="text-lg font-bold text-slate-900">{title}</span>
        <span className="text-sm font-semibold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full">
          {count}
        </span>
      </div>
      {open ? (
        <ChevronUp className="w-5 h-5 text-slate-400" />
      ) : (
        <ChevronDown className="w-5 h-5 text-slate-400" />
      )}
    </button>
  );

  return (
    <section className="bg-slate-50 py-12 min-h-[60vh]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">كل الطلبات</h2>
            <p className="mt-1 text-sm text-slate-500">
              بتفتح على طلبات اليوم تلقائياً (من 11 صباحاً لآخر اليوم) — تقدر
              تختار أمس من فوق. أي طلب أقدم من أمس بيتمسح تلقائياً من النظام
            </p>
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <span className="font-semibold text-slate-700">
              {totalShown}
            </span>
            طلب معروض
          </div>
        </div>

        {/* شريط الفلترة باليوم والنطاق الزمني */}
        <div className="mb-6 bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <div className="flex flex-wrap items-end gap-4">
            {/* اختيار اليوم */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                اليوم
              </label>
              <div className="flex flex-wrap rounded-xl border-2 border-slate-200 overflow-hidden">
                <button
                  onClick={() => setDayFilter("today")}
                  className={`px-4 py-2.5 text-sm font-semibold transition-colors ${
                    dayFilter === "today"
                      ? "bg-blue-600 text-white"
                      : "bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  اليوم
                </button>
                <button
                  onClick={() => setDayFilter("yesterday")}
                  className={`px-4 py-2.5 text-sm font-semibold transition-colors border-r border-slate-200 ${
                    dayFilter === "yesterday"
                      ? "bg-blue-600 text-white"
                      : "bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  أمس
                </button>
              </div>
            </div>

            {/* من ساعة */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                من ساعة
              </label>
              <input
                type="time"
                value={fromTime}
                onChange={(e) => setFromTime(e.target.value)}
                className="px-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all text-sm"
                dir="ltr"
              />
            </div>

            {/* إلى ساعة */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                إلى ساعة
              </label>
              <input
                type="time"
                value={toTime}
                onChange={(e) => setToTime(e.target.value)}
                className="px-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all text-sm"
                dir="ltr"
              />
            </div>

            {/* زر مسح الفلترة */}
            {(dayFilter !== "today" || fromTime || toTime) && (
              <button
                onClick={() => {
                  setDayFilter("today");
                  setFromTime("");
                  setToTime("");
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-red-600 bg-red-50 border-2 border-red-200 hover:bg-red-100 transition-all text-sm"
              >
                <X className="w-4 h-4" />
                رجوع لطلبات اليوم
              </button>
            )}
          </div>
        </div>

        {orders === undefined && activeAll === undefined && (
          <div className="space-y-4">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="animate-pulse h-24 bg-slate-200 rounded-2xl"
              />
            ))}
          </div>
        )}

        {orders && orders.length === 0 && (activeAll ?? []).length === 0 && (
          <div className="text-center py-20">
            <div className="mx-auto w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center">
              <ClipboardList className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="mt-4 text-xl font-bold text-slate-900">
              لا توجد طلبات بعد
            </h3>
            <p className="mt-2 text-slate-600">
              ستظهر هنا جميع طلبات العملاء فور وصولها.
            </p>
          </div>
        )}

        {((orders && orders.length > 0) || (activeAll ?? []).length > 0) && (
          <div className="space-y-6">
            {/* طلبات الإلغاء بانتظار الموافقة */}
            <div>
              <SectionHeader
                icon={<XCircle className="w-5 h-5 text-rose-600" />}
                title="طلبات إلغاء بانتظار موافقتك"
                count={cancelRequests.length}
                open={cancelOpen}
                onToggle={() => setCancelOpen((v) => !v)}
                colorClass="bg-rose-50"
              />
              {cancelOpen && (
                <div className="mt-3">
                  {cancelRequests.length === 0 ? (
                    <div className="text-center py-10 bg-white rounded-2xl border border-slate-200">
                      <XCircle className="w-10 h-10 text-slate-300 mx-auto" />
                      <p className="mt-3 text-slate-500">
                        لا توجد طلبات إلغاء بانتظار الموافقة
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {cancelRequests.map((o) => (
                        <div
                          key={o._id}
                          className="rounded-2xl bg-white border-2 border-rose-200 shadow-sm p-5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="w-11 h-11 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold">
                                {(o.customerName ?? "؟").charAt(0)}
                              </div>
                              <div>
                                <div className="font-bold text-slate-900">
                                  {o.customerName}
                                </div>
                                {o.customerPhone && (
                                  <div
                                    dir="ltr"
                                    className="text-xs text-slate-500"
                                  >
                                    {o.customerPhone}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="text-left">
                              <div className="text-xs text-slate-500">
                                قيمة الطلب
                              </div>
                              <div className="text-lg font-extrabold text-slate-900">
                                {o.total.toLocaleString("ar-EG")} ج.م
                              </div>
                            </div>
                          </div>

                          <div className="mt-4 rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm">
                            <div className="font-semibold text-rose-800 mb-1">
                              سبب الإلغاء من العميل
                            </div>
                            <p className="text-rose-700">
                              {o.cancelReason ?? "—"}
                            </p>
                          </div>

                          <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600">
                            <div className="flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-blue-500" />
                              {o.area}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Bike className="w-3.5 h-3.5 text-blue-500" />
                              {o.courierName ?? "بدون مندوب"}
                            </div>
                            <div className="flex items-center gap-1.5 col-span-2">
                              <CalendarDays className="w-3.5 h-3.5 text-blue-500" />
                              {formatDateTime(o.createdAt)}
                            </div>
                          </div>

                          <div className="mt-4 flex flex-wrap gap-2">
                            {o.customerPhone && (
                              <a
                                href={waLink(o.customerPhone)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-green-50 text-green-700 hover:bg-green-100 transition-colors text-sm font-semibold"
                              >
                                <WhatsAppIcon className="w-4 h-4" />
                                كلّم العميل
                              </a>
                            )}
                            <button
                              onClick={() => onApproveCancel(o)}
                              disabled={approvingId === o._id}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold text-white bg-gradient-to-r from-rose-500 to-red-600 shadow-md hover:scale-105 transition-all text-sm disabled:opacity-50"
                            >
                              {approvingId === o._id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-4 h-4" />
                              )}
                              موافقة على الإلغاء
                            </button>
                            <button
                              onClick={() => {
                                setRejectTarget(o);
                                setRejectNote("");
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors text-sm"
                            >
                              <X className="w-4 h-4" />
                              رفض واستمرار الطلب
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* الطلبات اللي لسه المندوب مقبلهاش */}
            <div>
              <SectionHeader
                icon={<Clock className="w-5 h-5 text-amber-600" />}
                title="طلبات لسه المندوب مقبلهاش"
                count={unacceptedOrders.length}
                open={unacceptedOpen}
                onToggle={() => setUnacceptedOpen((v) => !v)}
                colorClass="bg-amber-50"
              />
              {unacceptedOpen && (
                <div className="mt-3">
                  {unacceptedOrders.length === 0 ? (
                    <div className="text-center py-10 bg-white rounded-2xl border border-slate-200">
                      <Clock className="w-10 h-10 text-slate-300 mx-auto" />
                      <p className="mt-3 text-slate-500">
                        كل الطلبات اتقبلت — مفيش طلبات معلّقة
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="mb-3 flex items-center gap-2 rounded-xl bg-amber-50 border-2 border-amber-200 px-4 py-3 text-sm font-semibold text-amber-800">
                        <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600" />
                        {unacceptedOrders.length} طلب مستني مندوب يقبله — المُسندة
                        لمندوب معيّن ظاهرة فوق باسمه، وتقدر تبعتهاله تاني بزرار
                        «إعادة إرسال» أو تحوّلها لمندوب تاني بزرار «تحويل»
                      </div>
                      {renderTable(unacceptedOrders)}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* الطلبات الجاري تسليمها */}
            <div>
              <SectionHeader
                icon={<Truck className="w-5 h-5 text-blue-600" />}
                title="جاري التسليم"
                count={activeOrders.length}
                open={activeOpen}
                onToggle={() => setActiveOpen((v) => !v)}
                colorClass="bg-blue-50"
              />
              {activeOpen && (
                <div className="mt-3">
                  {/* اختيار المندوب — يبيّن كام أوردر جاري توصيله للمندوب ده */}
                  <div className="mb-3 rounded-2xl border-2 border-blue-200 bg-gradient-to-l from-blue-50 to-indigo-50 p-4">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-600/30">
                          <Truck className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="font-extrabold text-blue-900 text-sm">
                            اختار المندوب
                          </div>
                          <div className="text-xs text-blue-700">
                            شوف كام أوردر جاري توصيله للمندوب ده
                          </div>
                        </div>
                      </div>
                      <select
                        value={courierFilter}
                        onChange={(e) => setCourierFilter(e.target.value)}
                        className="flex-1 px-4 py-2.5 rounded-lg border-2 border-blue-200 bg-white font-semibold text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                      >
                        <option value="all">
                          كل المناديب ({activeOrders.length} طلب)
                        </option>
                        {/* الأرقام تحت جاية من الخادم — نفس عدد طلبات كل مندوب بالظبط */}
                        {courierOptions.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} — {shownCountByCourier[c.id] ?? 0} طلب جاري
                          </option>
                        ))}
                      </select>
                      {courierFilter !== "all" && (
                        <button
                          onClick={() => setCourierFilter("all")}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg font-semibold text-blue-700 bg-white border-2 border-blue-200 hover:bg-blue-50 transition-colors shrink-0"
                        >
                          <X className="w-4 h-4" />
                          إلغاء الفلتر
                        </button>
                      )}
                    </div>

                    {courierFilter !== "all" && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-white border border-blue-100 px-4 py-3">
                        <span className="text-sm text-slate-600">
                          المندوب المختار عنده
                        </span>
                        <span className="text-2xl font-extrabold text-blue-700">
                          {shownCountByCourier[courierFilter] ?? 0}
                        </span>
                        <span className="text-sm font-semibold text-slate-700">
                          أوردر جاري التوصيل
                        </span>

                      </div>
                    )}
                  </div>

                  {activeOrdersByCourier.length === 0 ? (
                    <div className="text-center py-10 bg-white rounded-2xl border border-slate-200">
                      <Truck className="w-10 h-10 text-slate-300 mx-auto" />
                      <p className="mt-3 text-slate-500">
                        {courierFilter === "all"
                          ? "لا توجد طلبات جاري تسليمها حالياً"
                          : "المندوب ده مفيش عنده طلبات جارية دلوقتي"}
                      </p>
                    </div>
                  ) : (
                    <>
                      {renderTable(activeOrdersByCourier)}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* الطلبات الملغية */}
            <div>
              <SectionHeader
                icon={<XCircle className="w-5 h-5 text-red-600" />}
                title="الطلبات الملغية"
                count={cancelledOrders.length}
                open={cancelledOpen}
                onToggle={() => setCancelledOpen((v) => !v)}
                colorClass="bg-red-50"
              />
              {cancelledOpen && (
                <div className="mt-3">
                  {cancelledOrders.length === 0 ? (
                    <div className="text-center py-10 bg-white rounded-2xl border border-slate-200">
                      <XCircle className="w-10 h-10 text-slate-300 mx-auto" />
                      <p className="mt-3 text-slate-500">
                        لا توجد طلبات ملغية
                      </p>
                    </div>
                  ) : (
                    renderTable(cancelledOrders)
                  )}
                </div>
              )}
            </div>

            {/* الطلبات المسلّمة */}
            <div>
              <SectionHeader
                icon={<CheckCircle2 className="w-5 h-5 text-green-600" />}
                title="الطلبات المسلّمة"
                count={deliveredOrders.length}
                open={deliveredOpen}
                onToggle={() => setDeliveredOpen((v) => !v)}
                colorClass="bg-green-50"
              />
              {deliveredOpen && (
                <div className="mt-3">
                  {deliveredOrders.length === 0 ? (
                    <div className="text-center py-10 bg-white rounded-2xl border border-slate-200">
                      <CheckCircle2 className="w-10 h-10 text-slate-300 mx-auto" />
                      <p className="mt-3 text-slate-500">
                        لا توجد طلبات مسلّمة بعد
                      </p>
                    </div>
                  ) : (
                    <>
                      {renderTable(deliveredOrders)}
                      <PaginationBar
                        count={orders.length}
                        hasMore={hasMore}
                        loadingMore={loadingMore}
                        onLoadMore={loadMore}
                        pageSize={pageSize}
                        onPageSizeChange={setPageSize}
                      />
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* نافذة رفض طلب الإلغاء */}
      {rejectTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setRejectTarget(null)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative z-10 w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-xl font-bold text-slate-900">
                رفض طلب الإلغاء
              </h2>
              <button
                onClick={() => setRejectTarget(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">العميل</span>
                  <span className="font-semibold text-slate-900">
                    {rejectTarget.customerName}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">قيمة الطلب</span>
                  <span className="font-semibold text-slate-900">
                    {rejectTarget.total.toLocaleString("ar-EG")} ج.م
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-slate-500 shrink-0">سبب الإلغاء</span>
                  <span className="font-semibold text-rose-700 text-end">
                    {rejectTarget.cancelReason ?? "—"}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  ملاحظة للعميل (اختياري)
                </label>
                <textarea
                  value={rejectNote}
                  onChange={(e) => setRejectNote(e.target.value)}
                  rows={3}
                  placeholder="مثال: تم التواصل معاك وتم حل المشكلة — الطلب في الطريق"
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none resize-none"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={onRejectCancel}
                  disabled={rejecting}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-slate-700 to-slate-900 shadow-lg hover:scale-[1.02] transition-all disabled:opacity-50"
                >
                  {rejecting ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <X className="w-5 h-5" />
                  )}
                  {rejecting ? "جارٍ التنفيذ..." : "رفض الإلغاء واستمرار الطلب"}
                </button>
                <button
                  onClick={() => setRejectTarget(null)}
                  className="px-6 py-3 rounded-xl font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* نافذة تحويل الطلب لمندوب آخر */}
      {transferTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setTransferTarget(null)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative z-10 w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-xl font-bold text-slate-900">
                {transferTarget.status === "بانتظار مندوب"
                  ? "إسناد الطلب لمندوب"
                  : "تحويل الطلب لمندوب آخر"}
              </h2>
              <button
                onClick={() => setTransferTarget(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* ملخص الطلب */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">العميل</span>
                  <span className="font-semibold text-slate-900">
                    {transferTarget.customerName}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">المنتجات</span>
                  <span className="font-semibold text-slate-900">
                    {transferTarget.items}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">المندوب الحالي</span>
                  <span className="font-semibold text-slate-900">
                    {transferTarget.courierName ?? "لا يوجد مندوب بعد"}
                  </span>
                </div>
              </div>

              {/* اختيار المندوب الجديد */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  اختر المندوب الجديد
                </label>
                <select
                  value={transferCourierId}
                  onChange={(e) => setTransferCourierId(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none bg-white"
                >
                  <option value="">اختر مندوباً...</option>
                  {couriers
                    ?.filter((c) => c.userId !== transferTarget.courierId)
                    .map((c) => (
                      <option key={c._id} value={c.userId ?? c._id}>
                        {c.name}
                        {c.areas && c.areas.length > 0
                          ? ` — ${c.areas.join("، ")}`
                          : ""}
                      </option>
                    ))}
                </select>
                {couriers && couriers.length === 0 && (
                  <p className="mt-2 text-sm text-slate-500">
                    لا يوجد مناديب — أضف مندوباً من تبويب "المناديب" أولاً.
                  </p>
                )}
              </div>

              {/* تنبيه */}
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800">
                {transferTarget.status === "بانتظار مندوب" ? (
                  <p>
                    سيُسند الطلب للمندوب المختار، ويصل له إشعار طلب جديد،
                    <span className="font-bold"> ويجب أن يقبله أولاً</span> قبل
                    بدء التوصيل. عند قبوله سيصلك إشعار فوراً.
                  </p>
                ) : (
                  <p>
                    عند التحويل: سيُلغى الطلب من المندوب الحالي، ويصل إشعار طلب
                    جديد للمندوب المختار،
                    <span className="font-bold"> ويجب أن يقبله أولاً</span> قبل
                    بدء التوصيل. عند قبوله سيصلك إشعار فوراً، ويصل للعميل إشعار
                    اعتذار بتغيير المندوب.
                  </p>
                )}
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={onTransfer}
                  disabled={transferring || !transferCourierId}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 shadow-lg shadow-indigo-600/30 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {transferring ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <ArrowRightLeft className="w-5 h-5" />
                  )}
                  {transferring
                    ? "جارٍ التنفيذ..."
                    : transferTarget.status === "بانتظار مندوب"
                      ? "تأكيد الإسناد"
                      : "تأكيد التحويل"}
                </button>
                <button
                  onClick={() => setTransferTarget(null)}
                  className="px-6 py-3 rounded-xl font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </section>
  );
}

function AccountsTab() {
  const stats = useQuery(api.orders.stats);

  const periods = [
    { key: "day", label: "اليوم", icon: CalendarDays },
    { key: "week", label: "الأسبوع", icon: CalendarDays },
    { key: "month", label: "الشهر", icon: CalendarDays },
    { key: "year", label: "السنة", icon: CalendarDays },
  ] as const;

  return (
    <section className="bg-slate-50 py-12 min-h-[60vh]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-2">
          <Wallet className="w-6 h-6 text-blue-600" />
          الحسابات والتقارير المالية
        </h2>

        {/* التقرير اليومي للمناديب (مشاوير + تحصيل + خصم توصيل + صافي) */}
        <DailyCourierReport />

        {/* تقرير أداء مندوب محدد خلال فترة زمنية */}
        <CourierReport />

        {stats === undefined && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="animate-pulse h-32 bg-slate-200 rounded-2xl" />
            ))}
          </div>
        )}

        {stats && (
          <>
            {/* بطاقات الدخل */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {periods.map((p) => (
                <div
                  key={p.key}
                  className="rounded-2xl bg-white border border-slate-200 shadow-sm p-6 hover:shadow-lg transition-all"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-600/20">
                      <p.icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-medium text-slate-500 uppercase">
                      {p.label}
                    </span>
                  </div>
                  <div className="mt-4 text-2xl font-extrabold bg-gradient-to-l from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                    {stats.total[p.key].toLocaleString("ar-EG")} ج.م
                  </div>
                  <div className="mt-1 text-sm text-slate-500 flex items-center gap-1">
                    <TrendingUp className="w-4 h-4 text-green-500" />
                    {stats.counts[p.key]} طلب مكتمل
                  </div>
                </div>
              ))}
            </div>

            {/* أداء المناديب */}
            <div className="mt-10">
              <h3 className="text-xl font-bold text-slate-900 mb-4">
                أداء المناديب (الطلبات المكتملة)
              </h3>

              {stats.couriers.length === 0 ? (
                <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
                  <Bike className="w-12 h-12 text-slate-300 mx-auto" />
                  <p className="mt-3 text-slate-500">
                    لا توجد طلبات مكتملة بعد لحساب أداء المناديب
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 shadow-sm overflow-hidden bg-white">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gradient-to-b from-slate-50 to-slate-100">
                        <tr>
                          <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                            المندوب
                          </th>
                          <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                            عدد الطلبات
                          </th>
                          <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                            إجمالي الإيرادات
                          </th>
                          <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                            متوسط الطلب
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.couriers.map((c) => (
                          <tr
                            key={c.name}
                            className="border-t border-slate-100 hover:bg-slate-50 transition-colors"
                          >
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold">
                                  {c.name.charAt(0)}
                                </div>
                                <span className="font-semibold text-slate-900">
                                  {c.name}
                                </span>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <span className="inline-flex items-center px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-sm font-bold">
                                {c.orders} طلب
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              <span className="font-bold text-slate-900">
                                {c.revenue.toLocaleString("ar-EG")} ج.م
                              </span>
                            </td>
                            <td className="px-6 py-4 text-slate-600">
                              {Math.round(c.revenue / c.orders).toLocaleString(
                                "ar-EG",
                              )}{" "}
                              ج.م
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function DailyCourierReport() {
  const report = useQuery(api.orders.dailyCourierReport);

  return (
    <div className="mb-10 bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-lg shadow-amber-600/20">
          <Truck className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-900">
            التقرير اليومي للمناديب
          </h3>
          <p className="text-sm text-slate-500">
            عدد المشاوير والتحصيلات وصافي كل مندوب بعد خصم ثمن التوصيل (اليوم فقط)
          </p>
        </div>
      </div>

      {report === undefined ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="animate-pulse h-16 bg-slate-200 rounded-xl" />
          ))}
        </div>
      ) : report === null ? (
        <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          <p className="text-slate-500">تعذر تحميل التقرير</p>
        </div>
      ) : (
        <>
          {/* ملخص اليوم */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <div className="rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-100 p-5">
              <div className="text-xs font-medium text-blue-600 uppercase">
                ثمن التوصيل الحالي
              </div>
              <div className="mt-2 text-3xl font-extrabold text-slate-900">
                {report.deliveryFee.toLocaleString("ar-EG")} ج.م
              </div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-100 p-5">
              <div className="text-xs font-medium text-emerald-600 uppercase">
                إجمالي المشاوير اليوم
              </div>
              <div className="mt-2 text-3xl font-extrabold text-slate-900">
                {report.totalTrips}
              </div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-100 p-5">
              <div className="text-xs font-medium text-amber-600 uppercase">
                إجمالي التحصيلات اليوم
              </div>
              <div className="mt-2 text-3xl font-extrabold text-slate-900">
                {report.totalCollected.toLocaleString("ar-EG")} ج.م
              </div>
            </div>
          </div>

          {report.couriers.length === 0 ? (
            <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <Truck className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="mt-3 text-slate-500">
                لا توجد طلبات مسلّمة اليوم بعد
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gradient-to-b from-slate-50 to-slate-100">
                    <tr>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        المندوب
                      </th>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        عدد المشاوير
                      </th>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        إجمالي التحصيل
                      </th>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        خصم التوصيل
                      </th>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        الصافي
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.couriers.map((c) => (
                      <tr
                        key={c.courierId ?? c.name}
                        className="border-t border-slate-100 hover:bg-slate-50 transition-colors"
                      >
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center font-bold">
                              {c.name.charAt(0)}
                            </div>
                            <span className="font-semibold text-slate-900">
                              {c.name}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className="inline-flex items-center px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-sm font-bold">
                            {c.trips} مشوار
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className="font-bold text-slate-900">
                            {c.collected.toLocaleString("ar-EG")} ج.م
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className="font-semibold text-red-600">
                            − {c.deliveryTotal.toLocaleString("ar-EG")} ج.م
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`font-extrabold ${
                              c.net >= 0 ? "text-emerald-700" : "text-red-600"
                            }`}
                          >
                            {c.net.toLocaleString("ar-EG")} ج.م
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CourierReport() {
  const couriers = useQuery(api.couriers.listLite);

  const [selectedCourierId, setSelectedCourierId] = useState<string>("");
  const [fromDate, setFromDate] = useState("");
  const [fromTime, setFromTime] = useState("00:00");
  const [toDate, setToDate] = useState("");
  const [toTime, setToTime] = useState("23:59");

  // تحويل التاريخ والوقت إلى timestamp
  const fromTs = fromDate
    ? new Date(`${fromDate}T${fromTime || "00:00"}:00`).getTime()
    : 0;
  const toTs = toDate
    ? new Date(`${toDate}T${toTime || "23:59"}:59`).getTime()
    : Date.now();

  const hasValidRange = Boolean(selectedCourierId && fromDate && toDate);

  const report = useQuery(
    api.orders.courierReport,
    hasValidRange
      ? {
          courierId: selectedCourierId as any,
          from: fromTs,
          to: toTs,
        }
      : "skip",
  );

  // إعادة تعيين التقرير عند تغيير المندوب
  const handleCourierChange = (id: string) => {
    setSelectedCourierId(id);
  };

  return (
    <div className="mb-10 bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/20">
          <ClipboardList className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-900">
            تقرير أداء مندوب محدد
          </h3>
          <p className="text-sm text-slate-500">
            اختر المندوب وحدد الفترة الزمنية لعرض طلباته المكتملة
          </p>
        </div>
      </div>

      {/* حقول الاختيار */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-1">
          <label className="block text-sm font-medium text-slate-700 mb-2">
            المندوب
          </label>
          <select
            value={selectedCourierId}
            onChange={(e) => handleCourierChange(e.target.value)}
            className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none bg-white"
          >
            <option value="">اختر مندوباً</option>
            {couriers?.map((c) => (
              <option key={c._id} value={c.userId ?? c._id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            من تاريخ
          </label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
            dir="ltr"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            من ساعة
          </label>
          <input
            type="time"
            value={fromTime}
            onChange={(e) => setFromTime(e.target.value)}
            className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
            dir="ltr"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            إلى تاريخ
          </label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
            dir="ltr"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            إلى ساعة
          </label>
          <input
            type="time"
            value={toTime}
            onChange={(e) => setToTime(e.target.value)}
            className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
            dir="ltr"
          />
        </div>
      </div>

      {/* النتائج */}
      {!hasValidRange ? (
        <div className="mt-6 text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          <CalendarDays className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="mt-3 text-slate-500">
            اختر مندوباً وحدد تاريخ البداية والنهاية لعرض التقرير
          </p>
        </div>
      ) : report === undefined ? (
        <div className="mt-6 space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="animate-pulse h-16 bg-slate-200 rounded-xl" />
          ))}
        </div>
      ) : report === null ? (
        <div className="mt-6 text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          <p className="text-slate-500">تعذر تحميل التقرير</p>
        </div>
      ) : (
        <div className="mt-6">
          {/* ملخص */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <div className="rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-100 p-5">
              <div className="text-xs font-medium text-blue-600 uppercase">
                عدد الطلبات
              </div>
              <div className="mt-2 text-3xl font-extrabold text-slate-900">
                {report.count}
              </div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-100 p-5">
              <div className="text-xs font-medium text-emerald-600 uppercase">
                إجمالي الإيرادات
              </div>
              <div className="mt-2 text-3xl font-extrabold text-slate-900">
                {report.total.toLocaleString("ar-EG")} ج.م
              </div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-100 p-5">
              <div className="text-xs font-medium text-amber-600 uppercase">
                متوسط الطلب
              </div>
              <div className="mt-2 text-3xl font-extrabold text-slate-900">
                {report.count > 0
                  ? Math.round(report.total / report.count).toLocaleString(
                      "ar-EG",
                    )
                  : 0}{" "}
                ج.م
              </div>
            </div>
          </div>

          {/* جدول التفاصيل */}
          {report.orders.length === 0 ? (
            <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <ClipboardList className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="mt-3 text-slate-500">
                لا توجد طلبات مكتملة لهذا المندوب خلال الفترة المحددة
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gradient-to-b from-slate-50 to-slate-100">
                    <tr>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        العميل
                      </th>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        المنتجات
                      </th>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        المنطقة
                      </th>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        الإجمالي
                      </th>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        التاريخ والوقت
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.orders.map((o) => (
                      <tr
                        key={o._id}
                        className="border-t border-slate-100 hover:bg-slate-50 transition-colors"
                      >
                        <td className="px-6 py-4">
                          <div className="font-semibold text-slate-900">
                            {o.customerName}
                          </div>
                          {o.customerPhone && (
                            <div dir="ltr" className="text-xs text-slate-500">
                              {o.customerPhone}
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-4 text-slate-600 text-sm">
                          {o.items}
                        </td>
                        <td className="px-6 py-4">
                          <span className="inline-flex items-center gap-1 text-slate-600 text-sm">
                            <MapPin className="w-3 h-3 text-blue-500" />
                            {o.area}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className="font-bold text-slate-900">
                            {o.total.toLocaleString("ar-EG")} ج.م
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className="inline-flex items-center gap-1 text-slate-600 text-sm whitespace-nowrap">
                            <CalendarDays className="w-3.5 h-3.5 text-blue-500" />
                            {formatDateTime(o.createdAt)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 border-t border-slate-200">
                    <tr>
                      <td
                        colSpan={3}
                        className="px-6 py-4 text-sm font-bold text-slate-700 text-right"
                      >
                        الإجمالي الكلي
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-extrabold text-emerald-700">
                          {report.total.toLocaleString("ar-EG")} ج.م
                        </span>
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

type SupportForm = {
  name: string;
  username: string;
  password: string;
  phone: string;
  countryCode: string;
};

const emptySupport: SupportForm = {
  name: "",
  username: "",
  password: "",
  phone: "",
  countryCode: "+20",
};

function SupportTab() {
  const agents = useQuery(api.support.list);
  const create = useAction(api.support.createAgent);
  const remove = useMutation(api.support.removeAgent);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<SupportForm>(emptySupport);
  const [submitting, setSubmitting] = useState(false);

  const openCreate = () => {
    setForm(emptySupport);
    setModalOpen(true);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("اسم موظف الدعم مطلوب");
      return;
    }
    if (!form.username.trim()) {
      toast.error("اسم المستخدم مطلوب");
      return;
    }
    if (!form.password) {
      toast.error("كلمة المرور مطلوبة");
      return;
    }
    if (!form.phone.trim()) {
      toast.error("رقم الموبايل مطلوب");
      return;
    }
    setSubmitting(true);
    try {
      await create({
        name: form.name.trim(),
        username: form.username.trim(),
        password: form.password,
        phone: `${form.countryCode}${form.phone.trim()}`,
      });
      toast.success("تم إنشاء حساب الدعم بنجاح");
      setModalOpen(false);
      setForm(emptySupport);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const onDelete = async (id: string) => {
    if (!confirm("هل أنت متأكد من حذف حساب الدعم هذا؟")) return;
    try {
      await remove({ id: id as any });
      toast.success("تم حذف حساب الدعم");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    }
  };

  return (
    <section className="bg-slate-50 py-12 min-h-[60vh]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <Headphones className="w-6 h-6 text-blue-600" />
              حسابات الدعم
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              أضف موظفي الدعم الذين يستقبلون مكالمات العملاء والمناديب عبر Twilio.
            </p>
          </div>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg hover:scale-105 transition-all"
          >
            <UserPlus className="w-5 h-5" />
            إضافة حساب دعم
          </button>
        </div>

        {agents === undefined && (
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => (
              <div
                key={i}
                className="animate-pulse h-20 bg-slate-200 rounded-2xl"
              />
            ))}
          </div>
        )}

        {agents && agents.length === 0 && (
          <div className="text-center py-20">
            <div className="mx-auto w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center">
              <Headphones className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="mt-4 text-xl font-bold text-slate-900">
              لا يوجد موظفو دعم بعد
            </h3>
            <p className="mt-2 text-slate-600">
              أضف أول حساب دعم ليستقبل مكالمات العملاء والمناديب.
            </p>
          </div>
        )}

        {agents && agents.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {agents.map((a) => (
              <div
                key={a._id}
                className="rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-lg transition-all p-6"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-lg">
                      {a.name.charAt(0)}
                    </div>
                    <div>
                      <div className="font-bold text-slate-900">{a.name}</div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800">
                        موظف دعم
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => onDelete(a._id)}
                    className="p-2 rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors"
                    title="حذف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-5 space-y-2.5 text-sm">
                  <div className="flex items-center gap-2 text-slate-600">
                    <Phone className="w-4 h-4 text-blue-500" />
                    <span dir="ltr">{a.phone}</span>
                  </div>
                </div>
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
                إضافة حساب دعم جديد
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
                  اسم موظف الدعم
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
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
                    className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    placeholder="إنجليزي صغير فقط — مثال: support1"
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
                    className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    placeholder="كلمة المرور"
                    dir="ltr"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  رقم الموبايل (يستقبل مكالمات الدعم)
                </label>
                <div className="flex gap-2">
                  <select
                    value={form.countryCode}
                    onChange={(e) =>
                      setForm({ ...form, countryCode: e.target.value })
                    }
                    className="px-3 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all bg-white text-slate-700 font-semibold"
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
                    required
                    value={form.phone}
                    onChange={(e) =>
                      setForm({ ...form, phone: e.target.value })
                    }
                    className="flex-1 px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    placeholder="1XX XXX XXXX"
                    dir="ltr"
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  هذا الرقم لن يظهر للعملاء أو المناديب — المكالمات تمر عبر Twilio.
                </p>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-600/30 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? "جارٍ الإنشاء..." : "إنشاء حساب الدعم"}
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
    </section>
  );
}

function PromotionsTab() {
  const promo = useQuery(api.promotions.get);
  const update = useMutation(api.promotions.update);

  const [enabled, setEnabled] = useState(false);
  const [threshold, setThreshold] = useState("10");
  const [discountAmount, setDiscountAmount] = useState("10000");
  const [submitting, setSubmitting] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // تحميل القيم الحالية عند أول جلب
  useEffect(() => {
    if (promo && !loaded) {
      setEnabled(promo.enabled);
      setThreshold(String(promo.threshold));
      setDiscountAmount(String(promo.discountAmount));
      setLoaded(true);
    }
  }, [promo, loaded]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const th = parseInt(threshold, 10);
    const disc = parseFloat(discountAmount);
    if (isNaN(th) || th <= 0) {
      toast.error("عدد الباكتات يجب أن يكون أكبر من صفر");
      return;
    }
    if (isNaN(disc) || disc < 0) {
      toast.error("يرجى إدخال مبلغ خصم صحيح");
      return;
    }
    setSubmitting(true);
    try {
      await update({
        enabled,
        threshold: th,
        discountAmount: disc,
      });
      toast.success("تم حفظ إعدادات العرض بنجاح");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-slate-50 py-12 min-h-[60vh]">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-2">
          <BadgePercent className="w-6 h-6 text-blue-600" />
          العروض والخصومات
        </h2>

        {/* بطاقة الحالة الحالية */}
        <div
          className={`mb-6 rounded-2xl border-2 p-5 flex items-center gap-4 ${
            promo?.enabled
              ? "bg-emerald-50 border-emerald-300"
              : "bg-slate-50 border-slate-200"
          }`}
        >
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center ${
              promo?.enabled
                ? "bg-emerald-600 text-white"
                : "bg-slate-300 text-slate-600"
            }`}
          >
            <BadgePercent className="w-6 h-6" />
          </div>
          <div>
            <div className="font-bold text-slate-900">
              {promo?.enabled ? "العرض مفعّل حالياً" : "العرض موقوف حالياً"}
            </div>
            <div className="text-sm text-slate-600">
              {promo?.enabled
                ? `كل ${promo.threshold} باكت = خصم ${promo.discountAmount.toLocaleString("ar-EG")} ج.م`
                : "فعّل العرض ليظهر للعملاء في صفحة المنتجات"}
            </div>
          </div>
        </div>

        <form
          onSubmit={onSubmit}
          className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6"
        >
          {/* مفتاح التشغيل/الإيقاف */}
          <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <div className="font-semibold text-slate-900">تفعيل العرض</div>
              <div className="text-sm text-slate-500">
                عند التفعيل يظهر شريط العرض في صفحة المنتجات ويُطبق الخصم تلقائياً
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEnabled((v) => !v)}
              className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors ${
                enabled ? "bg-emerald-600" : "bg-slate-300"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  enabled ? "translate-x-8" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                عدد الباكتات (الحد الأدنى للخصم)
              </label>
              <input
                type="number"
                required
                min="1"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                placeholder="10"
                dir="ltr"
              />
              <p className="mt-1 text-xs text-slate-500">
                مثال: 10 يعني كل 10 باكت يحصل العميل على الخصم
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                مبلغ الخصم (ج.م) لكل {threshold || "10"} باكت
              </label>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                placeholder="10000"
                dir="ltr"
              />
              <p className="mt-1 text-xs text-slate-500">
                مثال: 10000 يعني خصم 10,000 ج.م على كل 10 باكت
              </p>
            </div>
          </div>

          {/* شرح طريقة الحساب */}
          <div className="p-4 rounded-xl bg-blue-50 border border-blue-100 text-sm text-blue-800">
            <div className="font-semibold mb-1">كيف يُحسب الخصم تلقائياً؟</div>
            <p>
              الخصم يُطبق بنسبة تناسبية على أي عدد فوق الحد الأدنى. مثال: لو الحد
              الأدنى 10 باكت والخصم 10,000 ج.م، فالعميل الذي يطلب 20 باكت يحصل
              على خصم 20,000 ج.م، و30 باكت يحصل على 30,000 ج.م، وهكذا.
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-600/30 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <BadgePercent className="w-5 h-5" />
            {submitting ? "جارٍ الحفظ..." : "حفظ إعدادات العرض"}
          </button>
        </form>
      </div>
    </section>
  );
}

function WelcomeTab() {
  const settings = useQuery(api.welcome.get);
  const save = useMutation(api.welcome.save);
  // قائمة خفيفة: اسم ورقم بس — بدل تحميل كل بيانات المستخدمين
  const users = useQuery(api.users.listCustomersLite, { limit: 300 });
  const markSent = useMutation(api.welcome.markSent);

  const [message, setMessage] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [voiceUrl, setVoiceUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // حالة تسجيل الصوت
  const [recording, setRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string>("");
  const [uploadingVoice, setUploadingVoice] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  // تحميل القيم الحالية عند أول جلب
  useEffect(() => {
    if (settings && !loaded) {
      setMessage(settings.message);
      setVideoUrl(settings.videoUrl);
      setVoiceUrl(settings.voiceUrl ?? "");
      setLoaded(true);
    }
  }, [settings, loaded]);

  // تنظيف عند إغلاق المكوّن
  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (mediaRecorderRef.current && recording) {
        mediaRecorderRef.current.stop();
      }
    };
  }, [recording]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setAudioBlob(blob);
        setAudioPreviewUrl(URL.createObjectURL(blob));
        // إيقاف كل المسارات
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordingTime(0);
      timerRef.current = window.setInterval(() => {
        setRecordingTime((t) => t + 1);
      }, 1000);
    } catch (err) {
      toast.error("تعذر الوصول للميكروفون — تأكد من السماح بالوصول للميكروفون");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      if (timerRef.current) window.clearInterval(timerRef.current);
    }
  };

  const discardRecording = () => {
    setAudioBlob(null);
    setAudioPreviewUrl("");
    setRecordingTime(0);
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) {
      toast.error("نص الرسالة مطلوب");
      return;
    }
    setSubmitting(true);
    try {
      // لو فيه تسجيل صوتي جديد، نرفعه أولاً
      let finalVoiceUrl = voiceUrl;
      if (audioBlob) {
        setUploadingVoice(true);
        finalVoiceUrl = await uploadVoice(audioBlob);
        setUploadingVoice(false);
      }
      await save({
        message: message.trim(),
        videoUrl: videoUrl.trim(),
        voiceUrl: finalVoiceUrl || undefined,
      });
      toast.success("تم حفظ رسالة الترحيب بنجاح");
      setAudioBlob(null);
      setAudioPreviewUrl("");
      setVoiceUrl(finalVoiceUrl);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setSubmitting(false);
      setUploadingVoice(false);
    }
  };

  // القائمة جاية مفلترة بالعملاء أصلاً من الخادم
  const customers = users ?? [];

  // فتح واتساب لكل العملاء واحد واحد بالرسالة الجاهزة
  const sendToAll = () => {
    const withPhone = customers.filter((c) => c.phone && isValidWaNumber(c.phone));
    const invalidCount = customers.filter(
      (c) => c.phone && !isValidWaNumber(c.phone),
    ).length;
    if (invalidCount > 0) {
      toast.warning(
        `${invalidCount} عميل رقمه غير صالح وهيتخطى — استخدم زر "تصحيح أرقام العملاء" في تبويب "تم إرسال الترحيب"`,
      );
    }
    if (withPhone.length === 0) {
      toast.error("لا يوجد عملاء بأرقام هواتف صالحة");
      return;
    }
    if (
      !confirm(
        `سيتم فتح واتساب لـ ${withPhone.length} عميل واحداً تلو الآخر من رقم الواتساب المفتوح على جهازك. اضغط موافق للمتابعة.`,
      )
    )
      return;

    // نفتح أول عميل، والباقي يفتح تباعاً
    withPhone.forEach((c, i) => {
      const text = buildWelcomeText(
        message,
        c.name || "عميل",
        "",
        "123123",
        videoUrl,
      );
      setTimeout(() => {
        window.open(waSendLink(waNumber(c.phone!), text), "_blank");
        // تسجيل العميل في قائمة المستلمين
        markSent({
          customerId: c._id,
          customerName: c.name || "عميل",
          customerPhone: c.phone!,
        }).catch(() => {});
      }, i * 1500);
    });
  };

  return (
    <section className="bg-slate-50 py-12 min-h-[60vh]">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-2">
          <MessageCircle className="w-6 h-6 text-blue-600" />
          رسالة الترحيب على واتساب
        </h2>

        {/* شرح المتغيرات */}
        <div className="mb-6 rounded-2xl border-2 border-blue-100 bg-blue-50 p-5">
          <div className="font-bold text-blue-900 mb-2">
            المتغيرات المتاحة في الرسالة
          </div>
          <p className="text-sm text-blue-800 mb-3">
            استخدم هذه المتغيرات وسيتم استبدالها تلقائياً ببيانات كل عميل:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
            <div className="flex items-center gap-2">
              <code className="px-2 py-1 rounded bg-white border border-blue-200 font-mono text-blue-700" dir="ltr">
                {"{name}"}
              </code>
              <span className="text-blue-800">اسم العميل</span>
            </div>
            <div className="flex items-center gap-2">
              <code className="px-2 py-1 rounded bg-white border border-blue-200 font-mono text-blue-700" dir="ltr">
                {"{username}"}
              </code>
              <span className="text-blue-800">اسم المستخدم</span>
            </div>
            <div className="flex items-center gap-2">
              <code className="px-2 py-1 rounded bg-white border border-blue-200 font-mono text-blue-700" dir="ltr">
                {"{password}"}
              </code>
              <span className="text-blue-800">كلمة المرور</span>
            </div>
            <div className="flex items-center gap-2">
              <code className="px-2 py-1 rounded bg-white border border-blue-200 font-mono text-blue-700" dir="ltr">
                {"{video}"}
              </code>
              <span className="text-blue-800">رابط الفيديو</span>
            </div>
          </div>
        </div>

        <form
          onSubmit={onSubmit}
          className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              نص الرسالة
            </label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={8}
              className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all resize-none"
              placeholder="اكتب رسالة الترحيب هنا..."
            />
            <p className="mt-1 text-xs text-slate-500">
              استخدم المتغيرات أعلاه لتخصيص الرسالة لكل عميل.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              رابط فيديو الشرح
            </label>
            <input
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
              placeholder="https://..."
              dir="ltr"
            />
            <p className="mt-1 text-xs text-slate-500">
              سيظهر هذا الرابط مكان المتغير {"{video}"} في الرسالة. لعرض معاينة
              مباشرة (صورة مصغرة) داخل واتساب، استخدم رابط فيديو مباشر ينتهي
              بصيغة مثل .mp4 أو رابط يوتيوب غير مُدرج (Unlisted).
            </p>
          </div>

          {/* تسجيل الرسالة الصوتية */}
          <div className="rounded-xl border-2 border-slate-200 p-5">
            <div className="flex items-center gap-2 mb-3">
              <Mic className="w-5 h-5 text-blue-600" />
              <span className="font-semibold text-slate-800">
                رسالة صوتية بصوتك (اختياري)
              </span>
            </div>
            <p className="text-sm text-slate-500 mb-4">
              سجّل رسالة ترحيب بصوتك لتعطي ثقة أكبر للعميل. سيتم إرسالها مع
              الرسالة النصية.
            </p>

            {!recording && !audioBlob && !voiceUrl && (
              <button
                type="button"
                onClick={startRecording}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-red-500 to-rose-600 shadow-lg hover:scale-105 transition-all"
              >
                <Mic className="w-5 h-5" />
                بدء التسجيل
              </button>
            )}

            {recording && (
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
                  </span>
                  <span className="font-mono text-lg font-bold text-red-600" dir="ltr">
                    {formatTime(recordingTime)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl font-semibold text-white bg-slate-800 hover:bg-slate-900 transition-all"
                >
                  <Pause className="w-5 h-5" />
                  إيقاف
                </button>
              </div>
            )}

            {(audioBlob || voiceUrl) && !recording && (
              <div className="space-y-3">
                <audio
                  controls
                  src={audioPreviewUrl || voiceUrl}
                  className="w-full"
                />
                <div className="flex items-center gap-2">
                  {audioBlob && (
                    <button
                      type="button"
                      onClick={discardRecording}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-red-700 bg-red-50 hover:bg-red-100 transition-colors text-sm"
                    >
                      <Trash className="w-4 h-4" />
                      حذف التسجيل
                    </button>
                  )}
                  {!audioBlob && voiceUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setVoiceUrl("");
                        setAudioPreviewUrl("");
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-red-700 bg-red-50 hover:bg-red-100 transition-colors text-sm"
                    >
                      <Trash className="w-4 h-4" />
                      حذف الصوت المحفوظ
                    </button>
                  )}
                  {!audioBlob && (
                    <button
                      type="button"
                      onClick={startRecording}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors text-sm"
                    >
                      <Mic className="w-4 h-4" />
                      إعادة التسجيل
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || uploadingVoice}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-600/30 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <MessageCircle className="w-5 h-5" />
            {submitting || uploadingVoice ? "جارٍ الحفظ..." : "حفظ الرسالة"}
          </button>
        </form>

        {/* إرسال للجميع */}
        <div className="mt-6 bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/20">
              <Send className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                إرسال الرسالة للعملاء
              </h3>
              <p className="text-sm text-slate-500">
                يفتح واتساب لكل عميل بالرسالة الجاهزة (واحداً تلو الآخر)
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800 mb-4">
            <p className="font-semibold mb-1">تنبيه مهم:</p>
            <p>
              واتساب لا يسمح بالإرسال التلقائي الكامل بدون خدمة مدفوعة. هذا الزر
              يفتح محادثة واتساب لكل عميل بالرسالة جاهزة، وتضغط أنت زر الإرسال.
              عدد العملاء الحالي: {customers.length} عميل.
            </p>
            <p className="mt-2">
              الرسالة هتتبعت من رقم الواتساب المفتوح على جهازك حالياً — عشان
              العملاء يطمنوا إنها جاية منك شخصياً.
            </p>
          </div>

          {/* تحذير خطر الحظر */}
          <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800 mb-4">
            <p className="font-semibold mb-1 flex items-center gap-2">
              <Lock className="w-4 h-4" />
              تحذير: خطر حظر رقمك على واتساب
            </p>
            <p>
              الإرسال الجماعي السريع لعدد كبير من العملاء قد يجعل واتساب يحظر
              رقمك مؤقتاً أو نهائياً. لتجنّب ذلك:
            </p>
            <ul className="list-disc list-inside mt-2 space-y-1">
              <li>أرسل على دفعات صغيرة (10–20 عميل في اليوم كحد أقصى).</li>
              <li>تأكد أن العميل يتوقع رسالتك قبل الإرسال.</li>
              <li>اجعل الرسالة شخصية (تحتوي اسم العميل) — وهذا ما يفعله التطبيق تلقائياً.</li>
              <li>لا ترسل نفس الرسالة الحرفية لعدد كبير دفعة واحدة.</li>
            </ul>
          </div>

          <button
            onClick={sendToAll}
            disabled={customers.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 shadow-lg shadow-emerald-600/30 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send className="w-5 h-5" />
            إرسال للجميع ({customers.length} عميل)
          </button>
        </div>

      </div>
    </section>
  );
}

// رفع ملف صوتي إلى التخزين وإرجاع رابط مباشر
// نستخدم خدمة تخزين مجانية (tmpfiles.org) تدعم الرفع المباشر من المتصفح
async function uploadVoice(blob: Blob): Promise<string> {
  const formData = new FormData();
  formData.append("file", blob, "welcome-voice.webm");

  const res = await fetch("https://tmpfiles.org/api/v1/upload", {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    throw new Error("تعذر رفع الملف الصوتي — حاول مرة أخرى");
  }

  const data = await res.json();
  // tmpfiles يرجع رابط بصيغة /api/v1/f/... نحوله لرابط مباشر
  const url = data?.data?.url ?? "";
  if (!url) throw new Error("تعذر رفع الملف الصوتي");

  // تحويل الرابط إلى صيغة التحميل المباشر
  return url.replace("/api/v1/f/", "/dl/");
}

// توليد نص الرسالة النهائي باستبدال المتغيرات
function WelcomeSentTab() {
  // قائمة خفيفة: اسم ورقم بس — بدل تحميل كل بيانات المستخدمين
  const users = useQuery(api.users.listCustomersLite, { limit: 300 });
  const sentList = useQuery(api.welcome.listSent);
  const welcomeSettings = useQuery(api.welcome.get);
  const markSent = useMutation(api.welcome.markSent);
  const removeSent = useMutation(api.welcome.removeSent);
  const fixPhones = useMutation(api.phone.normalizeAllPhones);
  const [fixing, setFixing] = useState(false);

  // إصلاح كل أرقام العملاء المحفوظة بصيغة قديمة (تبدأ بصفر) عشان زرار واتساب يشتغل
  const onFixPhones = async () => {
    setFixing(true);
    try {
      const result = await fixPhones({});
      toast.success(
        `تم تصحيح ${result.usersFixed} رقم عميل — زرار واتساب هيشتغل معاهم دلوقتي`,
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setFixing(false);
    }
  };

  // القائمة جاية مفلترة بالعملاء أصلاً من الخادم
  const customers = users ?? [];

  // حالة البحث (بالاسم أو رقم الهاتف)
  const [searchQuery, setSearchQuery] = useState("");

  // المجموعة المفتوحة حالياً (كل مجموعة زرار لوحدها بيفتح صفحتها)
  const [activeGroup, setActiveGroup] = useState<string>("واتس مصطفي");

  // مجموعة معرّفات العملاء الذين استلموا الرسالة
  const sentIds = new Set((sentList ?? []).map((s) => s.customerId));

  // العملاء الذين لم يستلموا الرسالة بعد
  const notSent = customers.filter((c) => !sentIds.has(c._id));

  // فلترة حسب البحث
  const matchesQuery = (name: string, phone: string) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return name.toLowerCase().includes(q) || phone.toLowerCase().includes(q);
  };

  // قائمة المجموعات الثابتة
  const GROUPS = ["واتس مصطفي", "واتس MK", "واتس كريم"];

  // تحويل اسم المجموعة القديم (داتا ١/٢/٣) إلى الاسم الجديد (واتس ...)
  // عشان العملاء اللي لسه متسجلين بالأسماء القديمة يظهروا في الخانة الصحيحة
  const normalizeGroup = (raw: string | undefined | null): string => {
    const g = (raw ?? "").trim();
    if (!g) return "بدون مجموعة";
    // الأسماء القديمة
    if (g === "داتا ١" || g === "داتا 1" || g === "داتا 1" || g === "داتا ١") {
      return "واتس مصطفي";
    }
    if (g === "داتا ٢" || g === "داتا 2" || g === "داتا 2") {
      return "واتس MK";
    }
    if (g === "داتا ٣" || g === "داتا 3" || g === "داتا 3") {
      return "واتس كريم";
    }
    return g;
  };

  // تقسيم العملاء حسب المجموعة (العميل بدون مجموعة يروح لـ "بدون مجموعة")
  const groupCustomers = (list: any[]) => {
    const map: Record<string, any[]> = {};
    for (const c of list) {
      const g = normalizeGroup(c.dataGroup);
      if (!map[g]) map[g] = [];
      map[g].push(c);
    }
    return map;
  };

  // تقسيم المستلمين حسب المجموعة (نرجع للمجموعة من بيانات العميل)
  const sentByGroup: Record<string, any[]> = {};
  for (const s of sentList ?? []) {
    const customer = customers.find((c) => c._id === s.customerId);
    const g = normalizeGroup(customer?.dataGroup);
    if (!sentByGroup[g]) sentByGroup[g] = [];
    sentByGroup[g].push(s);
  }

  const notSentByGroup = groupCustomers(notSent);

  // كل المجموعات الموجودة فعلياً (الثابتة + أي مجموعة تانية + بدون مجموعة)
  const allGroups = Array.from(
    new Set([
      ...GROUPS,
      ...Object.keys(sentByGroup),
      ...Object.keys(notSentByGroup),
    ]),
  );

  const onRemoveSent = async (id: string) => {
    try {
      await removeSent({ id: id as any });
      toast.success("تم الحذف من القائمة");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    }
  };

  // إرسال رسالة الترحيب لعميل لم يستلمها بعد
  const sendToCustomer = (c: any) => {
    if (!c.phone) {
      toast.error("هذا العميل ليس لديه رقم هاتف");
      return;
    }
    // نحوّل الرقم للصيغة الدولية قبل الفتح — ده اللي بيخلي واتساب يفتح المحادثة
    const wa = waNumber(c.phone);
    if (!wa || wa.length < 10 || wa.length > 15) {
      toast.error(
        `رقم ${c.name ?? "العميل"} غير صحيح (${c.phone}) — صحّح الرقم الأول`,
      );
      return;
    }
    const text = buildWelcomeText(
      welcomeSettings?.message ?? DEFAULT_WELCOME_MESSAGE,
      c.name || "عميل",
      "",
      "123123",
      welcomeSettings?.videoUrl ?? "",
    );
    window.open(waSendLink(wa, text), "_blank");
    markSent({
      customerId: c._id,
      customerName: c.name || "عميل",
      customerPhone: c.phone,
    }).catch(() => {});
  };

  return (
    <section className="bg-slate-50 py-12 min-h-[60vh]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400 to-yellow-500 text-white flex items-center justify-center shadow-lg shadow-amber-500/20">
            <CheckCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              متابعة رسائل الترحيب
            </h2>
            <p className="text-sm text-slate-500">
              العملاء متقسمين تلقائياً حسب المجموعة — وكل مجموعة فيها اللي اتبعتله واللي لسه
            </p>
          </div>
        </div>

        {/* أزرار المجموعات — كل مجموعة زرار لوحده بيفتح صفحتها */}
        <div className="mb-6">
          <div className="flex flex-wrap gap-3">
            {allGroups.map((group) => {
              const groupSent = sentByGroup[group] ?? [];
              const groupNotSent = notSentByGroup[group] ?? [];
              const isActive = activeGroup === group;
              return (
                <button
                  key={group}
                  onClick={() => setActiveGroup(group)}
                  className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl font-bold transition-all ${
                    isActive
                      ? "bg-gradient-to-l from-indigo-600 to-blue-700 text-white shadow-lg shadow-indigo-600/30 scale-105"
                      : "bg-white text-slate-700 border-2 border-slate-200 hover:border-indigo-300 hover:shadow-md"
                  }`}
                >
                  <Users className="w-5 h-5" />
                  <span>{group}</span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {groupNotSent.length + groupSent.length}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* حقل البحث */}
        <div className="mb-8 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative max-w-md flex-1">
            <Search className="w-5 h-5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالاسم أو رقم الهاتف..."
              className="w-full pr-10 pl-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all text-sm bg-white"
            />
          </div>
          <button
            onClick={onFixPhones}
            disabled={fixing}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-emerald-700 bg-emerald-50 border-2 border-emerald-200 hover:bg-emerald-100 transition-all text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            title="يصلّح أرقام العملاء القديمة اللي بتبدأ بصفر عشان واتساب يفتح معاهم"
          >
            {fixing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <WhatsAppIcon className="w-4 h-4" />
            )}
            {fixing ? "جارٍ التصحيح..." : "تصحيح أرقام العملاء"}
          </button>
        </div>

        {/* حالة التحميل */}
        {users === undefined && (
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => (
              <div
                key={i}
                className="animate-pulse h-24 bg-slate-200 rounded-2xl"
              />
            ))}
          </div>
        )}

        {/* صفحة المجموعة المختارة */}
        {users &&
          (() => {
            const group = activeGroup;
            const groupSent = (sentByGroup[group] ?? []).filter((s) =>
              matchesQuery(s.customerName ?? "", s.customerPhone ?? ""),
            );
            const groupNotSent = (notSentByGroup[group] ?? []).filter((c) =>
              matchesQuery(c.name ?? "", c.phone ?? ""),
            );

            return (
              <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                {/* رأس المجموعة */}
                <div className="px-6 py-4 bg-gradient-to-l from-indigo-600 to-blue-700 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-white/20 text-white flex items-center justify-center">
                      <Users className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-white">{group}</h3>
                      <p className="text-xs text-blue-100">
                        {groupNotSent.length + groupSent.length} عميل
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-100 text-xs font-semibold">
                      <CheckCheck className="w-3.5 h-3.5" />
                      اتبعت لـ {groupSent.length}
                    </span>
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-500/20 text-amber-100 text-xs font-semibold">
                      <Send className="w-3.5 h-3.5" />
                      متبقي {groupNotSent.length}
                    </span>
                  </div>
                </div>

                <div className="p-6 space-y-6">
                  {/* قسم: اللي اتبعتلهم */}
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                        <CheckCheck className="w-4 h-4" />
                      </div>
                      <h4 className="font-bold text-slate-800">
                        تم إرسال لهم
                      </h4>
                      <span className="text-xs font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                        {groupSent.length}
                      </span>
                    </div>

                    {groupSent.length === 0 ? (
                      <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                        <CheckCheck className="w-8 h-8 text-slate-300 mx-auto" />
                        <p className="mt-2 text-sm text-slate-500">
                          مفيش عملاء اتبعتلهم رسالة في المجموعة دي
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-slate-200 overflow-hidden">
                        <div className="overflow-x-auto">
                          <table className="w-full">
                            <thead className="bg-slate-50">
                              <tr>
                                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                                  العميل
                                </th>
                                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                                  الهاتف
                                </th>
                                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                                  تاريخ الإرسال
                                </th>
                                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                                  إجراءات
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {groupSent.map((s) => (
                                <tr
                                  key={s._id}
                                  className="border-t border-slate-100 hover:bg-slate-50 transition-colors"
                                >
                                  <td className="px-4 py-3">
                                    <div className="flex items-center gap-2">
                                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center font-bold text-sm">
                                        {(s.customerName ?? "؟").charAt(0)}
                                      </div>
                                      <span className="font-semibold text-slate-900 text-sm">
                                        {s.customerName}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span
                                      dir="ltr"
                                      className="text-slate-600 text-sm"
                                    >
                                      {s.customerPhone}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className="inline-flex items-center gap-1 text-slate-600 text-sm whitespace-nowrap">
                                      <CalendarDays className="w-3.5 h-3.5 text-emerald-500" />
                                      {formatDateTime(s.sentAt)}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3">
                                    <button
                                      onClick={() => onRemoveSent(s._id)}
                                      className="p-2 rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors"
                                      title="حذف من القائمة"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* قسم: اللي لسه متبعتلوش */}
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                        <Send className="w-4 h-4" />
                      </div>
                      <h4 className="font-bold text-slate-800">
                        لم يتم إرسال لهم بعد
                      </h4>
                      <span className="text-xs font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                        {groupNotSent.length}
                      </span>
                    </div>

                    {groupNotSent.length === 0 ? (
                      <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                        <Send className="w-8 h-8 text-slate-300 mx-auto" />
                        <p className="mt-2 text-sm text-slate-500">
                          كل عملاء المجموعة دي استلموا رسالة الترحيب
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-slate-200 overflow-hidden">
                        <div className="overflow-x-auto">
                          <table className="w-full">
                            <thead className="bg-slate-50">
                              <tr>
                                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                                  العميل
                                </th>
                                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                                  اسم المستخدم
                                </th>
                                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                                  الهاتف
                                </th>
                                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                                  إرسال
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {groupNotSent.map((c) => (
                                <tr
                                  key={c._id}
                                  className="border-t border-slate-100 hover:bg-slate-50 transition-colors"
                                >
                                  <td className="px-4 py-3">
                                    <div className="flex items-center gap-2">
                                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-sm">
                                        {(c.name ?? c.email ?? "؟").charAt(0)}
                                      </div>
                                      <span className="font-semibold text-slate-900 text-sm">
                                        {c.name ?? "بدون اسم"}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span
                                      dir="ltr"
                                      className="text-slate-600 font-mono text-sm"
                                    >
                                      {c.email ?? "—"}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span dir="ltr" className="text-slate-600">
                                      {c.phone ?? "—"}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3">
                                    {c.phone ? (
                                      <button
                                        onClick={() => sendToCustomer(c)}
                                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-yellow-500 text-amber-950 hover:from-amber-500 hover:to-yellow-600 shadow-md shadow-amber-500/30 hover:scale-105 transition-all text-sm font-bold"
                                        title="إرسال رسالة الترحيب عبر واتساب"
                                      >
                                        <WhatsAppIcon className="w-4 h-4" />
                                        إرسال
                                      </button>
                                    ) : (
                                      <span className="text-slate-400 text-sm">
                                        —
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
      </div>
    </section>
  );
}

function SettingsTab() {
  const changePassword = useAction(api.users.changeMyPassword);
  const orderSettings = useQuery(api.settings.get);
  const updateOrderSettings = useMutation(api.settings.update);
  const togglePause = useMutation(api.settings.togglePause);
  const updateDeliveryFee = useMutation(api.settings.updateDeliveryFee);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // حالة مواعيد استقبال الطلبات
  const [openHour, setOpenHour] = useState("12");
  const [closeHour, setCloseHour] = useState("22");
  const [hoursLoaded, setHoursLoaded] = useState(false);
  const [savingHours, setSavingHours] = useState(false);
  const [togglingPause, setTogglingPause] = useState(false);

  // حالة ثمن التوصيل
  const [deliveryFee, setDeliveryFee] = useState("250");
  const [feeLoaded, setFeeLoaded] = useState(false);
  const [savingFee, setSavingFee] = useState(false);

  // تحميل القيم الحالية عند أول جلب
  useEffect(() => {
    if (orderSettings && !hoursLoaded) {
      setOpenHour(String(orderSettings.openHour));
      setCloseHour(String(orderSettings.closeHour));
      setHoursLoaded(true);
    }
    if (orderSettings && !feeLoaded) {
      setDeliveryFee(String(orderSettings.deliveryFee ?? 250));
      setFeeLoaded(true);
    }
  }, [orderSettings, hoursLoaded, feeLoaded]);

  const onSaveFee = async (e: React.FormEvent) => {
    e.preventDefault();
    const fee = parseFloat(deliveryFee);
    if (isNaN(fee) || fee < 0) {
      toast.error("يرجى إدخال ثمن توصيل صحيح");
      return;
    }
    setSavingFee(true);
    try {
      await updateDeliveryFee({ deliveryFee: fee });
      toast.success("تم حفظ ثمن التوصيل بنجاح");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setSavingFee(false);
    }
  };

  const onSaveHours = async (e: React.FormEvent) => {
    e.preventDefault();
    const open = parseInt(openHour, 10);
    const close = parseInt(closeHour, 10);
    if (isNaN(open) || isNaN(close)) {
      toast.error("يرجى اختيار ساعات صحيحة");
      return;
    }
    if (open === close) {
      toast.error("ساعة الفتح والإغلاق لا يمكن أن تكونا متطابقتين");
      return;
    }
    setSavingHours(true);
    try {
      await updateOrderSettings({ openHour: open, closeHour: close });
      toast.success("تم حفظ مواعيد استقبال الطلبات بنجاح");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setSavingHours(false);
    }
  };

  // قائمة الساعات للاختيار
  const hourOptions = Array.from({ length: 24 }, (_, i) => i);

  const onTogglePause = async () => {
    setTogglingPause(true);
    try {
      const next = !(orderSettings?.ordersPaused ?? false);
      await togglePause({ paused: next });
      toast.success(
        next
          ? "تم إيقاف استقبال الطلبات الجديدة مؤقتاً"
          : "تم إعادة تشغيل استقبال الطلبات",
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setTogglingPause(false);
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 4) {
      toast.error("كلمة المرور يجب أن تكون 4 أحرف على الأقل");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("كلمتا المرور غير متطابقتين");
      return;
    }
    setSubmitting(true);
    try {
      await changePassword({ newPassword });
      toast.success("تم تغيير كلمة المرور بنجاح");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-slate-50 py-12 min-h-[60vh]">
      <div className="max-w-xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-2">
          <Settings className="w-6 h-6 text-blue-600" />
          الإعدادات
        </h2>

        {/* مواعيد استقبال الطلبات */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 mb-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/20">
              <CalendarDays className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                مواعيد استقبال الطلبات الجديدة
              </h3>
              <p className="text-sm text-slate-500">
                تحكم في الساعة التي يُفتح ويُقفل فيها استقبال الطلبات
              </p>
            </div>
          </div>

          {/* زر الإيقاف المؤقت للطلبات */}
          <div
            className={`mb-6 rounded-2xl border-2 p-5 flex items-center justify-between gap-4 ${
              orderSettings?.ordersPaused
                ? "bg-red-50 border-red-300"
                : "bg-emerald-50 border-emerald-200"
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                  orderSettings?.ordersPaused
                    ? "bg-red-600 text-white"
                    : "bg-emerald-600 text-white"
                }`}
              >
                {orderSettings?.ordersPaused ? (
                  <Pause className="w-6 h-6" />
                ) : (
                  <Play className="w-6 h-6" />
                )}
              </div>
              <div>
                <div className="font-bold text-slate-900">
                  {orderSettings?.ordersPaused
                    ? "الطلبات موقوفة مؤقتاً"
                    : "استقبال الطلبات مفعّل"}
                </div>
                <div className="text-sm text-slate-600">
                  {orderSettings?.ordersPaused
                    ? "لن يستطيع العملاء إرسال أي طلب جديد حتى تعيد التشغيل"
                    : "العملاء يستطيعون إرسال الطلبات خلال المواعيد المحددة"}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onTogglePause}
              disabled={togglingPause}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                orderSettings?.ordersPaused
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600 hover:scale-105"
                  : "bg-gradient-to-r from-red-500 to-rose-600 hover:scale-105"
              }`}
            >
              {togglingPause ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : orderSettings?.ordersPaused ? (
                <Play className="w-5 h-5" />
              ) : (
                <Pause className="w-5 h-5" />
              )}
              {togglingPause
                ? "جارٍ التحديث..."
                : orderSettings?.ordersPaused
                  ? "إعادة تشغيل الطلبات"
                  : "إيقاف الطلبات مؤقتاً"}
            </button>
          </div>

          <form onSubmit={onSaveHours} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  ساعة الفتح (يبدأ استقبال الطلبات)
                </label>
                <select
                  value={openHour}
                  onChange={(e) => setOpenHour(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none bg-white"
                >
                  {hourOptions.map((h) => (
                    <option key={h} value={h}>
                      {h === 0
                        ? "12 منتصف الليل"
                        : h === 12
                          ? "12 ظهراً"
                          : h < 12
                            ? `${h} صباحاً`
                            : `${h - 12} مساءً`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  ساعة الإغلاق (يتوقف استقبال الطلبات)
                </label>
                <select
                  value={closeHour}
                  onChange={(e) => setCloseHour(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none bg-white"
                >
                  {hourOptions.map((h) => (
                    <option key={h} value={h}>
                      {h === 0
                        ? "12 منتصف الليل"
                        : h === 12
                          ? "12 ظهراً"
                          : h < 12
                            ? `${h} صباحاً`
                            : `${h - 12} مساءً`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-100 text-sm text-emerald-800">
              <p>
                الطلبات الجديدة تُستقبل فقط خلال هذه الفترة. خارجها، يظهر للعميل
                تنبيه بأن المواعيد مغلقة ولا يمكنه إرسال طلب جديد.
              </p>
            </div>

            <button
              type="submit"
              disabled={savingHours}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 shadow-lg shadow-emerald-600/30 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CalendarDays className="w-5 h-5" />
              {savingHours ? "جارٍ الحفظ..." : "حفظ المواعيد"}
            </button>
          </form>
        </div>

        {/* ثمن التوصيل */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 mb-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-lg shadow-amber-600/20">
              <Truck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                ثمن التوصيل
              </h3>
              <p className="text-sm text-slate-500">
                السعر الذي يُخصم من كل مشوار توصيل عند حساب صافي المندوب
              </p>
            </div>
          </div>

          <form onSubmit={onSaveFee} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                ثمن التوصيل لكل مشوار (ج.م)
              </label>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
                className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-100 outline-none transition-all"
                placeholder="250"
                dir="ltr"
              />
              <p className="mt-1 text-xs text-slate-500">
                مثال: 250 يعني خصم 250 ج.م من كل مشوار يسلّمه المندوب
              </p>
            </div>

            <div className="p-4 rounded-xl bg-amber-50 border border-amber-100 text-sm text-amber-800">
              <p>
                يُحسب الصافي للمندوب كالتالي: إجمالي التحصيلات − (عدد المشاوير ×
                ثمن التوصيل). يظهر هذا التقرير يومياً في تبويب "الحسابات".
              </p>
            </div>

            <button
              type="submit"
              disabled={savingFee}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-amber-500 to-orange-600 shadow-lg shadow-amber-600/30 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Truck className="w-5 h-5" />
              {savingFee ? "جارٍ الحفظ..." : "حفظ ثمن التوصيل"}
            </button>
          </form>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-600/20">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                تغيير كلمة المرور
              </h3>
              <p className="text-sm text-slate-500">
                غيّر كلمة المرور الخاصة بحسابك
              </p>
            </div>
          </div>

          <form onSubmit={onSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                كلمة المرور الجديدة
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                placeholder="كلمة المرور الجديدة"
                dir="ltr"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                تأكيد كلمة المرور
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                placeholder="أعد كتابة كلمة المرور"
                dir="ltr"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-600/30 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <KeyRound className="w-5 h-5" />
              {submitting ? "جارٍ التغيير..." : "تغيير كلمة المرور"}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}

function CustomersTab() {
  const welcomeSettings = useQuery(api.welcome.get);
  const markSent = useMutation(api.welcome.markSent);
  const create = useAction(api.users.createCustomer);
  const bulkCreate = useAction(api.users.bulkCreateCustomers);
  const importDrive = useAction(api.users.importFromGoogleDrive);
  const deleteCustomer = useMutation(api.users.deleteCustomer);
  const changePassword = useAction(api.users.changeCustomerPassword);
  const setDataGroup = useMutation(api.users.setDataGroup);
  const deleteDuplicates = useMutation(api.duplicates.deleteDuplicates);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<CustomerForm>(emptyCustomer);
  const [submitting, setSubmitting] = useState(false);

  // حالة البحث عن عميل (بالاسم أو رقم الهاتف)
  // بنأخر البحث شوية بعد آخر حرف عشان ميبعتش طلب مع كل ضغطة زرار
  const [searchQuery, setSearchQuery] = useState("");
  const [searchInput, setSearchInput] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setSearchQuery(searchInput.trim()), 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  // فلتر المجموعة (واتس مصطفي / واتس MK / واتس كريم / الكل)
  const [groupFilter, setGroupFilter] = useState("الكل");

  // ترقيم الصفحات — بنعرض 100 عميل في الصفحة عشان تلف على كل العملاء بسرعة
  const PAGE_SIZE = 10;
  const [page, setPage] = useState(0);

  // جلب العملاء مع ترقيم الصفحات والبحث والفلترة (من قاعدة البيانات مباشرة)
  const customersResult = useQuery(api.users.listCustomers, {
    page,
    pageSize: PAGE_SIZE,
    search: searchQuery,
    group: groupFilter,
  });

  const customers = customersResult?.customers ?? [];
  const hasMore = customersResult?.hasMore ?? false;

  // العدد الإجمالي بيجي من عدّاد منفصل (سريع) — عشان التنقل بين الصفحات يبقى صح
  const totalCount = useQuery(api.users.countCustomers, {
    group: groupFilter,
  });
  const totalCustomers = searchQuery
    ? (customersResult?.total ?? 0)
    : (totalCount ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalCustomers / PAGE_SIZE));

  // لو الصفحة الحالية بقت فاضية بعد حذف عملاء، نرجع لآخر صفحة فيها بيانات
  useEffect(() => {
    if (customersResult && page > 0 && page >= totalPages) {
      setPage(Math.max(0, totalPages - 1));
    }
  }, [customersResult, page, totalPages]);

  // لما المستخدم يبحث أو يغيّر الفلتر، نرجع لأول صفحة
  const resetPage = () => setPage(0);

  // حالة نافذة الرفع الجماعي
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [bulkGroup, setBulkGroup] = useState("واتس مصطفي");
  const [bulkResult, setBulkResult] = useState<{
    added: number;
    skipped: number;
    grouped: number;
  } | null>(null);

  // حالة استيراد جوجل درايف
  const [driveUrl, setDriveUrl] = useState("");
  const [driveSubmitting, setDriveSubmitting] = useState(false);

  const openCreate = () => {
    setForm(emptyCustomer);
    setModalOpen(true);
  };

  const openBulk = () => {
    setBulkText("");
    setBulkResult(null);
    setDriveUrl("");
    setBulkGroup("واتس مصطفي");
    setBulkOpen(true);
  };

  // استيراد من رابط جوجل درايف
  const onSubmitDrive = async () => {
    if (!driveUrl.trim()) {
      toast.error("الصق رابط جوجل درايف أولاً");
      return;
    }
    setDriveSubmitting(true);
    setBulkResult(null);
    try {
      const result = await importDrive({
        url: driveUrl.trim(),
        dataGroup: bulkGroup,
      });
      setBulkResult(result);
      if (result.grouped > 0) {
        toast.success(
          `تم نقل ${result.grouped} عميل إلى ${bulkGroup} بنفس حساباتهم القديمة`,
        );
      }
      if (result.added > 0) {
        toast.success(`تمت إضافة ${result.added} عميل جديد من جوجل درايف`);
      }
      if (result.skipped > 0) {
        toast.warning(`تم تخطي ${result.skipped} عميل (رقم مكرر أو اسم فارغ)`);
      }
      setDriveUrl("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.");
    } finally {
      setDriveSubmitting(false);
    }
  };

  // تحليل النص الملصوق: كل سطر = عميل (اسم + رقم)
  // يقبل الفواصل: فاصلة، تاب، فاصلة منقوطة، أو مسافة
  const parseBulkText = (text: string) => {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    const customers: { name: string; phone: string }[] = [];
    for (const line of lines) {
      // نتخطى سطر العناوين لو موجود (اسم/رقم)
      if (/^(اسم|الاسم|name|full name|fullname|رقم|الهاتف|phone)/i.test(line))
        continue;

      // نقسم السطر على فاصلة أو تاب أو فاصلة منقوطة
      const parts = line.split(/[,;\t]/).map((p) => p.trim());
      if (parts.length === 0) continue;

      // لو فيه جزء واحد فقط: نحاول نفصل الاسم عن الرقم (الرقم في الآخر)
      let name = "";
      let phone = "";
      if (parts.length === 1) {
        const single = parts[0];
        // نفصل الرقم عن الاسم: الرقم هو آخر مجموعة أرقام متتالية
        const m = single.match(/^(.*?)(\+?\d[\d\s-]{6,})$/);
        if (m) {
          name = m[1].trim();
          phone = m[2].replace(/\s+/g, "");
        } else {
          name = single;
        }
      } else {
        // أول جزء = الاسم، آخر جزء = الرقم (لو فيه أرقام)
        name = parts[0];
        const last = parts[parts.length - 1];
        phone = /\d/.test(last) ? last.replace(/\s+/g, "") : "";
      }

      if (name) {
        customers.push({ name, phone });
      }
    }
    return customers;
  };

  const onSubmitBulk = async () => {
    const customers = parseBulkText(bulkText);
    if (customers.length === 0) {
      toast.error("لم يتم العثور على عملاء — تأكد من كتابة اسم ورقم في كل سطر");
      return;
    }
    setBulkSubmitting(true);
    setBulkResult(null);
    try {
      // نقسم القائمة لدفعات صغيرة (50 عميل لكل دفعة) عشان نضمن
      // إن الرفع الكبير (1000+) يخلص بنجاح من غير ما يعلّق أو يتجاوز حد الوقت
      const CHUNK = 50;
      let totalAdded = 0;
      let totalSkipped = 0;
      let totalGrouped = 0;

      for (let i = 0; i < customers.length; i += CHUNK) {
        const chunk = customers.slice(i, i + CHUNK);
        const result = await bulkCreate({
          customers: chunk,
          dataGroup: bulkGroup,
        });
        totalAdded += result.added;
        totalSkipped += result.skipped;
        totalGrouped += result.grouped ?? 0;
        // تحديث النتيجة تدريجياً عشان المستخدم يشوف التقدم
        setBulkResult({
          added: totalAdded,
          skipped: totalSkipped,
          grouped: totalGrouped,
        });
      }

      if (totalGrouped > 0) {
        toast.success(
          `تم نقل ${totalGrouped} عميل إلى ${bulkGroup} بنفس حساباتهم القديمة`,
        );
      }
      if (totalAdded > 0) {
        toast.success(`تمت إضافة ${totalAdded} عميل جديد بنجاح`);
      }
      if (totalSkipped > 0) {
        toast.warning(
          `تم تخطي ${totalSkipped} عميل (رقم مكرر أو اسم فارغ)`,
        );
      }
      setBulkText("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.");
    } finally {
      setBulkSubmitting(false);
    }
  };

  // رفع ملف CSV/Excel وقراءته
  // يدعم ملفات الإكسيل الحقيقية (xlsx/xls) وملفات CSV النصية
  const onFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const customers = await readCustomersFromFile(file);
      if (customers.length === 0) {
        toast.error(
          "لم يتم العثور على أسماء وأرقام في الملف — تأكد أن الملف يحتوي على عمود اسم وعمود رقم",
        );
        return;
      }
      // نحول القائمة لنص (اسم + رقم في كل سطر) عشان تظهر للمراجعة
      const text = customers
        .map((c) => `${c.name}, ${c.phone}`)
        .join("\n");
      setBulkText((prev) => (prev ? prev + "\n" + text : text));
      toast.success(
        `تم قراءة ${customers.length} عميل من الملف — راجع القائمة ثم اضغط إضافة`,
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "تعذر قراءة الملف — تأكد أنه ملف إكسيل أو CSV صحيح",
      );
    }
    e.target.value = "";
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.email || !form.password) {
      toast.error("الإيميل وكلمة المرور مطلوبان");
      return;
    }
    setSubmitting(true);
    try {
      await create({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        phone: form.phone.trim()
          ? `${form.countryCode}${form.phone.trim()}`
          : "",
        dataGroup: form.dataGroup,
      });
      toast.success("تم إنشاء حساب العميل بنجاح");
      setModalOpen(false);
      setForm(emptyCustomer);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  // تحويل اسم المجموعة القديم (داتا ١/٢/٣) إلى الاسم الجديد (واتس ...)
  const normalizeGroup = (raw: string | undefined | null): string => {
    const g = (raw ?? "").trim();
    if (!g) return "بدون مجموعة";
    if (g === "داتا ١" || g === "داتا 1") return "واتس مصطفي";
    if (g === "داتا ٢" || g === "داتا 2") return "واتس MK";
    if (g === "داتا ٣" || g === "داتا 3") return "واتس كريم";
    return g;
  };

  // كل المجموعات المتاحة في القائمة المنسدلة: الثابتة + أي مجموعة قديمة موجودة
  // عشان أي عميل (حتى اللي بدون مجموعة) يقدر يتحول لأي داتا
  const groupOptions = Array.from(
    new Set([
      ...DATA_GROUPS,
      ...customers.map((c) => normalizeGroup(c.dataGroup)),
    ]),
  ).filter((g) => g !== "بدون مجموعة");

  const onDeleteCustomer = async (id: string, name: string) => {
    if (!confirm(`هل أنت متأكد من حذف العميل "${name}" نهائياً؟`)) return;
    try {
      await deleteCustomer({ userId: id as any });
      toast.success("تم حذف العميل بنجاح");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    }
  };

  // تغيير مجموعة عميل (واتس مصطفي / واتس MK / واتس كريم)
  const onChangeGroup = async (id: string, group: string) => {
    try {
      await setDataGroup({ userId: id as any, dataGroup: group });
      toast.success(`تم نقل العميل إلى ${group}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    }
  };

  // حالة نافذة حذف العملاء المتكررة
  const [dupOpen, setDupOpen] = useState(false);
  const [dupRunning, setDupRunning] = useState(false);
  const [dupResult, setDupResult] = useState<{
    deleted: number;
    phonesFixed: number;
  } | null>(null);

  const onDeleteDuplicates = async () => {
    setDupRunning(true);
    setDupResult(null);
    try {
      // بنلف على كل العملاء دفعة ورا دفعة — كل دفعة بتفحص جزء منهم وتحذف المكرر فيه
      // كده العملية بتغطي كل العملاء مهما كان عددهم من غير ما تعلّق
      let totalDeleted = 0;
      let totalFixed = 0;
      let skip = 0;
      for (let i = 0; i < 200; i++) {
        const result = await deleteDuplicates({ batch: 400, skip });
        totalDeleted += result.deleted;
        totalFixed += result.phonesFixed;
        setDupResult({ deleted: totalDeleted, phonesFixed: totalFixed });
        // لو خلصنا كل العملاء، نقف
        if (!result.hasMore) break;
        // بنتقدم بعدد العملاء اللي اتفحصوا فعلاً (بعد حذف المكرر منهم)
        skip += result.scanned - result.deleted;
      }
      if (totalDeleted === 0) {
        toast.success("مفيش أرقام متكررة — كل العملاء أرقامهم مختلفة");
      } else {
        toast.success(
          `تم حذف ${totalDeleted} حساب مكرر — الحساب القديم لكل رقم فضل زي ما هو`,
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setDupRunning(false);
    }
  };

  // حالة نافذة تغيير كلمة المرور
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [passwordTarget, setPasswordTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);

  const openPasswordModal = (c: any) => {
    setPasswordTarget({ id: c._id, name: c.name ?? c.email ?? "بدون اسم" });
    setNewPassword("");
    setPasswordModalOpen(true);
  };

  const onSubmitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget) return;
    if (newPassword.length < 4) {
      toast.error("كلمة المرور يجب أن تكون 4 أحرف على الأقل");
      return;
    }
    setPasswordSubmitting(true);
    try {
      await changePassword({
        userId: passwordTarget.id as any,
        newPassword,
      });
      toast.success(`تم تغيير كلمة مرور "${passwordTarget.name}" بنجاح`);
      setPasswordModalOpen(false);
      setPasswordTarget(null);
      setNewPassword("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "حدث خطأ، حاول مرة أخرى.",
      );
    } finally {
      setPasswordSubmitting(false);
    }
  };

  return (
    <section className="bg-slate-50 py-12 min-h-[60vh]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 mb-6">
          <h2 className="text-2xl font-bold text-slate-900">العملاء</h2>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-5 h-5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  resetPage();
                }}
                placeholder="ابحث بالاسم أو رقم الهاتف..."
                className="w-full pr-10 pl-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all text-sm bg-white"
              />
            </div>
            <select
              value={groupFilter}
              onChange={(e) => {
                setGroupFilter(e.target.value);
                resetPage();
              }}
              className="px-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all text-sm bg-white font-semibold text-slate-700"
            >
              <option value="الكل">كل المجموعات</option>
              <option value="واتس مصطفي">واتس مصطفي</option>
              <option value="واتس MK">واتس MK</option>
              <option value="واتس كريم">واتس كريم</option>
            </select>
            <button
              onClick={openBulk}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-blue-700 bg-blue-50 border-2 border-blue-200 hover:bg-blue-100 transition-all"
            >
              <Upload className="w-5 h-5" />
              رفع قائمة عملاء
            </button>
            <button
              onClick={() => {
                setDupResult(null);
                setDupOpen(true);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-rose-700 bg-rose-50 border-2 border-rose-200 hover:bg-rose-100 transition-all"
              title="يحذف الحساب الأجدد ويحتفظ بالقديم لكل رقم متكرر"
            >
              <Trash2 className="w-5 h-5" />
              حذف العملاء المتكررة
            </button>
            <button
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg hover:scale-105 transition-all"
            >
              <UserPlus className="w-5 h-5" />
              إضافة عميل
            </button>
          </div>
        </div>

        {customersResult === undefined && (
          <div className="space-y-4">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="animate-pulse h-20 bg-slate-200 rounded-2xl"
              />
            ))}
          </div>
        )}

        {customersResult && totalCustomers === 0 && (
          <div className="text-center py-20">
            <div className="mx-auto w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center">
              {searchQuery || groupFilter !== "الكل" ? (
                <Search className="w-8 h-8 text-slate-400" />
              ) : (
                <Users className="w-8 h-8 text-slate-400" />
              )}
            </div>
            <h3 className="mt-4 text-xl font-bold text-slate-900">
              {searchQuery || groupFilter !== "الكل"
                ? "لا توجد نتائج مطابقة"
                : "لا يوجد عملاء بعد"}
            </h3>
            <p className="mt-2 text-slate-600">
              {searchQuery || groupFilter !== "الكل"
                ? "جرّب البحث باسم آخر أو رقم هاتف مختلف."
                : "ابدأ بإضافة أول حساب عميل لك الآن."}
            </p>
          </div>
        )}

        {customersResult && customers.length > 0 && (
          <>
            {/* عرض الجدول على الشاشات الكبيرة فقط */}
            <div className="hidden lg:block rounded-2xl border border-slate-200 shadow-sm overflow-hidden bg-white">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gradient-to-b from-slate-50 to-slate-100">
                    <tr>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        العميل
                      </th>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        اسم المستخدم
                      </th>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        الهاتف
                      </th>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        المجموعة
                      </th>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        واتساب
                      </th>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        كلمة المرور
                      </th>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wide text-slate-600 text-right">
                        إجراءات
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((c) => (
                      <tr
                        key={c._id}
                        className="border-t border-slate-100 hover:bg-slate-50 transition-colors"
                      >
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold">
                              {(c.name ?? c.email ?? "؟").charAt(0)}
                            </div>
                            <span className="font-semibold text-slate-900">
                              {c.name ?? "بدون اسم"}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span dir="ltr" className="text-slate-600 font-mono text-sm">
                            {c.email ?? "—"}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span dir="ltr" className="text-slate-600">
                            {c.phone ?? "—"}
                          </span>
                          {c.phone && !isValidWaNumber(c.phone) && (
                            <div className="text-xs text-red-600 font-semibold mt-0.5">
                              رقم غير صحيح
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <select
                            value={normalizeGroup(c.dataGroup)}
                            onChange={(e) => onChangeGroup(c._id, e.target.value)}
                            className={`px-3 py-1.5 rounded-lg border-2 text-sm font-semibold outline-none transition-all ${
                              c.dataGroup
                                ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                                : "border-slate-200 bg-white text-slate-500"
                            }`}
                          >
                            <option value="بدون مجموعة">بدون مجموعة</option>
                            {groupOptions.map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-6 py-4">
                          {c.phone ? (
                            <a
                              href={waSendLink(
                                waNumber(c.phone),
                                buildWelcomeText(
                                  welcomeSettings?.message ??
                                    DEFAULT_WELCOME_MESSAGE,
                                  c.name ?? c.email ?? "عميل",
                                  c.email ?? "",
                                  "123123",
                                  welcomeSettings?.videoUrl ?? "",
                                ),
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => {
                                markSent({
                                  customerId: c._id,
                                  customerName: c.name ?? c.email ?? "عميل",
                                  customerPhone: c.phone!,
                                }).catch(() => {});
                              }}
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-yellow-500 text-amber-950 hover:from-amber-500 hover:to-yellow-600 shadow-md shadow-amber-500/30 hover:scale-105 transition-all text-sm font-bold"
                              title="إرسال رسالة الترحيب عبر واتساب"
                            >
                              <WhatsAppIcon className="w-4 h-4" />
                              واتساب
                            </a>
                          ) : (
                            <span className="text-slate-400 text-sm">—</span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <button
                            onClick={() => openPasswordModal(c)}
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 transition-colors text-sm font-semibold"
                            title="تغيير كلمة المرور"
                          >
                            <KeyRound className="w-4 h-4" />
                            تغيير
                          </button>
                        </td>
                        <td className="px-6 py-4">
                          <button
                            onClick={() =>
                              onDeleteCustomer(c._id, c.name ?? c.email ?? "بدون اسم")
                            }
                            className="p-2 rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors"
                            title="حذف العميل"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* عرض البطاقات على الموبايل والتابلت */}
            <div className="lg:hidden grid grid-cols-1 sm:grid-cols-2 gap-4">
              {customers.map((c) => (
                <div
                  key={c._id}
                  className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 space-y-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-lg shrink-0">
                      {(c.name ?? c.email ?? "؟").charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">
                        {c.name ?? "بدون اسم"}
                      </div>
                      <div dir="ltr" className="text-xs text-slate-500 font-mono truncate">
                        {c.email ?? "—"}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">الهاتف</span>
                      <span dir="ltr" className="font-semibold text-slate-800">
                        {c.phone ?? "—"}
                      </span>
                      {c.phone && !isValidWaNumber(c.phone) && (
                        <span className="text-xs text-red-600 font-semibold">
                          رقم غير صحيح
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">المجموعة</span>
                      <select
                        value={normalizeGroup(c.dataGroup)}
                        onChange={(e) => onChangeGroup(c._id, e.target.value)}
                        className={`px-3 py-1.5 rounded-lg border-2 text-sm font-semibold outline-none transition-all ${
                          c.dataGroup
                            ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                            : "border-slate-200 bg-white text-slate-500"
                        }`}
                      >
                        <option value="بدون مجموعة">بدون مجموعة</option>
                        {groupOptions.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    {c.phone ? (
                      <a
                        href={waSendLink(
                          waNumber(c.phone),
                          buildWelcomeText(
                            welcomeSettings?.message ??
                              DEFAULT_WELCOME_MESSAGE,
                            c.name ?? c.email ?? "عميل",
                            c.email ?? "",
                            "123123",
                            welcomeSettings?.videoUrl ?? "",
                          ),
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          markSent({
                            customerId: c._id,
                            customerName: c.name ?? c.email ?? "عميل",
                            customerPhone: c.phone!,
                          }).catch(() => {});
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-gradient-to-r from-amber-400 to-yellow-500 text-amber-950 hover:from-amber-500 hover:to-yellow-600 shadow-md shadow-amber-500/30 transition-all text-sm font-bold"
                        title="إرسال رسالة الترحيب عبر واتساب"
                      >
                        <WhatsAppIcon className="w-4 h-4" />
                        واتساب
                      </a>
                    ) : (
                      <span className="flex-1 text-center text-slate-400 text-sm py-2">
                        لا يوجد رقم
                      </span>
                    )}
                    <button
                      onClick={() => openPasswordModal(c)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 transition-colors text-sm font-semibold"
                      title="تغيير كلمة المرور"
                    >
                      <KeyRound className="w-4 h-4" />
                      تغيير
                    </button>
                    <button
                      onClick={() =>
                        onDeleteCustomer(c._id, c.name ?? c.email ?? "بدون اسم")
                      }
                      className="p-2 rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors"
                      title="حذف العميل"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* أزرار التنقل بين الصفحات */}
            {(totalPages > 1 || hasMore) && (
              <div className="mt-6 flex items-center justify-center gap-2 flex-wrap">
                <button
                  onClick={() => setPage(0)}
                  disabled={page === 0}
                  className="px-3 py-2 rounded-lg font-semibold text-sm bg-white border-2 border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  title="أول صفحة"
                >
                  الأولى
                </button>
                <button
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-lg font-semibold text-sm bg-white border-2 border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronDown className="w-4 h-4 rotate-90" />
                  السابق
                </button>

                <span className="px-4 py-2 text-sm font-semibold text-slate-600 bg-slate-100 rounded-lg">
                  صفحة {page + 1} من {totalPages}
                </span>

                <button
                  onClick={() => setPage((p) => p + 1)}
                  disabled={!hasMore && page >= totalPages - 1}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-lg font-semibold text-sm bg-white border-2 border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  التالي
                  <ChevronDown className="w-4 h-4 -rotate-90" />
                </button>
                <button
                  onClick={() => setPage(Math.max(0, totalPages - 1))}
                  disabled={!hasMore && page >= totalPages - 1}
                  className="px-3 py-2 rounded-lg font-semibold text-sm bg-white border-2 border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  title="آخر صفحة"
                >
                  الأخيرة
                </button>
              </div>
            )}

            {/* عداد العملاء */}
            <div className="mt-4 text-center text-sm text-slate-500">
              عرض {customers.length} عميل — صفحة {page + 1}
              {totalCustomers > 0 && (
                <>
                  {" "}
                  من إجمالي{" "}
                  <span className="font-bold text-slate-800">
                    {totalCustomers.toLocaleString("ar-EG")}
                  </span>{" "}
                  عميل
                </>
              )}
            </div>
          </>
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
                إضافة حساب عميل جديد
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
                  اسم العميل
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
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
                    value={form.email}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        email: e.target.value.toLowerCase(),
                      })
                    }
                    className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    placeholder="إنجليزي صغير فقط — مثال: ahmed"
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
                    className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    placeholder="كلمة المرور"
                    dir="ltr"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  رقم الهاتف (اختياري)
                </label>
                <div className="flex gap-2">
                  <select
                    value={form.countryCode}
                    onChange={(e) =>
                      setForm({ ...form, countryCode: e.target.value })
                    }
                    className="px-3 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all bg-white text-slate-700 font-semibold"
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
                    onChange={(e) =>
                      setForm({ ...form, phone: e.target.value })
                    }
                    className="flex-1 px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    placeholder="1XX XXX XXXX"
                    dir="ltr"
                  />
                </div>
              </div>

              {/* اختيار الداتا (المجموعة) اللي العميل هيتسجل تحتها */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  تبع أنهي داتا؟
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {DATA_GROUPS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setForm({ ...form, dataGroup: g })}
                      className={`px-3 py-3 rounded-lg font-semibold text-sm transition-all ${
                        form.dataGroup === g
                          ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-lg shadow-indigo-600/30"
                          : "bg-white text-slate-700 border-2 border-slate-200 hover:border-indigo-300"
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  العميل هيظهر في تبويب "تم إرسال الترحيب" تحت الداتا دي، وتقدر
                  تنقله لأي داتا تانية في أي وقت من الجدول.
                </p>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-600/30 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? "جارٍ الإنشاء..." : "إنشاء حساب العميل"}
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

      {/* نافذة تغيير كلمة مرور العميل */}
      {passwordModalOpen && passwordTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setPasswordModalOpen(false)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative z-10 w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-xl font-bold text-slate-900">
                تغيير كلمة المرور
              </h2>
              <button
                onClick={() => setPasswordModalOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={onSubmitPassword} className="p-6 space-y-5">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                <div className="text-sm text-slate-500">العميل</div>
                <div className="font-bold text-slate-900 mt-1">
                  {passwordTarget.name}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  كلمة المرور الجديدة
                </label>
                <input
                  type="text"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                  placeholder="كلمة المرور الجديدة"
                  dir="ltr"
                />
                <p className="mt-1 text-xs text-slate-500">
                  4 أحرف على الأقل
                </p>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={passwordSubmitting}
                  className="flex-1 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-600/30 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {passwordSubmitting ? "جارٍ الحفظ..." : "حفظ كلمة المرور"}
                </button>
                <button
                  type="button"
                  onClick={() => setPasswordModalOpen(false)}
                  className="px-6 py-3 rounded-xl font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* نافذة حذف العملاء المتكررة */}
      {dupOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => !dupRunning && setDupOpen(false)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative z-10 w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-xl font-bold text-slate-900">
                حذف العملاء المتكررة
              </h2>
              <button
                onClick={() => !dupRunning && setDupOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800">
                <p className="font-semibold mb-1">إيه اللي هيحصل؟</p>
                <p>
                  النظام هيلف على كل العملاء ويشوف كل رقم موبايل متسجل أكتر من
                  مرة. هيحتفظ بـ
                  <span className="font-bold"> أقدم حساب </span>
                  لكل رقم، ويحذف الحسابات الأجدد المكررة.
                </p>
                <p className="mt-2">
                  طلبات الحسابات المحذوفة هتتنقل للحساب القديم — مش هتضيع.
                </p>
              </div>

              {dupResult && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 space-y-1">
                  <p className="font-bold">
                    {dupResult.deleted === 0
                      ? "مفيش أرقام متكررة — كل العملاء أرقامهم مختلفة"
                      : `تم حذف ${dupResult.deleted} حساب مكرر`}
                  </p>
                  {dupResult.phonesFixed > 0 && (
                    <p className="text-emerald-700">
                      وتم تصحيح صيغة {dupResult.phonesFixed} رقم للصيغة الدولية
                    </p>
                  )}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  onClick={onDeleteDuplicates}
                  disabled={dupRunning}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-rose-500 to-red-600 shadow-lg shadow-rose-600/30 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {dupRunning ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Trash2 className="w-5 h-5" />
                  )}
                  {dupRunning ? "جارٍ الفحص والحذف..." : "ابدأ الحذف"}
                </button>
                <button
                  onClick={() => setDupOpen(false)}
                  disabled={dupRunning}
                  className="px-6 py-3 rounded-xl font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors disabled:opacity-50"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* نافذة رفع قائمة العملاء */}
      {bulkOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setBulkOpen(false)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative z-10 w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-xl font-bold text-slate-900">
                رفع قائمة عملاء
              </h2>
              <button
                onClick={() => setBulkOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="rounded-xl bg-blue-50 border border-blue-100 p-4 text-sm text-blue-800">
                <p className="font-semibold mb-1">طريقة الإدخال:</p>
                <p>
                  ارفع ملف إكسيل فيه عمود <span className="font-bold">الاسم</span> وعمود <span className="font-bold">الرقم</span> — النظام ياخدهم تلقائياً ويتجاهل أي أعمدة تانية.
                </p>
                <p className="mt-1">
                  أو اكتب كل عميل في سطر منفصل: <span className="font-bold">الاسم ثم الرقم</span> مفصولين بفاصلة أو مسافة.
                </p>
                <p className="mt-1 text-blue-600" dir="ltr">
                  مثال: أحمد محمد, 01012345678
                </p>
              </div>

              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800">
                <p className="font-semibold mb-1">معلومات مهمة:</p>
                <ul className="list-disc list-inside space-y-1">
                  <li>كل عميل جديد يحصل على حساب دخول تلقائياً.</li>
                  <li>
                    اسم المستخدم: <span className="font-bold" dir="ltr">برجو + 6 أرقام</span> (مختلف لكل عميل).
                  </li>
                  <li>
                    كلمة المرور للجميع: <span className="font-bold" dir="ltr">123123</span>
                  </li>
                  <li>
                    لو رقم العميل موجود بالفعل، <span className="font-bold">هيُنقل للمجموعة المختارة فقط</span> من غير ما يتغير اليوزر أو الباسورد بتاعه.
                  </li>
                </ul>
              </div>

              {/* اختيار المجموعة */}
              <div className="rounded-xl bg-indigo-50 border border-indigo-100 p-4">
                <label className="block text-sm font-semibold text-indigo-900 mb-2">
                  اختر مجموعة البيانات (داتا)
                </label>
                <p className="text-xs text-indigo-700 mb-3">
                  كل ملف ترفعه هيتسجل تحت المجموعة اللي تختارها هنا — عشان تقدر تفصل عملاء كل ملف لوحدهم.
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {["واتس مصطفي", "واتس MK", "واتس كريم"].map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setBulkGroup(g)}
                      className={`px-4 py-3 rounded-lg font-semibold text-sm transition-all ${
                        bulkGroup === g
                          ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-lg shadow-indigo-600/30"
                          : "bg-white text-slate-700 border-2 border-slate-200 hover:border-indigo-300"
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              {/* استيراد من جوجل درايف */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                <div className="flex items-center gap-2 mb-3">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                  <span className="font-semibold text-slate-800">
                    استيراد من جوجل درايف
                  </span>
                </div>
                <p className="text-xs text-slate-500 mb-3">
                  الصق رابط مشاركة الملف (يجب أن يكون متاحاً لأي شخص لديه الرابط)
                </p>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={driveUrl}
                    onChange={(e) => setDriveUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/..."
                    className="flex-1 px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none transition-all text-sm"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={onSubmitDrive}
                    disabled={driveSubmitting || !driveUrl.trim()}
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-lg font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 shadow-lg hover:scale-105 transition-all disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {driveSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    {driveSubmitting ? "جارٍ الاستيراد..." : "استيراد"}
                  </button>
                </div>
              </div>

              {/* رفع ملف */}
              <label className="flex flex-col items-center justify-center gap-2 w-full py-8 rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-400 hover:bg-blue-50/50 transition-colors cursor-pointer">
                <FileSpreadsheet className="w-8 h-8 text-slate-400" />
                <span className="text-sm font-semibold text-slate-700">
                  اضغط لرفع ملف إكسيل (xlsx) أو CSV
                </span>
                <span className="text-xs text-slate-500">
                  النظام ياخد عمود الاسم وعمود الرقم تلقائياً ويتجاهل باقي الأعمدة
                </span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                  onChange={onFileUpload}
                  className="hidden"
                />
              </label>

              {/* خانة اللصق */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  أو الصق القائمة هنا
                </label>
                <textarea
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  rows={8}
                  placeholder={"أحمد محمد, 01012345678\nسارة علي, 01198765432\nمحمود حسن, 01234567890"}
                  className="w-full px-4 py-3 rounded-lg border-2 border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all font-mono text-sm"
                  dir="ltr"
                />
              </div>

              {bulkResult && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-4 text-sm space-y-1">
                  {bulkResult.grouped > 0 && (
                    <p className="font-semibold text-indigo-700">
                      تم نقل {bulkResult.grouped} عميل إلى {bulkGroup} بنفس
                      حساباتهم القديمة (اليوزر والباسورد كما هما)
                    </p>
                  )}
                  {bulkResult.added > 0 && (
                    <p className="font-semibold text-emerald-800">
                      تمت إضافة {bulkResult.added} عميل جديد
                    </p>
                  )}
                  {bulkResult.skipped > 0 && (
                    <p className="text-amber-700">
                      تم تخطي {bulkResult.skipped} عميل (رقم مكرر أو اسم فارغ)
                    </p>
                  )}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  onClick={onSubmitBulk}
                  disabled={bulkSubmitting}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-600/30 hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {bulkSubmitting ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Upload className="w-5 h-5" />
                  )}
                  {bulkSubmitting ? "جارٍ الإضافة..." : "إضافة العملاء"}
                </button>
                <button
                  onClick={() => setBulkOpen(false)}
                  className="px-6 py-3 rounded-xl font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </section>
  );
}
