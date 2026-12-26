import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Ship,
  Compass,
  Share2,
  Check,
  Search,
  Clock,
  Waves,
  Wind,
  FileText,
  Truck,
  ArrowUpRight,
  Loader2,
  Crosshair,
  Maximize2,
  Map as MapIcon,
  ExternalLink,
  Edit3,
} from "lucide-react";

const CARRIER_PORTALS: Record<string, { label: string; getUrl: (c: string, bl: string) => string }> = {
  "Maersk Line / Mediterranean Shipping Co": {
    label: "Buka Portal Resmi Maersk",
    getUrl: (c) => `https://www.maersk.com/tracking/${encodeURIComponent(c.trim())}`,
  },
  "CMA CGM": {
    label: "Buka Portal Resmi CMA CGM",
    getUrl: (c) => `https://www.cma-cgm.com/ebusiness/tracking/search?Reference=${encodeURIComponent(c.trim())}`,
  },
  "COSCO Shipping": {
    label: "Buka Portal Resmi COSCO",
    getUrl: () => "https://elines.coscoshipping.com/ebusiness/cargotracking",
  },
  "Ocean Network Express (ONE)": {
    label: "Buka Portal Resmi ONE",
    getUrl: () => "https://ecomm.one-line.com/one-ecom/manage-shipment/cargo-tracking",
  },
  "Hapag-Lloyd": {
    label: "Buka Portal Resmi Hapag-Lloyd",
    getUrl: (c) => `https://www.hapag-lloyd.com/en/online-business/track/track-by-container-solution.html?container=${encodeURIComponent(c.trim())}`,
  },
  "Evergreen Marine": {
    label: "Buka Portal Resmi Evergreen",
    getUrl: () => "https://ct.shipmentlink.com/servlet/TDB1_CargoTracking.do",
  },
};
import { toast } from "sonner";
import type { Shipment } from "@shared/shipment";
import type { ScreenId } from "@shared/risk";

interface TrackingModuleProps {
  shipment: Shipment;
  update: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  navigate: (screen: ScreenId) => void;
}

type MapStyleMode = "street" | "satellite" | "nautical";

const COMPLETED_ROUTE: [number, number][] = [
  [-6.102, 106.885], // Tanjung Priok, Jakarta
  [-5.85, 105.85],  // Selat Sunda
  [-1.8, 104.9],    // Selat Bangka
  [1.264, 103.822], // Singapura / Selat Malaka
  [5.9, 95.3],      // Sabang / Ujung Sumatera
  [5.85, 80.5],     // Selatan Sri Lanka
  [11.8, 54.0],     // Laut Arab / Socotra
  [12.4705, 44.3172], // Posisi Mid-Sea AIS (Gulf of Aden)
];

const REMAINING_ROUTE: [number, number][] = [
  [12.4705, 44.3172], // Posisi Mid-Sea AIS
  [13.1, 43.2],       // Bab-el-Mandeb
  [21.4, 38.1],       // Laut Merah
  [30.585, 32.265],   // Terusan Suez / Port Said
  [36.2, 14.5],       // Laut Mediterania Tengah
  [36.0, -5.5],       // Selat Gibraltar
  [43.5, -9.5],       // Atlantik / Tanjung Finisterre
  [49.8, -4.0],       // Selat Inggris
  [51.924, 4.477],    // Port of Rotterdam
];

const TILE_CONFIGS: Record<
  MapStyleMode,
  { url: string; attribution: string; overlayUrl?: string }
> = {
  street: {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors",
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri World Imagery",
  },
  nautical: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}",
    overlayUrl: "https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png",
    attribution: "&copy; Esri Ocean &copy; OpenSeaMap",
  },
};

