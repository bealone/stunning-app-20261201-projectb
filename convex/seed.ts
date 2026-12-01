import { mutation } from "./_generated/server";

export const seedShipments = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("shipments").take(1);
    if (existing.length > 0) return;

    const samples = [
      {
        trackingNumber: "BRG-2024-0001",
        senderName: "شركة الأمل للتجارة",
        senderPhone: "+966 55 123 4567",
        receiverName: "محمد العتيبي",
        receiverPhone: "+966 50 987 6543",
        origin: "الرياض، السعودية",
        destination: "جدة، السعودية",
        weight: "250 كجم",
        status: "تم التسليم",
      },
      {
        trackingNumber: "BRG-2024-0002",
        senderName: "مؤسسة النور",
        senderPhone: "+966 55 222 3333",
        receiverName: "سارة القحطاني",
        receiverPhone: "+966 50 444 5555",
        origin: "دبي، الإمارات",
        destination: "الرياض، السعودية",
        weight: "1200 كجم",
        status: "قيد النقل",
      },
      {
        trackingNumber: "BRG-2024-0003",
        senderName: "شركة الخليج للاستيراد",
        senderPhone: "+966 55 666 7777",
        receiverName: "خالد الشمري",
        receiverPhone: "+966 50 888 9999",
        origin: "شنغهاي، الصين",
        destination: "الدمام، السعودية",
        weight: "5000 كجم",
        status: "في الميناء",
      },
      {
        trackingNumber: "BRG-2024-0004",
        senderName: "مصنع المستقبل",
        senderPhone: "+966 55 111 2222",
        receiverName: "نورة الدوسري",
        receiverPhone: "+966 50 333 4444",
        origin: "الدمام، السعودية",
        destination: "الرياض، السعودية",
        weight: "800 كجم",
        status: "تم الاستلام",
      },
    ];

    for (const s of samples) {
      await ctx.db.insert("shipments", {
        ...s,
        createdAt: Date.now(),
      });
    }
  },
});
