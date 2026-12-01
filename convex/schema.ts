import { defineSchema, defineTable } from "convex/server";
import { authTables } from "@convex-dev/auth/server";
import { v } from "convex/values";

const applicationTables = {
  shipments: defineTable({
    trackingNumber: v.string(),
    senderName: v.string(),
    senderPhone: v.string(),
    receiverName: v.string(),
    receiverPhone: v.string(),
    origin: v.string(),
    destination: v.string(),
    weight: v.string(),
    status: v.string(),
    createdAt: v.number(),
  }).index("by_tracking", ["trackingNumber"]),
  contactMessages: defineTable({
    name: v.string(),
    email: v.string(),
    phone: v.string(),
    subject: v.string(),
    message: v.string(),
    createdAt: v.number(),
  }),
  products: defineTable({
    name: v.string(),
    description: v.string(),
    price: v.number(),
    category: v.string(),
    image: v.optional(v.string()),
    unavailable: v.optional(v.boolean()),
    createdAt: v.number(),
  }),
  areas: defineTable({
    name: v.string(),
    centerLat: v.optional(v.number()),
    centerLng: v.optional(v.number()),
    radiusKm: v.optional(v.number()),
    // إغلاق مؤقت للمنطقة — العميل ميقدرش يطلب فيها لحد ما الإدارة تفتحها تاني
    closed: v.optional(v.boolean()),
    closedAt: v.optional(v.number()),
    createdAt: v.number(),
  }).index("by_name", ["name"]),
  couriers: defineTable({
    name: v.string(),
    phone: v.string(),
    vehicle: v.optional(v.string()),
    plateNumber: v.optional(v.string()),
    area: v.optional(v.string()),
    areaId: v.optional(v.id("areas")),
    areas: v.optional(v.array(v.string())),
    areaIds: v.optional(v.array(v.id("areas"))),
    userId: v.optional(v.id("users")),
    status: v.string(),
    // حماية رصيد المكالمات: إيقاف مكالمات المندوب + حده اليومي الخاص
    callsBlocked: v.optional(v.boolean()),
    dailyCallLimit: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_area", ["area"])
    .index("by_user", ["userId"]),
  orders: defineTable({
    customerId: v.id("users"),
    customerName: v.string(),
    customerPhone: v.string(),
    area: v.string(),
    areaId: v.optional(v.id("areas")),
    courierId: v.optional(v.id("users")),
    courierName: v.optional(v.string()),
    courierPhone: v.optional(v.string()),
    items: v.string(),
    total: v.number(),
    location: v.optional(v.string()),
    locationLat: v.optional(v.number()),
    locationLng: v.optional(v.number()),
    status: v.string(),
    confirmedAt: v.optional(v.number()),
    customerRespondedAt: v.optional(v.number()),
    cancelReason: v.optional(v.string()),
    cancelledAt: v.optional(v.number()),
    // طلب إلغاء من العميل بانتظار موافقة الإدارة
    cancelRequested: v.optional(v.boolean()),
    cancelRequestedAt: v.optional(v.number()),
    cancelRejectedAt: v.optional(v.number()),
    cancelRejectReason: v.optional(v.string()),
    // الطلب محوّل/مُسند لمندوب محدد وينتظر قبوله (مش "بانتظار مندوب" عام)
    pendingAcceptance: v.optional(v.boolean()),
    // وقت قبول المندوب للطلب المحوّل (لتتبع إشعار الأدمن)
    acceptedAt: v.optional(v.number()),
    // وقت آخر إعادة إرسال للطلب لنفس المندوب (لو لسه مقبلوش)
    resentAt: v.optional(v.number()),
    // وقت التسليم الفعلي — يُسجَّل لحظة تحويل الطلب إلى "تم التسليم"
    // (مصدر الحقيقة الوحيد لحساب الفلوس، وبيتصفّر عند تحويل الطلب لمندوب جديد)
    deliveredAt: v.optional(v.number()),
    // طريقة دفع العميل عند التسليم: "كاش" أو "تحويل"
    paymentMethod: v.optional(v.string()),
    // المبلغ المدفوع تحويل (لو الطريقة تحويل) — والباقي كاش
    transferAmount: v.optional(v.number()),
    // المبلغ المدفوع كاش (لو الطريقة كاش) — والباقي تحويل
    cashAmount: v.optional(v.number()),
    // موافقة العميل على الدفع كاش فقط قبل إرسال الطلب (إجراء أمني)
    cashOnlyAccepted: v.optional(v.boolean()),
    // وقت إخفاء الطلب من شاشة المندوب (بعد 2 صباحاً — نهاية يوم شغل المندوب)
    // بنسجّله بدل الحذف عشان تقارير الإدارة تفضل سليمة
    hiddenForCourierAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_customer", ["customerId"])
    .index("by_courier", ["courierId"])
    .index("by_area", ["area"])
    .index("by_createdAt", ["createdAt"])
    .index("by_status", ["status"])
    // فهارس مركّبة للتقارير — بتخلي التقرير يقرأ الطلبات المسلّمة بس
    // بدل ما يقرأ كل الطلبات ويصفّيها في الذاكرة (توفير ضخم في البيانات)
    .index("by_status_and_deliveredAt", ["status", "deliveredAt"])
    .index("by_courier_and_status", ["courierId", "status"])
    // ملخص المندوب اليومي: بيقرأ طلبات النهاردة بس بدل كل طلباته المسلّمة
    .index("by_courier_status_deliveredAt", ["courierId", "status", "deliveredAt"]),
  messages: defineTable({
    orderId: v.id("orders"),
    senderId: v.id("users"),
    senderName: v.string(),
    senderRole: v.string(),
    text: v.string(),
    createdAt: v.number(),
  }).index("by_order", ["orderId"]),
  pushSubscriptions: defineTable({
    userId: v.id("users"),
    endpoint: v.string(),
    keys: v.object({
      p256dh: v.string(),
      auth: v.string(),
    }),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_endpoint", ["endpoint"]),
  supportAgents: defineTable({
    userId: v.id("users"),
    name: v.string(),
    phone: v.string(),
    createdAt: v.number(),
  }).index("by_user", ["userId"]),
  promotions: defineTable({
    enabled: v.boolean(),
    threshold: v.number(),
    discountAmount: v.number(),
    updatedAt: v.number(),
  }),
  welcomeSettings: defineTable({
    message: v.string(),
    videoUrl: v.string(),
    voiceUrl: v.optional(v.string()),
    senderPhone: v.optional(v.string()),
    updatedAt: v.number(),
  }),
  welcomeSent: defineTable({
    customerId: v.id("users"),
    customerName: v.string(),
    customerPhone: v.string(),
    sentAt: v.number(),
  })
    .index("by_customer", ["customerId"])
    .index("by_sentAt", ["sentAt"]),
  groupWhatsapp: defineTable({
    groupName: v.string(),
    phone: v.string(),
    updatedAt: v.number(),
  }).index("by_group", ["groupName"]),
  incomingRequests: defineTable({
    customerId: v.id("users"),
    customerName: v.string(),
    customerPhone: v.string(),
    dataGroup: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_customer", ["customerId"])
    .index("by_createdAt", ["createdAt"]),
  // التنبيهات اللي المستخدم شافها خلاص — عشان ميتكررش لنفس الحدث
  // (بنحفظ مفتاح التنبيه لكل مستخدم، فلو قفل الصفحة ورجع مش بيرن تاني)
  seenAlerts: defineTable({
    userId: v.id("users"),
    alertKey: v.string(),
    seenAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_user_and_key", ["userId", "alertKey"]),
  // بصمة آخر تنبيه ظهر لكل مستخدم — بنخزّن مفاتيح التنبيهات اللي ظهرت
  // في سجل واحد صغير لكل مستخدم، فمفيش أي تنبيه بيرجع تاني بعد القفل
  alertState: defineTable({
    userId: v.id("users"),
    keys: v.array(v.string()),
    updatedAt: v.number(),
  }).index("by_user", ["userId"]),
  // عدّاد العملاء المحفوظ (الإجمالي + لكل مجموعة) — بدل عدّ كل العملاء مع كل فتح للصفحة
  customerCounts: defineTable({
    key: v.string(),
    total: v.number(),
    groups: v.array(v.object({ group: v.string(), count: v.number() })),
    version: v.number(),
    ready: v.boolean(),
    updatedAt: v.number(),
    recountedAt: v.optional(v.number()),
  }).index("by_key", ["key"]),
  // سجل المكالمات اليومي — سجل واحد لكل (مندوب + يوم)
  // بيتصفّر تلقائياً كل يوم (المفتاح فيه التاريخ، فبيبدأ من صفر لوحده)
  // مفيش أي مدة أو رصيد هنا — عدد المكالمات بس وعدد المرات لكل عميل
  callDaily: defineTable({
    day: v.string(), // YYYY-MM-DD بتوقيت مصر
    courierId: v.id("users"),
    courierName: v.string(),
    courierPhone: v.string(),
    total: v.number(),
    // عدد المكالمات لكل عميل — { phone, name, count, times }
    customers: v.array(
      v.object({
        phone: v.string(),
        name: v.string(),
        count: v.number(),
        // أوقات المكالمات (توقيت الجهاز) — عشان يبان كل مكالمة الساعة كام
        times: v.optional(v.array(v.number())),
      }),
    ),
    lastAt: v.number(),
  })
    .index("by_day", ["day"])
    .index("by_day_and_courier", ["day", "courierId"]),
  // إعدادات حماية رصيد المكالمات — سجل واحد بس
  // maxPerCustomerPerDay: أقصى عدد مكالمات لنفس العميل في اليوم (افتراضي 2)
  callGuardSettings: defineTable({
    maxPerCustomerPerDay: v.optional(v.number()),
    enabled: v.boolean(),
    // أقصى مدة للمكالمة بالدقايق — بعدها Twilio بيقطع المكالمة تلقائياً
    // (حماية رصيد Twilio). افتراضي 3 دقايق.
    maxCallMinutes: v.optional(v.number()),
    updatedAt: v.number(),
    // حقول قديمة — مسيبة عشان السجلات الموجودة متكسرش
    cooldownMin: v.optional(v.number()),
    dailyLimit: v.optional(v.number()),
  }),
  // سجل كل مكالمة اتبدأت — عشان نمنع التكرار على نفس العميل
  // (بيتمسح تلقائياً بعد 24 ساعة)
  callLog: defineTable({
    orderId: v.id("orders"),
    courierId: v.id("users"),
    customerPhone: v.string(),
    at: v.number(),
  })
    .index("by_order_and_courier", ["orderId", "courierId"])
    .index("by_courier", ["courierId"]),
  orderSettings: defineTable({
    openHour: v.number(),
    closeHour: v.number(),
    ordersPaused: v.optional(v.boolean()),
    deliveryFee: v.optional(v.number()),
    updatedAt: v.number(),
  }),
  // مفتاح إيقاف/تشغيل المكالمات داخل الموقع — لحساب واحد بس (vsrohost)
  // وقت الإيقاف: مفيش أي مكالمة من المندوب أو العميل، وبتظهرلهم الرسالة المكتوبة
  callSwitch: defineTable({
    closed: v.boolean(),
    message: v.optional(v.string()),
    closedAt: v.optional(v.number()),
    updatedAt: v.number(),
  }),
  // إعدادات إشعارات الموقع — سجل واحد بس
  // كل دور له مفتاح: لو مقفول مفيش أي إشعار بيتبعت لأصحاب الدور ده
  notifySettings: defineTable({
    adminEnabled: v.optional(v.boolean()),
    courierEnabled: v.optional(v.boolean()),
    customerEnabled: v.optional(v.boolean()),
    supportEnabled: v.optional(v.boolean()),
    updatedAt: v.number(),
  }),
  // المكالمات الجارية — عشان نقدر نقيس المدة ونقطعها لو عدّت الحد
  // سجل واحد لكل مكالمة، وبيتقفل (endedAt) أول ما المكالمة تخلص
  activeCalls: defineTable({
    callSid: v.string(),
    orderId: v.id("orders"),
    callerId: v.id("users"),
    startedAt: v.number(),
    maxSeconds: v.number(),
    endedAt: v.optional(v.number()),
    endedReason: v.optional(v.string()),
  })
    .index("by_callSid", ["callSid"])
    .index("by_startedAt", ["startedAt"]),
  // التحكم الكامل في الموقع (إيقاف/تشغيل كل الخدمات) — لحساب واحد بس
  siteControl: defineTable({
    closed: v.boolean(),
    message: v.optional(v.string()),
    closedAt: v.optional(v.number()),
    updatedAt: v.number(),
  }),
};

export default defineSchema({
  ...authTables,
  users: defineTable({
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    image: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    phoneVerificationTime: v.optional(v.number()),
    isAnonymous: v.optional(v.boolean()),
    isAdmin: v.optional(v.boolean()),
    role: v.optional(v.string()),
    area: v.optional(v.string()),
    areaId: v.optional(v.id("areas")),
    dataGroup: v.optional(v.string()),
    // نص البحث الموحّد (الاسم + الرقم + اسم المستخدم) — بيتحدّث تلقائياً
    searchText: v.optional(v.string()),
  })
    .index("email", ["email"])
    .index("phone", ["phone"])
    .index("by_role", ["role"])
    // فهرس البحث النصي — بيخلي البحث بالاسم أو الرقم فوري
    // بدل ما نلف على كل العملاء واحد واحد (اللي كان بيسبب خطأ المهلة)
    .searchIndex("search_text", {
      searchField: "searchText",
      filterFields: ["role", "dataGroup"],
    }),
  ...applicationTables,
});
