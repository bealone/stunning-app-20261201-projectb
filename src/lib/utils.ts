import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// تحويل الساعة من صيغة 24 إلى صيغة 12 بالعربية
// 22 → "10 مساءً"، 12 → "12 ظهراً"، 9 → "9 صباحاً"
export function formatHour12(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return "12 منتصف الليل";
  if (h === 12) return "12 ظهراً";
  if (h < 12) return `${h} صباحاً`;
  return `${h - 12} مساءً`;
}

// تنسيق التاريخ والوقت بالعربية
export function formatDateTime(ts?: number): string {
  if (!ts) return "";
  const d = new Date(ts);
  return d.toLocaleString("ar-EG", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
