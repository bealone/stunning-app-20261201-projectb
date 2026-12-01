import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { Menu, X, Ship, Phone, User, LogOut, Headphones } from "lucide-react";
import { useConvexAuth } from "convex/react";
import { useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { api } from "../../convex/_generated/api";
import { SignOutButton } from "../SignOutButton";
import { supportWaLink } from "../lib/whatsapp";

const publicLinks = [
  { to: "/", label: "الرئيسية" },
  { to: "/services", label: "خدماتنا" },
  { to: "/track", label: "تتبع الشحنة" },
  { to: "/about", label: "من نحن" },
  { to: "/contact", label: "تواصل معنا" },
];

const customerLinks = [
  { to: "/", label: "الرئيسية" },
  { to: "/services", label: "خدماتنا" },
  { to: "/products", label: "منتجاتنا" },
  { to: "/track", label: "تتبع الشحنة" },
  { to: "/about", label: "من نحن" },
  { to: "/contact", label: "تواصل معنا" },
];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const { isAuthenticated } = useConvexAuth();
  const { signOut } = useAuthActions();
  const user = useQuery(api.auth.loggedInUser);
  const isSupport = useQuery(api.support.isSupport);

  const links = isAuthenticated ? customerLinks : publicLinks;

  const handleSignOut = () => {
    void signOut();
  };

  return (
    <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-slate-200 shadow-sm">
      <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link to="/" className="flex items-center gap-2 group">
            <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-lg shadow-blue-600/30 group-hover:scale-105 transition-transform">
              <Ship className="w-5 h-5" />
            </span>
            <span className="text-2xl font-extrabold bg-gradient-to-l from-blue-700 to-indigo-600 bg-clip-text text-transparent">
              بيرجو
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-1">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.to === "/"}
                className={({ isActive }) =>
                  `px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? "text-blue-700 bg-blue-50"
                      : "text-slate-600 hover:text-blue-700 hover:bg-slate-50"
                  }`
                }
              >
                {l.label}
              </NavLink>
            ))}
          </div>

          <div className="hidden md:flex items-center gap-3">
            {isAuthenticated ? (
              <>
                {user?.isAdmin ? (
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors"
                  >
                    <User className="w-4 h-4" />
                    لوحة التحكم
                  </Link>
                ) : isSupport ? (
                  <Link
                    to="/support"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors"
                  >
                    <Headphones className="w-4 h-4" />
                    الدعم
                  </Link>
                ) : user?.role === "courier" ? (
                  <Link
                    to="/courier"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors"
                  >
                    <User className="w-4 h-4" />
                    طلباتي
                  </Link>
                ) : (
                  <Link
                    to="/portal"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors"
                  >
                    <User className="w-4 h-4" />
                    طلباتي
                  </Link>
                )}
                <SignOutButton />
                <button
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  تسجيل الخروج
                </button>
              </>
            ) : (
              <>
                <a
                  href={supportWaLink("مرحباً، محتاج مساعدة من دعم بيرجو")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-green-700 transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  <span dir="ltr">+33 7 72 15 48 54</span>
                </a>
                <Link
                  to="/portal"
                  className="px-5 py-2.5 rounded-lg font-bold text-amber-950 bg-gradient-to-r from-amber-400 to-yellow-500 shadow-lg shadow-amber-500/30 hover:from-amber-500 hover:to-yellow-600 hover:scale-105 transition-all"
                >
                  تسجيل الدخول
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="md:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100"
            aria-label="القائمة"
          >
            {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </nav>

      {open && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3">
          <div className="flex flex-col gap-1">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.to === "/"}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? "text-blue-700 bg-blue-50"
                      : "text-slate-600 hover:bg-slate-50"
                  }`
                }
              >
                {l.label}
              </NavLink>
            ))}
            {isAuthenticated ? (
              <>
                {user?.isAdmin ? (
                  <Link
                    to="/admin"
                    onClick={() => setOpen(false)}
                    className="mt-2 px-5 py-3 rounded-lg font-semibold text-center text-blue-700 bg-blue-50"
                  >
                    لوحة التحكم
                  </Link>
                ) : isSupport ? (
                  <Link
                    to="/support"
                    onClick={() => setOpen(false)}
                    className="mt-2 px-5 py-3 rounded-lg font-semibold text-center text-blue-700 bg-blue-50"
                  >
                    الدعم
                  </Link>
                ) : user?.role === "courier" ? (
                  <Link
                    to="/courier"
                    onClick={() => setOpen(false)}
                    className="mt-2 px-5 py-3 rounded-lg font-semibold text-center text-blue-700 bg-blue-50"
                  >
                    طلباتي
                  </Link>
                ) : (
                  <Link
                    to="/portal"
                    onClick={() => setOpen(false)}
                    className="mt-2 px-5 py-3 rounded-lg font-semibold text-center text-blue-700 bg-blue-50"
                  >
                    طلباتي
                  </Link>
                )}
                <button
                  onClick={() => {
                    setOpen(false);
                    handleSignOut();
                  }}
                  className="mt-2 px-5 py-3 rounded-lg font-semibold text-center text-red-600 bg-red-50 hover:bg-red-100 transition-colors"
                >
                  تسجيل الخروج
                </button>
              </>
            ) : (
              <Link
                to="/portal"
                onClick={() => setOpen(false)}
                className="mt-2 px-5 py-3 rounded-lg font-bold text-center text-amber-950 bg-gradient-to-r from-amber-400 to-yellow-500 shadow-lg"
              >
                تسجيل الدخول
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
