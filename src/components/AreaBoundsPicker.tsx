import { useState, useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Circle,
  useMapEvents,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin, Navigation, Loader2, X } from "lucide-react";

// إصلاح أيقونات Leaflet الافتراضية
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

type Props = {
  // القيم الحالية (لو المنطقة ليها نطاق محدد مسبقاً)
  initialLat?: number;
  initialLng?: number;
  initialRadius?: number;
  areaName: string;
  onSave: (lat: number, lng: number, radiusKm: number) => void;
  onClose: () => void;
};

// مكوّن داخلي لالتقاط النقر على الخريطة
function ClickHandler({
  onSelect,
}: {
  onSelect: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      onSelect(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

// مكوّن لتحريك الخريطة لموقع معين
function FlyToLocation({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo([lat, lng], 13);
  }, [lat, lng, map]);
  return null;
}

export function AreaBoundsPicker({
  initialLat,
  initialLng,
  initialRadius,
  areaName,
  onSave,
  onClose,
}: Props) {
  // نقطة المهندسين الافتراضية (القاهرة)
  const defaultPos: [number, number] = [30.0444, 31.2357];

  const [position, setPosition] = useState<[number, number] | null>(
    initialLat !== undefined && initialLng !== undefined
      ? [initialLat, initialLng]
      : null,
  );
  const [radius, setRadius] = useState<number>(initialRadius ?? 15);
  const [locating, setLocating] = useState(false);

  const useMyLocation = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPosition([pos.coords.latitude, pos.coords.longitude]);
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true },
    );
  };

  const confirm = () => {
    if (position && radius > 0) {
      onSave(position[0], position[1], radius);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-5 h-5 text-blue-600" />
            تحديد نطاق منطقة {areaName}
          </h3>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative h-[400px]">
          <MapContainer
            center={position ?? defaultPos}
            zoom={13}
            style={{ height: "100%", width: "100%" }}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <ClickHandler onSelect={(lat, lng) => setPosition([lat, lng])} />
            {position && <Marker position={position} />}
            {position && (
              <Circle
                center={position}
                radius={radius * 1000}
                pathOptions={{
                  color: "#2563eb",
                  fillColor: "#3b82f6",
                  fillOpacity: 0.15,
                  weight: 2,
                }}
              />
            )}
            {position && <FlyToLocation lat={position[0]} lng={position[1]} />}
          </MapContainer>

          {/* زر استخدام موقعي الحالي */}
          <button
            onClick={useMyLocation}
            disabled={locating}
            className="absolute top-3 left-3 z-[500] inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-lg transition-colors disabled:opacity-50"
          >
            {locating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Navigation className="w-4 h-4" />
            )}
            {locating ? "جارٍ التحديد..." : "موقعي الحالي"}
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* شريط التحكم في نصف القطر */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-semibold text-slate-700">
                نصف القطر (كم)
              </label>
              <span className="text-lg font-extrabold text-blue-700">
                +{radius} كم
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={50}
              step={1}
              value={radius}
              onChange={(e) => setRadius(parseInt(e.target.value, 10))}
              className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
            />
            <div className="flex justify-between text-xs text-slate-400 mt-1">
              <span>1 كم</span>
              <span>50 كم</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="text-sm text-slate-600">
              {position ? (
                <span dir="ltr" className="font-mono">
                  {position[0].toFixed(5)}, {position[1].toFixed(5)}
                </span>
              ) : (
                <span>اضغط على أي نقطة في الخريطة لتحديد مركز المنطقة</span>
              )}
            </div>
            <button
              onClick={confirm}
              disabled={!position || radius <= 0}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg hover:scale-105 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <MapPin className="w-5 h-5" />
              حفظ النطاق
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
