import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// إعادة عدّ العملاء مرة يومياً (الساعة 3 الفجر بتوقيت مصر تقريباً)
// للتأكد إن العدّاد المحفوظ مطابق للعدد الحقيقي
crons.daily(
  "recount customers",
  { hourUTC: 0, minuteUTC: 30 },
  internal.customerCounts.recount,
);

// مسح نهائي لسجل مكالمات أي يوم عمل قديم — كل ساعة
// (يوم العمل بيبدأ 12 الضهر وينتهي 5 الصبح تاني يوم)
crons.hourly(
  "cleanup call stats",
  { minuteUTC: 10 },
  internal.callStats.cleanupOld,
);

// مسح نهائي لكل سجل المكالمات الساعة 5 الصبح بتوقيت مصر (3 فجراً UTC)
// عشان ميفضلش أي بيانات مكالمات محفوظة بعد نهاية يوم العمل
crons.daily(
  "wipe call stats at 5am",
  { hourUTC: 3, minuteUTC: 0 },
  internal.callStats.wipeAllInternal,
);

// مسح سجل حماية المكالمات الأقدم من يوم — كل ساعة
crons.hourly(
  "cleanup call guard log",
  { minuteUTC: 20 },
  internal.callGuard.cleanupLog,
);

// مسح نهائي لسجل حماية المكالمات الساعة 5 الصبح بتوقيت مصر (3 فجراً UTC)
// عشان ميفضلش أي أثر للمكالمات في قاعدة البيانات بعد نهاية يوم العمل
crons.daily(
  "wipe call guard log at 5am",
  { hourUTC: 3, minuteUTC: 5 },
  internal.callGuard.wipeLogInternal,
);

// تنظيف طلبات المناديب الساعة 2 صباحاً بتوقيت مصر (12 منتصف الليل UTC)
// أي طلب من يوم شغل سابق بيتمسح من شاشة المندوب — ويوم الشغل بيبدأ 2 صباحاً،
// فالطلب بيفضل ظاهر لحد 2 صباحاً اليوم اللي بعده
crons.daily(
  "hide old courier orders at 2am",
  { hourUTC: 0, minuteUTC: 0 },
  internal.dailyCleanup.hideFinishedOrdersForCouriers,
);

// نفس التنظيف كل ساعة كمان — عشان لو الطلب اتأخر أو التنظيف اليومي فاته،
// الطلبات القديمة متفضلش ظاهرة عند المندوب بعد 2 صباحاً
crons.hourly(
  "hide old courier orders hourly",
  { minuteUTC: 5 },
  internal.dailyCleanup.hideFinishedOrdersForCouriers,
);

// تنظيف سجلات المكالمات الجارية الأقدم من ساعة — كل ساعة
crons.hourly(
  "cleanup active calls",
  { minuteUTC: 25 },
  internal.callDuration.cleanup,
);

// مسح نهائي للطلبات الأقدم من أمس — كل 10 دقايق
// (مروان عايز النهاردة وأمس بس، وأي حاجة أقدم تتمسح فوراً عشان استهلاك البيانات)
crons.interval(
  "purge old orders",
  { minutes: 10 },
  internal.dailyCleanup.purgeAllOldOrders,
);

export default crons;
