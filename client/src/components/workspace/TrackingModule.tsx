import React, { useState } from "react";
import {
  Ship,
  Anchor,
  Compass,
  Share2,
  Check,
  Search,
  MapPin,
  Clock,
  Waves,
  Wind,
  Radio,
  FileText,
  Truck,
  ArrowUpRight,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import type { Shipment } from "@shared/shipment";
import type { ScreenId } from "@shared/risk";

interface TrackingModuleProps {
  shipment: Shipment;
  update: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  navigate: (screen: ScreenId) => void;
}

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

  const originPort = shipment.namedPlace || "Tanjung Priok, Jakarta (IDTPP)";
  const destPort = shipment.destination || "Port of Rotterdam, Belanda (NLRTM)";
  const vesselName = "MV MAERSK MC-KINNEY MOLLER";
  const voyageNumber = "2408W";
  const speedKnots = "18.4 kts";
  const heading = "312° (NW)";
  const coordinates = "12° 28' 14\" N, 44° 19' 02\" E";
  const seaZone = "Gulf of Aden / Red Sea Approach";
  const weather = "Moderate · Wave 1.4m · Wind 14 kts ENE";
  const etaDate = "28 Nov 2026 · 14:00 CET";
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
      toast.success("Data Pelacakan Satelit Diperbarui", {
        description: `Posisi kapal ${vesselName} (${containerNumber}) berhasil disinkronkan melalui sinyal AIS Maritim.`,
      });
    }, 650);
  };

  return (
    <div className="module-stack" style={{ gap: 16 }}>
      {/* Query Bar & Quick Actions */}
      <section className="panel panel-padding">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3.5 mb-4">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700 shrink-0 mt-0.5">
              <Ship size={16} />
            </div>
            <div>
              <h4 className="font-semibold text-sm text-slate-900">
                Pelacakan Kontainer Maritim Real-Time (AIS Satelit)
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Pemantauan posisi kapal dan pergerakan kontainer selama pelayaran berdasarkan nomor kontainer atau B/L.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyTrackingLink}
            className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm shrink-0 self-start md:self-auto transition-colors"
          >
            {isCopied ? <Check size={14} /> : <Share2 size={14} />}
            {isCopied ? "Link Tersalin!" : "Bagi Link Pelacakan ke Buyer"}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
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

          <div>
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

          <div>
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

          <div>
            <button
              type="button"
              onClick={handleSearch}
              disabled={isSearching}
              className="w-full h-9 text-xs font-semibold px-3 rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-70 flex items-center justify-center gap-1.5 shadow-sm transition-colors"
            >
              {isSearching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
              {isSearching ? "Menyinkronkan AIS..." : "Lacak Posisi Samudra"}
            </button>
          </div>
        </div>
      </section>

      {/* Visual Mid-Sea Marine Map Canvas */}
      <section className="panel panel-padding">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Compass size={17} className="text-sky-600" />
            <h3 className="font-bold text-sm text-slate-900">
              Peta Rute Maritim Samudra (Mid-Sea AIS Telemetry)
            </h3>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Satelit AIS Aktif
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-xs text-slate-600">
            <span>Progress Pelayaran:</span>
            <div className="w-24 h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full rounded-full bg-sky-600"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <b className="font-mono tabular-nums text-slate-900">{progressPercent}%</b>
          </div>
        </div>

        {/* Nautical Chart Container */}
        <div
          className="relative w-full rounded-xl overflow-hidden border border-slate-800 shadow-sm flex flex-col justify-between p-4 select-none"
          style={{
            minHeight: 370,
            background: "radial-gradient(circle at 60% 35%, #12335B 0%, #0A1D36 60%, #071426 100%)",
          }}
        >
          {/* Nautical Coordinate Grid + Stylized World Sea Corridor SVG */}
          <svg
            viewBox="0 0 1000 320"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            {/* Subtle Lat/Lon Grid */}
            <g stroke="#38bdf8" strokeOpacity="0.1" strokeWidth="1">
              <line x1="0" y1="64" x2="1000" y2="64" />
              <line x1="0" y1="128" x2="1000" y2="128" />
              <line x1="0" y1="192" x2="1000" y2="192" />
              <line x1="0" y1="256" x2="1000" y2="256" />
              <line x1="166" y1="0" x2="166" y2="320" />
              <line x1="333" y1="0" x2="333" y2="320" />
              <line x1="500" y1="0" x2="500" y2="320" />
              <line x1="666" y1="0" x2="666" y2="320" />
              <line x1="833" y1="0" x2="833" y2="320" />
            </g>

            {/* Stylized Landmass Silhouettes (SEA, India/Arabia, Africa, Europe) */}
            <g fill="#163D69" fillOpacity="0.45" stroke="#38bdf8" strokeOpacity="0.22" strokeWidth="1">
              {/* Indonesia / Nusantara & Malay Peninsula */}
              <path d="M55,215 L125,205 L165,222 L140,245 L75,242 Z" />
              <path d="M185,140 L235,135 L252,188 L220,196 L195,172 Z" />
              {/* South Asia / India */}
              <path d="M350,82 L430,78 L410,160 L375,165 L350,115 Z" />
              {/* Arabian Peninsula */}
              <path d="M495,95 L585,90 L605,148 L545,162 L505,135 Z" />
              {/* Horn of Africa */}
              <path d="M510,195 L615,188 L645,250 L565,285 L505,245 Z" />
              {/* Europe / Mediterranean North */}
              <path d="M685,48 L920,42 L935,108 L805,118 L715,96 Z" />
            </g>

            {/* Curved Maritime Sea-Lane Path */}
            <path
              d="M 110,218 C 200,210 235,185 305,178 C 395,170 465,176 555,168 C 635,160 685,125 745,115 C 805,105 855,96 895,92"
              fill="none"
              stroke="#334155"
              strokeWidth="3"
              strokeDasharray="6 6"
            />
            {/* Completed Sea-Lane Path up to Gulf of Aden */}
            <path
              d="M 110,218 C 200,210 235,185 305,178 C 395,170 465,176 555,168"
              fill="none"
              stroke="#22d3ee"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          </svg>

          {/* Header overlay on map */}
          <div className="relative z-10 flex flex-wrap items-start justify-between gap-2">
            <div className="bg-slate-950/75 backdrop-blur-sm border border-sky-400/25 px-3.5 py-2 rounded-lg text-xs text-slate-200">
              <span className="text-sky-300/80 block text-[10px] uppercase tracking-wider font-semibold">
                Kapal Pengangkut Kontainer
              </span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <b className="text-cyan-300 font-mono tracking-tight">{vesselName}</b>
                <span className="text-slate-400">· Voyage {voyageNumber}</span>
              </div>
            </div>

            <div className="bg-slate-950/75 backdrop-blur-sm border border-sky-400/25 px-3.5 py-2 rounded-lg text-xs text-right">
              <span className="text-sky-300/80 block text-[10px] uppercase tracking-wider font-semibold">
                Zona Maritim &amp; Cuaca
              </span>
              <b className="text-white block mt-0.5">{seaZone}</b>
              <span className="text-[10px] text-slate-300 block">{weather}</span>
            </div>
          </div>

          {/* Route Nodes Overlay */}
          <div className="relative z-10 my-6 px-2 md:px-8">
            <div className="grid grid-cols-3 md:grid-cols-5 gap-2 items-center">
              {/* Origin Port */}
              <div className="flex flex-col items-center text-center">
                <div className="w-8 h-8 rounded-full bg-emerald-500/20 border border-emerald-400 flex items-center justify-center text-emerald-300 shadow-sm">
                  <Anchor size={14} />
                </div>
                <b className="text-xs text-white mt-1.5 leading-tight">Tanjung Priok</b>
                <span className="text-[10px] text-slate-300">IDTPP</span>
                <span className="text-[10px] text-emerald-300 font-mono mt-0.5">Departed 10 Nov</span>
              </div>

              {/* Waypoint 1: Malacca Strait */}
              <div className="hidden md:flex flex-col items-center text-center">
                <div className="w-4 h-4 rounded-full bg-cyan-400/25 border-2 border-cyan-300" />
                <span className="text-[11px] font-medium text-slate-200 mt-1.5">Selat Malaka</span>
                <span className="text-[10px] text-cyan-300/90">Passed</span>
              </div>

              {/* Current Mid-Sea Ship Location */}
              <div className="flex flex-col items-center text-center">
                <div className="relative">
                  <span className="absolute inset-0 rounded-full bg-cyan-400/35 animate-ping" />
                  <div className="w-10 h-10 rounded-full bg-cyan-400 border-2 border-white flex items-center justify-center text-slate-950 shadow-lg relative z-10">
                    <Ship size={18} />
                  </div>
                </div>
                <div className="bg-slate-950/90 border border-cyan-400/40 px-2.5 py-1 rounded-md text-center mt-2 shadow-sm">
                  <span className="text-[9px] font-semibold uppercase tracking-wider text-cyan-300 block">
                    Posisi Mid-Sea AIS
                  </span>
                  <b className="text-[11px] text-white font-mono tabular-nums">{coordinates}</b>
                </div>
              </div>

              {/* Waypoint 2: Suez Canal */}
              <div className="hidden md:flex flex-col items-center text-center">
                <div className="w-4 h-4 rounded-full bg-slate-800 border-2 border-slate-400" />
                <span className="text-[11px] font-medium text-slate-200 mt-1.5">Terusan Suez</span>
                <span className="text-[10px] text-slate-400">Est. 23 Nov</span>
              </div>

              {/* Destination Port */}
              <div className="flex flex-col items-center text-center">
                <div className="w-8 h-8 rounded-full bg-sky-500/20 border border-sky-400 flex items-center justify-center text-sky-300 shadow-sm">
                  <MapPin size={14} />
                </div>
                <b className="text-xs text-white mt-1.5 leading-tight">Rotterdam</b>
                <span className="text-[10px] text-slate-300">NLRTM</span>
                <span className="text-[10px] text-sky-300 font-mono mt-0.5">ETA 28 Nov</span>
              </div>
            </div>
          </div>

          {/* Bottom Telemetry Bar on Map */}
          <div className="relative z-10 grid grid-cols-2 md:grid-cols-4 gap-2.5 bg-slate-950/80 backdrop-blur-sm border border-sky-400/20 rounded-lg p-3 text-xs">
            <div className="flex items-center gap-2.5">
              <Waves size={16} className="text-cyan-300 shrink-0" />
              <div>
                <span className="text-[10px] text-sky-200/80 block">Kecepatan Kapal</span>
                <b className="text-white font-mono">{speedKnots}</b>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Compass size={16} className="text-cyan-300 shrink-0" />
              <div>
                <span className="text-[10px] text-sky-200/80 block">Haluan (Heading)</span>
                <b className="text-white font-mono">{heading}</b>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Wind size={16} className="text-cyan-300 shrink-0" />
              <div>
                <span className="text-[10px] text-sky-200/80 block">Sisa Jarak Tempuh</span>
                <b className="text-white font-mono">{remainingDistance}</b>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Clock size={16} className="text-emerald-300 shrink-0" />
              <div>
                <span className="text-[10px] text-sky-200/80 block">Perkiraan Tiba (ETA)</span>
                <b className="text-emerald-300 font-mono">{etaDate}</b>
              </div>
            </div>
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

          <div className="relative border-l-2 border-slate-200 ml-3 pl-5 space-y-4 text-xs">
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
