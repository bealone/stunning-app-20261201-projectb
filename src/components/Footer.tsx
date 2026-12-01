import { Link } from "react-router-dom";
import { Ship, Phone, Mail, MapPin, Clock } from "lucide-react";
import { supportWaLink } from "../lib/whatsapp";

export function Footer() {
  return (
    <footer className="bg-slate-900 text-slate-300 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white">
                <Ship className="w-5 h-5" />
              </span>
              <span className="text-2xl font-extrabold text-white">بيرجو</span>
            </div>
            <p className="text-sm leading-relaxed text-slate-400">
              شركة شحن رائدة تقدم حلولاً متكاملة للنقل البري والبحري والجوي
              بموثوقية وسرعة، لنوصل بضائعكم إلى أي مكان في العالم.
            </p>
          </div>

          <div>
            <h3 className="text-white font-semibold mb-4">روابط سريعة</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/services" className="hover:text-white transition-colors">
                  خدماتنا
                </Link>
              </li>
              <li>
                <Link to="/track" className="hover:text-white transition-colors">
                  تتبع الشحنة
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-white transition-colors">
                  من نحن
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-white transition-colors">
                  تواصل معنا
                </Link>
              </li>
              <li>
                <Link to="/admin" className="hover:text-white transition-colors">
                  لوحة التحكم
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-white font-semibold mb-4">خدماتنا</h3>
            <ul className="space-y-2 text-sm">
              <li>الشحن البحري</li>
              <li>الشحن الجوي</li>
              <li>الشحن البري</li>
              <li>التخليص الجمركي</li>
            </ul>
          </div>

          <div>
            <h3 className="text-white font-semibold mb-4">تواصل معنا</h3>
            <ul className="space-y-3 text-sm">
              <li className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-blue-400" />
                <a
                  href={supportWaLink("مرحباً، محتاج مساعدة من دعم بيرجو")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                  dir="ltr"
                >
                  +33 7 72 15 48 54
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-blue-400" />
                info@berjou.com
              </li>
              <li className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-blue-400" />
                23B street 4th Floor Dubai
              </li>
              <li className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-400" />
                الأحد - الخميس: 9 صباحاً - 6 مساءً
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-slate-800 text-center text-sm text-slate-500">
          © {new Date().getFullYear()} بيرجو لخدمات الشحن. جميع الحقوق محفوظة.
        </div>
      </div>
    </footer>
  );
}
