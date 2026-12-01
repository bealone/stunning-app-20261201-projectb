import { useState, useEffect } from "react";
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from "react-leaflet";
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
  onSelect: (lat: number, lng: number) => void;
  onClose: () => void;
};

// مكوّن داخلي لالتقاط النقر على الخريطة
function ClickHandler({ onSelect }: { onSelect: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onSelect(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

// مكوّن لتحريك الخريطة لموقع المستخدم
function FlyToLocation({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo([lat, lng], 15);
  }, [lat, lng, map]);
  return null;
}

export function LocationPicker({ onSelect, onClose }: Props) {
  const [position, setPosition] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);

  // الموقع الافتراضي: القاهرة
  const defaultPos: [number, number] = [30.0444, 31.2357];

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setPosition([latitude, longitude]);
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: true },
    );
  };

  const confirm = () => {
    if (position) {
      onSelect(position[0], position[1]);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-5 h-5 text-blue-600" />
            حدد موقعك على الخريطة
          </h3>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative h-[420px]">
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

        <div className="p-5 flex items-center justify-between gap-3">
          <div className="text-sm text-slate-600">
            {position ? (
              <span dir="ltr" className="font-mono">
                {position[0].toFixed(5)}, {position[1].toFixed(5)}
              </span>
            ) : (
              <span>اضغط على أي نقطة في الخريطة لتحديد موقعك</span>
            )}
          </div>
          <button
            onClick={confirm}
            disabled={!position}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg hover:scale-105 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <MapPin className="w-5 h-5" />
            تأكيد الموقع
          </button>
        </div>
      </div>
    </div>
  );
}
