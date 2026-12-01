// ترتيب الطلبات بالأقرب — بيبدأ من موقع المندوب الحالي،
// وبعدين كل طلب يختار أقرب طلب للي قبله (أقصر مسار تقريبي).

export type RoutePoint = {
  _id: string;
  locationLat?: number;
  locationLng?: number;
};

// المسافة بالكيلومتر بين نقطتين على سطح الأرض
export function distanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export type OrderedStop<T> = {
  order: T;
  rank: number; // رقم الطلب في المسار (1، 2، 3...)
  distanceFromPrev: number; // كيلومتر من المحطة السابقة
};

// ترتيب الطلبات: الأقرب لموقع المندوب الأول، ثم الأقرب لكل محطة
export function orderByNearest<T extends RoutePoint>(
  orders: T[],
  start: { lat: number; lng: number } | null,
): OrderedStop<T>[] {
  const withCoords = orders.filter(
    (o) => o.locationLat !== undefined && o.locationLng !== undefined,
  );
  const withoutCoords = orders.filter(
    (o) => o.locationLat === undefined || o.locationLng === undefined,
  );

  const result: OrderedStop<T>[] = [];
  const remaining = [...withCoords];

  // لو مفيش موقع للمندوب، نبدأ بأقدم طلب
  let curLat = start?.lat;
  let curLng = start?.lng;

  if (curLat === undefined || curLng === undefined) {
    remaining.sort((a, b) => {
      const at = (a as unknown as { createdAt?: number }).createdAt ?? 0;
      const bt = (b as unknown as { createdAt?: number }).createdAt ?? 0;
      return at - bt;
    });
  }

  let rank = 1;
  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;

    if (curLat === undefined || curLng === undefined) {
      bestIdx = 0;
      bestDist = 0;
    } else {
      remaining.forEach((o, i) => {
        const d = distanceKm(curLat!, curLng!, o.locationLat!, o.locationLng!);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      });
    }

    const picked = remaining.splice(bestIdx, 1)[0];
    result.push({
      order: picked,
      rank: rank++,
      distanceFromPrev: bestDist === Infinity ? 0 : bestDist,
    });
    curLat = picked.locationLat;
    curLng = picked.locationLng;
  }

  // الطلبات اللي ملهاش موقع تتحط في الآخر بدون رقم مسار
  withoutCoords.forEach((o) => {
    result.push({ order: o, rank: 0, distanceFromPrev: 0 });
  });

  return result;
}