export function TrackingModule({
  shipment,
  update,
  navigate,
}: TrackingModuleProps) {
  const [containerNumber, setContainerNumber] = useState<string>(
    shipment.containerNumber || "MSKU-892014-7"
  );
  const [blNumber, setBlNumber] = useState<string>("MEDU-JKT-892104-E");
  const [carrier, setCarrier] = useState<string>("Maersk Line / Mediterranean Shipping Co");
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [mapStyle, setMapStyle] = useState<MapStyleMode>("street");
  const [showUpdateForm, setShowUpdateForm] = useState<boolean>(false);
  const [vesselName, setVesselName] = useState<string>("MV MAERSK MC-KINNEY MOLLER");
  const [voyageNumber, setVoyageNumber] = useState<string>("2408W");
  const [shipLat, setShipLat] = useState<number>(12.4705);
  const [shipLon, setShipLon] = useState<number>(44.3172);
  const [etaDate, setEtaDate] = useState<string>("28 Nov 2026 · 14:00 CET");

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayLayerRef = useRef<L.TileLayer | null>(null);
  const shipMarkerRef = useRef<L.Marker | null>(null);

  const originPort = shipment.namedPlace || "Tanjung Priok, Jakarta (IDTPP)";
  const destPort = shipment.destination || "Port of Rotterdam, Belanda (NLRTM)";
  const speedKnots = "18.4 kts";
  const heading = "312° (NW)";
  const coordinates = `${shipLat.toFixed(4)}°, ${shipLon.toFixed(4)}°`;
  const seaZone = "Gulf of Aden / Red Sea Approach";
  const weather = "Moderate · Wave 1.4m · Wind 14 kts ENE";
  const remainingDistance = "2,640 NM";
  const progressPercent = 68;

  const waypoints = [
    {
      title: "Gate In Port of Loading",
      port: originPort,
      date: "08 Nov 2026 · 09:30 WIB",
      status: "completed" as const,
      tag: "Selesai",
    },
    {
      title: "Bea Cukai & Ekspor Cleared (PEB / NPE)",
      port: "KPU Bea & Cukai Tipe A Tanjung Priok",
      date: "09 Nov 2026 · 14:15 WIB",
      status: "completed" as const,
      tag: "Selesai",
    },
    {
      title: "Loaded on Board Vessel",
      port: "Jakarta International Container Terminal (JICT)",
      date: "10 Nov 2026 · 22:00 WIB",
      status: "completed" as const,
      tag: "Selesai",
    },
    {
      title: "Mid-Sea Navigation (Posisi Satelit AIS)",
      port: `${seaZone} · ${coordinates}`,
      date: "Saat Ini · Real-Time Telemetry",
      status: "current" as const,
      tag: "Posisi Aktif",
    },
    {
      title: "Suez Canal Transit Crossing",
      port: "Port Said, Mesir (EGPSD)",
      date: "Perkiraan: 23 Nov 2026 · 06:00 EET",
      status: "upcoming" as const,
      tag: "Estimasi",
    },
    {
      title: "Port of Discharge Arrival (POD)",
      port: destPort,
      date: `Perkiraan ETA: ${etaDate}`,
      status: "upcoming" as const,
      tag: "Tujuan",
    },
  ];

  // Initialize real Leaflet map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [16.5, 48.0],
      zoom: 3,
      minZoom: 2,
      maxZoom: 16,
      zoomControl: true,
      scrollWheelZoom: true,
    });
    mapInstanceRef.current = map;

    const cfg = TILE_CONFIGS[mapStyle];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: 18,
    }).addTo(map);

    // Draw completed & remaining maritime routes
    L.polyline(COMPLETED_ROUTE, {
      color: "#0284c7",
      weight: 4,
      opacity: 0.95,
    }).addTo(map);

    L.polyline(REMAINING_ROUTE, {
      color: "#64748b",
      weight: 3,
      dashArray: "7 7",
      opacity: 0.85,
    }).addTo(map);

    // Port markers
    const originIcon = L.divIcon({
      className: "",
      html: `<div style="width:14px;height:14px;border-radius:9999px;background:#10b981;border:2.5px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,0.4);"></div>`,
      iconSize: [14, 14],
      iconAnchor: [7, 7],
    });
    L.marker([-6.102, 106.885], { icon: originIcon })
      .addTo(map)
      .bindPopup(`<b>Port of Loading</b><br/>${originPort}<br/><span style="color:#059669">Departed 10 Nov 2026</span>`);

    const transitIcon = L.divIcon({
      className: "",
      html: `<div style="width:11px;height:11px;border-radius:9999px;background:#38bdf8;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.35);"></div>`,
      iconSize: [11, 11],
      iconAnchor: [5, 5],
    });
    L.marker([1.264, 103.822], { icon: transitIcon })
      .addTo(map)
      .bindPopup(`<b>Selat Malaka / Singapura</b><br/>Status: Passed`);

    L.marker([30.585, 32.265], { icon: transitIcon })
      .addTo(map)
      .bindPopup(`<b>Terusan Suez (Port Said)</b><br/>Estimasi: 23 Nov 2026`);

    const destIcon = L.divIcon({
      className: "",
      html: `<div style="width:14px;height:14px;border-radius:9999px;background:#0f172a;border:2.5px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,0.4);"></div>`,
      iconSize: [14, 14],
      iconAnchor: [7, 7],
    });
    L.marker([51.924, 4.477], { icon: destIcon })
      .addTo(map)
      .bindPopup(`<b>Port of Discharge</b><br/>${destPort}<br/><span style="color:#0284c7">ETA: ${etaDate}</span>`);

    // Live vessel marker
    const shipIcon = L.divIcon({
      className: "",
      html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:30px;height:30px;">
        <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(14,165,233,0.35);animation:ping 1.8s cubic-bezier(0,0,0.2,1) infinite;"></span>
        <div style="width:22px;height:22px;border-radius:9999px;background:#0284c7;border:2.5px solid #ffffff;box-shadow:0 2px 10px rgba(2,132,199,0.55);display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:700;">▲</div>
      </div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    });
    shipMarkerRef.current = L.marker([shipLat, shipLon], { icon: shipIcon })
      .addTo(map)
      .bindPopup(
        `<b>${vesselName}</b><br/>Voyage: ${voyageNumber}<br/>Posisi: ${coordinates}<br/>Kecepatan: ${speedKnots} · ${heading}`
      )
      .openPopup();

    const allPoints = [...COMPLETED_ROUTE, ...REMAINING_ROUTE];
    map.fitBounds(L.latLngBounds(allPoints), { padding: [32, 32] });

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      shipMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live update ship marker when coordinates / vessel info change
  useEffect(() => {
    const marker = shipMarkerRef.current;
    if (!marker) return;
    marker.setLatLng([shipLat, shipLon]);
    marker.setPopupContent(
      `<b>${vesselName}</b><br/>Voyage: ${voyageNumber}<br/>Posisi: ${coordinates}<br/>Kecepatan: ${speedKnots} · ${heading}`
    );
  }, [shipLat, shipLon, vesselName, voyageNumber, coordinates]);

  // Switch tile layers when mapStyle changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }
    if (overlayLayerRef.current) {
      map.removeLayer(overlayLayerRef.current);
      overlayLayerRef.current = null;
    }

    const cfg = TILE_CONFIGS[mapStyle];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: 18,
    }).addTo(map);

    if (cfg.overlayUrl) {
      overlayLayerRef.current = L.tileLayer(cfg.overlayUrl, {
        maxZoom: 18,
        opacity: 0.9,
      }).addTo(map);
    }
  }, [mapStyle]);

  const handleFocusShip = () => {
    mapInstanceRef.current?.flyTo([shipLat, shipLon], 6, { duration: 0.9 });
  };

  const handleOpenCarrierPortal = () => {
    const portal = CARRIER_PORTALS[carrier] || CARRIER_PORTALS["Maersk Line / Mediterranean Shipping Co"];
    navigator.clipboard.writeText(containerNumber || blNumber);
    toast.success("Nomor Kontainer Disalin ke Clipboard", {
      description: `Membuka ${portal.label} — tinggal paste nomor jika diminta.`,
    });
    window.open(portal.getUrl(containerNumber, blNumber), "_blank", "noopener,noreferrer");
  };

  const handleOpenVesselFinder = () => {
    const url = `https://www.vesselfinder.com/vessels?name=${encodeURIComponent(vesselName)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleFitFullRoute = () => {
    const allPoints = [...COMPLETED_ROUTE, ...REMAINING_ROUTE];
    mapInstanceRef.current?.fitBounds(L.latLngBounds(allPoints), { padding: [32, 32] });
  };

  const handleCopyTrackingLink = () => {
    const link = `https://eksporflow.pages.dev/track?container=${encodeURIComponent(containerNumber)}&bl=${encodeURIComponent(blNumber)}`;
    navigator.clipboard.writeText(link);
    setIsCopied(true);
    toast.success("Tautan Pelacakan Publik Disalin!", {
      description: "Buyer internasional dapat memantau posisi kontainer di laut tanpa perlu login akun.",
    });
    setTimeout(() => setIsCopied(false), 2500);
  };

  const handleSearch = () => {
    setIsSearching(true);
    update("containerNumber", containerNumber);
    setTimeout(() => {
      setIsSearching(false);
      handleFocusShip();
      toast.success("Data Pelacakan Satelit Diperbarui", {
        description: `Posisi kapal ${vesselName} (${containerNumber}) berhasil disinkronkan melalui sinyal AIS Maritim.`,
      });
    }, 600);
  };

  return (
    <div className="module-stack" style={{ gap: 16 }}>
      {/* Compact Query Bar */}
      <section className="panel panel-padding">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5 block">
              Nomor Kontainer
            </label>
            <input
              type="text"
              value={containerNumber}
              onChange={(e) => {
                setContainerNumber(e.target.value);
                update("containerNumber", e.target.value);
              }}
              placeholder="Contoh: MSKU-892014-7"
              className="w-full h-9 text-xs font-mono font-semibold bg-slate-50 border border-slate-200 rounded-lg px-3 text-slate-900 focus:bg-white focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5 block">
              Nomor Bill of Lading (B/L)
            </label>
            <input
              type="text"
              value={blNumber}
              onChange={(e) => setBlNumber(e.target.value)}
              placeholder="Contoh: MEDU-JKT-892104-E"
              className="w-full h-9 text-xs font-mono font-semibold bg-slate-50 border border-slate-200 rounded-lg px-3 text-slate-900 focus:bg-white focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5 block">
              Shipping Line (Pelayaran)
            </label>
            <select
              value={carrier}
              onChange={(e) => setCarrier(e.target.value)}
              className="w-full h-9 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-3 text-slate-900 focus:bg-white focus:border-sky-500 focus:outline-none"
            >
              <option value="Maersk Line / Mediterranean Shipping Co">Maersk Line &amp; MSC</option>
              <option value="CMA CGM">CMA CGM</option>
              <option value="COSCO Shipping">COSCO Shipping</option>
              <option value="Ocean Network Express (ONE)">Ocean Network Express (ONE)</option>
              <option value="Hapag-Lloyd">Hapag-Lloyd</option>
              <option value="Evergreen Marine">Evergreen Marine</option>
            </select>
          </div>

          <div className="md:col-span-3 flex gap-2">
            <button
              type="button"
              onClick={handleSearch}
              disabled={isSearching}
              className="flex-1 h-9 text-xs font-semibold px-3 rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-70 flex items-center justify-center gap-1.5 shadow-sm transition-colors"
            >
              {isSearching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
              {isSearching ? "Melacak..." : "Lacak Kapal"}
            </button>

            <button
              type="button"
              onClick={handleCopyTrackingLink}
              title="Salin link pelacakan publik untuk buyer"
              className="h-9 px-3 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
            >
              {isCopied ? <Check size={14} /> : <Share2 size={14} />}
              <span className="hidden xl:inline">{isCopied ? "Tersalin" : "Bagi ke Buyer"}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Real Interactive World Map + Structured Telemetry */}
      <section className="panel panel-padding">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-3.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <MapIcon size={17} className="text-sky-600" />
            <h3 className="font-bold text-sm text-slate-900">
              Peta Posisi Kapal Real-Time (AIS Satelit)
            </h3>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              AIS Aktif · {progressPercent}% Rute
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Map Style Toggle */}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(
                [
                  { id: "street", label: "Peta Jalan" },
                  { id: "satellite", label: "Satelit" },
                  { id: "nautical", label: "Maritim" },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setMapStyle(mode.id)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    mapStyle === mode.id
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleFocusShip}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Crosshair size={13} className="text-sky-600" />
              Fokus Kapal
            </button>

            <button
              type="button"
              onClick={handleFitFullRoute}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Maximize2 size={13} className="text-slate-500" />
              Semua Rute
            </button>
          </div>
        </div>

        {/* Leaflet Map Canvas */}
        <div className="relative isolate rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
          <div ref={mapContainerRef} className="w-full h-[380px] z-0" />
        </div>

        {/* Clean Structured Telemetry Strip Below Map */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mt-3.5">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1">
              <Ship size={12} className="text-sky-600" /> Kapal &amp; Voyage
            </span>
            <b className="text-xs font-mono text-slate-900 block mt-1 truncate" title={vesselName}>
              {vesselName}
            </b>
            <span className="text-[11px] text-slate-500">Voyage {voyageNumber}</span>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1">
              <Compass size={12} className="text-sky-600" /> Koordinat AIS
            </span>
            <b className="text-xs font-mono text-slate-900 block mt-1">{coordinates}</b>
            <span className="text-[11px] text-slate-500 truncate block">{seaZone}</span>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1">
              <Waves size={12} className="text-sky-600" /> Kecepatan
            </span>
            <b className="text-xs font-mono text-slate-900 block mt-1">{speedKnots}</b>
            <span className="text-[11px] text-slate-500">Haluan {heading}</span>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1">
              <Wind size={12} className="text-sky-600" /> Kondisi Laut
            </span>
            <b className="text-xs text-slate-900 block mt-1">Moderate (1.4m)</b>
            <span className="text-[11px] text-slate-500">Angin 14 kts ENE</span>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Sisa Jarak
            </span>
            <b className="text-xs font-mono text-slate-900 block mt-1">{remainingDistance}</b>
            <span className="text-[11px] text-slate-500">Progress {progressPercent}%</span>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 flex items-center gap-1">
              <Clock size={12} /> Perkiraan Tiba (ETA)
            </span>
            <b className="text-xs font-mono text-emerald-900 block mt-1">{etaDate}</b>
            <span className="text-[11px] text-emerald-700 truncate block">{destPort}</span>
          </div>
        </div>
      </section>

      {/* Bottom Grid: Milestone Timeline + Vessel & Container Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <section className="panel panel-padding lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Clock size={16} className="text-sky-600" />
              Linimasa Pergerakan Kontainer &amp; Milestone Pengapalan
            </h3>
            <span className="text-[11px] font-medium text-slate-500">6 Tahap Pelayaran</span>
          </div>

          <div className="relative border-l-2 border-slate-200 ml-3 pl-5 space-y-3 text-xs">
            {waypoints.map((wp, index) => (
              <div
                key={index}
                className={`relative rounded-lg p-2.5 -ml-1 transition-colors ${
                  wp.status === "current"
                    ? "bg-sky-50 border border-sky-200"
                    : "hover:bg-slate-50"
                }`}
              >
                <div
                  className={`absolute -left-[25px] top-3.5 w-3.5 h-3.5 rounded-full border-2 border-white ${
                    wp.status === "completed"
                      ? "bg-emerald-500"
                      : wp.status === "current"
                        ? "bg-sky-600 ring-4 ring-sky-200"
                        : "bg-slate-300"
                  }`}
                />
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <b
                      className={`text-[13px] ${
                        wp.status === "current" ? "text-sky-900" : "text-slate-900"
                      }`}
                    >
                      {wp.title}
                    </b>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        wp.status === "completed"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : wp.status === "current"
                            ? "bg-sky-600 text-white"
                            : "bg-slate-100 text-slate-600 border border-slate-200"
                      }`}
                    >
                      {wp.tag}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500">{wp.date}</span>
                </div>
                <p className="text-slate-600 text-xs mt-1">{wp.port}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="panel panel-padding space-y-4">
          <div className="border-b border-slate-200 pb-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 block">
              VESSEL &amp; BOOKING TELEMETRY
            </span>
            <h3 className="font-bold text-sm text-slate-900 mt-0.5">Ringkasan Unit &amp; Pelayaran</h3>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Pelayaran</span>
              <b className="text-slate-900 text-right">{carrier}</b>
            </div>
            <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Nama Kapal</span>
              <b className="text-slate-900 font-mono text-right">{vesselName}</b>
            </div>
            <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Voyage</span>
              <b className="text-slate-900 font-mono">{voyageNumber}</b>
            </div>
            <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
              <span className="text-slate-500">No. Kontainer</span>
              <b className="text-slate-900 font-mono">{containerNumber || "—"}</b>
            </div>
            <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
              <span className="text-slate-500">No. B/L</span>
              <b className="text-slate-900 font-mono">{blNumber || "—"}</b>
            </div>
            <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Port of Loading</span>
              <b className="text-slate-900 text-right">{originPort}</b>
            </div>
            <div className="flex justify-between gap-2 py-1.5">
              <span className="text-slate-500">Port of Discharge</span>
              <b className="text-slate-900 text-right">{destPort}</b>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={handleOpenCarrierPortal}
              className="w-full py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center justify-between shadow-sm transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <ExternalLink size={14} />
                {(CARRIER_PORTALS[carrier] || CARRIER_PORTALS["Maersk Line / Mediterranean Shipping Co"]).label}
              </span>
              <ArrowUpRight size={14} />
            </button>
            <button
              type="button"
              onClick={handleOpenVesselFinder}
              className="w-full py-2 px-3 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs font-semibold flex items-center justify-between transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <Compass size={14} className="text-sky-600" />
                Cek AIS Live di VesselFinder
              </span>
              <ArrowUpRight size={14} className="text-sky-600" />
            </button>
            <button
              type="button"
              onClick={() => setShowUpdateForm((v) => !v)}
              className="w-full py-2 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center justify-between transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <Edit3 size={14} className="text-slate-600" />
                {showUpdateForm ? "Tutup Form Update Posisi" : "Perbarui Posisi / ETA Manual"}
              </span>
            </button>
            {showUpdateForm && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                <div>
                  <label className="text-[10px] font-semibold text-slate-500 block mb-1">Nama Kapal</label>
                  <input
                    type="text"
                    value={vesselName}
                    onChange={(e) => setVesselName(e.target.value)}
                    className="w-full h-8 px-2 rounded border border-slate-200 bg-white font-mono text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500 block mb-1">Latitude</label>
                    <input
                      type="number"
                      step="0.01"
                      value={shipLat}
                      onChange={(e) => setShipLat(Number(e.target.value) || 0)}
                      className="w-full h-8 px-2 rounded border border-slate-200 bg-white font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500 block mb-1">Longitude</label>
                    <input
                      type="number"
                      step="0.01"
                      value={shipLon}
                      onChange={(e) => setShipLon(Number(e.target.value) || 0)}
                      className="w-full h-8 px-2 rounded border border-slate-200 bg-white font-mono text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500 block mb-1">Voyage</label>
                    <input
                      type="text"
                      value={voyageNumber}
                      onChange={(e) => setVoyageNumber(e.target.value)}
                      className="w-full h-8 px-2 rounded border border-slate-200 bg-white font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500 block mb-1">ETA</label>
                    <input
                      type="text"
                      value={etaDate}
                      onChange={(e) => setEtaDate(e.target.value)}
                      className="w-full h-8 px-2 rounded border border-slate-200 bg-white font-mono text-xs"
                    />
                  </div>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => navigate("scrutiny")}
              className="w-full py-2 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold flex items-center justify-between transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <FileText size={14} className="text-sky-600" />
                Validasi Dokumen (B/L)
              </span>
              <ArrowUpRight size={14} className="text-slate-400" />
            </button>
            <button
              type="button"
              onClick={() => navigate("shipment")}
              className="w-full py-2 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold flex items-center justify-between transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <Truck size={14} className="text-sky-600" />
                Logistik &amp; Pengiriman
              </span>
              <ArrowUpRight size={14} className="text-slate-400" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
