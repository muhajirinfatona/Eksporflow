import type { PersistenceSaveState } from "@/hooks/useActiveShipment";
import type { WorkspaceFlow } from "@/hooks/useWorkspaceFlow";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  formatDemoRemainingLabel,
  getDemoRemainingMs,
  type UserSession,
} from "@/lib/supabaseAuth";
import {
  buildOnboarding30Days,
  calculatePlanBilling,
  SUBSCRIPTION_PLANS,
  type SubscriptionPlanSpec,
} from "@shared/exportCompliance";
import { formatMoney, formatNumber } from "@shared/format";
import type { Pricing } from "@shared/pricing";
import type { ScreenId } from "@shared/risk";
import type { ContainerCalc, Incoterm, LineItem, Shipment } from "@shared/shipment";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Bot,
  Box,
  Briefcase,
  Building2,
  Calculator,
  Compass,
  CreditCard,
  FileText,
  Calendar,
  Filter,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileCheck2,
  FileSpreadsheet,
  Globe,
  History,
  Info,
  Landmark,
  Mail,
  MoreVertical,
  Package,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Ship,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserCheck,
  UserPlus,
  UserRound,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Field,
  MetricCard,
  QuickLink,
  RecommendationsPanel,
  SelectField,
  StatusPill,
} from "./Primitives";
import type { LocalShipmentRecord, ShipmentListItem } from "./TransactionsModule";

function FinanceSubNav({
  active,
  navigate,
}: {
  active: "finance" | "bank" | "journals" | "reports";
  navigate: (screen: ScreenId) => void;
}) {
  const tabs: { id: "finance" | "bank" | "journals" | "reports"; label: string; icon: React.ReactNode }[] = [
    { id: "finance", label: "Keuangan (AR / AP)", icon: <Wallet size={14} /> },
    { id: "bank", label: "Rekonsiliasi Bank", icon: <Landmark size={14} /> },
    { id: "journals", label: "Jurnal & Bagan Akun", icon: <FileSpreadsheet size={14} /> },
    { id: "reports", label: "Laporan & Analitik", icon: <BarChart3 size={14} /> },
  ];
  return (
    <div className="clean-tabs finance-subnav">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={active === tab.id ? "active" : ""}
          onClick={() => navigate(tab.id)}
        >
          {tab.icon} {tab.label}
        </button>
      ))}
      <button type="button" className="tab-link-right" onClick={() => navigate("documents")}>
        Lihat Commercial Invoice →
      </button>
    </div>
  );
}

export function DashboardView({
  shipment,
  pricing,
  container,
  update,
  navigate,
  flow,
}: {
  shipment: Shipment;
  pricing: Pricing;
  container: ContainerCalc;
  update?: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  navigate: (screen: ScreenId) => void;
  flow: WorkspaceFlow;
}) {
  const { locale } = useLanguage();
  const isEn = locale === "EN";

  const [selectedPort, setSelectedPort] = useState<string>("all");
  const [portMenuOpen, setPortMenuOpen] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const portDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (portDropdownRef.current && !portDropdownRef.current.contains(event.target as Node)) {
        setPortMenuOpen(false);
      }
    };
    if (portMenuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [portMenuOpen]);

  const portOptions = useMemo(() => [
    { id: "all", label: isEn ? "All Ports" : "Semua Pelabuhan", code: isEn ? "All" : "Semua" },
    { id: "IDTPP", label: "Tanjung Priok", code: "IDTPP" },
    { id: "IDPNJ", label: "Panjang", code: "IDPNJ" },
    { id: "IDSUB", label: "Tanjung Perak", code: "IDSUB" },
  ], [isEn]);

  const activePortLabel = portOptions.find((p) => p.id === selectedPort)?.label || (isEn ? "All Ports" : "Semua Pelabuhan");

  const totalContract = pricing.active.offer > 0 ? pricing.active.offer : 24590.43;
  const totalReceived = flow.paidAmount > 0 ? flow.paidAmount : 24590.43;

  const PAGE_SIZE = 4;

  const allShipments = useMemo(() => [
    // Halaman 1: Pengapalan 1–4
    {
      blNumber: "EKL-US2026-0881",
      invNumber: "INV-2026-0881",
      buyer: "Atlantic Roast Corp",
      buyerLoc: isEn ? "Boston, USA" : "Boston, USA",
      commodity: isEn ? "Gayo Arabica Coffee" : "Kopi Arabika Gayo",
      stowage: "1×20' FCL · 19.2 MT",
      polCode: "IDTPP",
      podCode: "USLAX",
      polName: "Priok",
      podName: "Los Angeles",
      etd: isEn ? "Nov 28" : "28 Nov",
      eta: isEn ? "Dec 18, 2026" : "18 Des 2026",
      statusPill: "green",
      statusLabel: isEn ? "Green Channel (NPE)" : "Jalur Hijau (NPE)",
      paymentLabel: "L/C at Sight (Paid)",
      amount: "$24,590.00",
    },
    {
      blNumber: "EKL-EU2026-0412",
      invNumber: "INV-2026-0412",
      buyer: "Hamburg Coffee GmbH",
      buyerLoc: isEn ? "Hamburg, Germany" : "Hamburg, Jerman",
      commodity: isEn ? "Lampung Robusta Coffee" : "Kopi Robusta Lampung",
      stowage: "1×20' FCL · 18.0 MT",
      polCode: "IDPNJ",
      podCode: "DEHAM",
      polName: "Panjang",
      podName: "Hamburg",
      etd: isEn ? "Dec 02" : "02 Des",
      eta: isEn ? "Dec 24, 2026" : "24 Des 2026",
      statusPill: "blue",
      statusLabel: isEn ? "Vessel In Transit" : "In Transit Kapal",
      paymentLabel: "T/T 30% DP / 70% B/L",
      amount: "$18,400.00",
    },
    {
      blNumber: "EKL-JP2026-0199",
      invNumber: "INV-2026-0199",
      buyer: "Tokyo Agro & Spices",
      buyerLoc: isEn ? "Tokyo, Japan" : "Tokyo, Jepang",
      commodity: isEn ? "Korintje Cinnamon" : "Kayu Manis Korintje",
      stowage: "1×40' HC · 15.6 MT",
      polCode: "IDSUB",
      podCode: "JPYOK",
      polName: "Perak",
      podName: "Yokohama",
      etd: isEn ? "Dec 05" : "05 Des",
      eta: isEn ? "Dec 19, 2026" : "19 Des 2026",
      statusPill: "amber",
      statusLabel: isEn ? "Depot Ready" : "Siap Muat Depo",
      paymentLabel: isEn ? "30% DP Received (Mandiri)" : "DP 30% Masuk (Mandiri)",
      amount: "$32,150.00",
    },
    {
      blNumber: "EKL-AE2026-0920",
      invNumber: "INV-2026-0920",
      buyer: "Emirates Foodstuff",
      buyerLoc: "Dubai, UAE",
      commodity: isEn ? "Coconut Charcoal Briquettes" : "Briket Arang Kelapa",
      stowage: "1×20' FCL · 14.0 MT",
      polCode: "IDTPP",
      podCode: "AEJEA",
      polName: "Priok",
      podName: "Jebel Ali",
      etd: isEn ? "Dec 10" : "10 Des",
      eta: isEn ? "Dec 27, 2026" : "27 Des 2026",
      statusPill: "green",
      statusLabel: isEn ? "Green Channel (NPE)" : "Jalur Hijau (NPE)",
      paymentLabel: "CAD (Cash Against Docs)",
      amount: "$14,800.00",
    },
    // Halaman 2: Pengapalan 5–8
    {
      blNumber: "EKL-AU2026-0551",
      invNumber: "INV-2026-0551",
      buyer: "Melbourne Bean Merchants",
      buyerLoc: "Melbourne, Australia",
      commodity: isEn ? "Toraja Sapan Coffee" : "Kopi Toraja Sapan",
      stowage: "1×20' FCL · 19.2 MT",
      polCode: "IDSUB",
      podCode: "AUMEL",
      polName: "Perak",
      podName: "Melbourne",
      etd: isEn ? "Dec 12" : "12 Des",
      eta: isEn ? "Dec 28, 2026" : "28 Des 2026",
      statusPill: "blue",
      statusLabel: isEn ? "Vessel In Transit" : "In Transit Kapal",
      paymentLabel: "L/C at Sight (Confirmed)",
      amount: "$28,900.00",
    },
    {
      blNumber: "EKL-NL2026-0318",
      invNumber: "INV-2026-0318",
      buyer: "Rotterdam Cacao Trading",
      buyerLoc: isEn ? "Rotterdam, Netherlands" : "Rotterdam, Belanda",
      commodity: isEn ? "Fermented Cocoa Beans" : "Biji Kakao Fermentasi",
      stowage: "1×40' FCL · 25.0 MT",
      polCode: "IDTPP",
      podCode: "NLRTM",
      polName: "Priok",
      podName: "Rotterdam",
      etd: isEn ? "Dec 15" : "15 Des",
      eta: isEn ? "Jan 08, 2027" : "08 Jan 2027",
      statusPill: "green",
      statusLabel: isEn ? "Green Channel (NPE)" : "Jalur Hijau (NPE)",
      paymentLabel: "T/T 50% DP / 50% B/L",
      amount: "$36,400.00",
    },
    {
      blNumber: "EKL-US2026-0773",
      invNumber: "INV-2026-0773",
      buyer: "Pacific Spices & Herbs",
      buyerLoc: "San Francisco, USA",
      commodity: isEn ? "Siau Nutmeg & Organic Mace" : "Pala Siau & Fuli Organik",
      stowage: "1×20' FCL · 12.5 MT",
      polCode: "IDSUB",
      podCode: "USOAK",
      polName: "Perak",
      podName: "Oakland",
      etd: isEn ? "Dec 18" : "18 Des",
      eta: isEn ? "Jan 06, 2027" : "06 Jan 2027",
      statusPill: "amber",
      statusLabel: isEn ? "Depot Ready" : "Siap Muat Depo",
      paymentLabel: "L/C at Sight (Paid)",
      amount: "$22,750.00",
    },
    {
      blNumber: "EKL-SG2026-0640",
      invNumber: "INV-2026-0640",
      buyer: "Singa Agro Commodities",
      buyerLoc: "Singapore, SG",
      commodity: isEn ? "Patchouli Essential Oil" : "Minyak Atsiri Nilam",
      stowage: "1×20' FCL · 16.0 MT",
      polCode: "IDPNJ",
      podCode: "SGSIN",
      polName: "Panjang",
      podName: "Singapore",
      etd: isEn ? "Dec 20" : "20 Des",
      eta: isEn ? "Dec 24, 2026" : "24 Des 2026",
      statusPill: "green",
      statusLabel: isEn ? "Green Channel (NPE)" : "Jalur Hijau (NPE)",
      paymentLabel: "T/T 100% Advance",
      amount: "$41,200.00",
    },
    // Halaman 3: Pengapalan 9–12
    {
      blNumber: "EKL-EU2026-0805",
      invNumber: "INV-2026-0805",
      buyer: "Antwerp Spice Importers",
      buyerLoc: isEn ? "Antwerp, Belgium" : "Antwerp, Belgia",
      commodity: isEn ? "Muntok White Pepper" : "Lada Putih Muntok",
      stowage: "1×20' FCL · 15.0 MT",
      polCode: "IDPNJ",
      podCode: "BEANR",
      polName: "Panjang",
      podName: "Antwerp",
      etd: isEn ? "Dec 22" : "22 Des",
      eta: isEn ? "Jan 16, 2027" : "16 Jan 2027",
      statusPill: "amber",
      statusLabel: isEn ? "Depot Ready" : "Siap Muat Depo",
      paymentLabel: "L/C at Sight (Draft)",
      amount: "$27,300.00",
    },
    {
      blNumber: "EKL-US2026-0914",
      invNumber: "INV-2026-0914",
      buyer: "Seattle Artisan Roasters",
      buyerLoc: "Seattle, USA",
      commodity: isEn ? "Mandheling Lintong Coffee" : "Kopi Mandheling Lintong",
      stowage: "1×20' FCL · 19.2 MT",
      polCode: "IDTPP",
      podCode: "USSEA",
      polName: "Priok",
      podName: "Seattle",
      etd: isEn ? "Dec 24" : "24 Des",
      eta: isEn ? "Jan 14, 2027" : "14 Jan 2027",
      statusPill: "green",
      statusLabel: isEn ? "Green Channel (NPE)" : "Jalur Hijau (NPE)",
      paymentLabel: "CAD (Cash Against Docs)",
      amount: "$26,100.00",
    },
    {
      blNumber: "EKL-KR2026-0233",
      invNumber: "INV-2026-0233",
      buyer: "Busan Bio Energy Corp",
      buyerLoc: isEn ? "Busan, South Korea" : "Busan, Korea Selatan",
      commodity: isEn ? "Palm Kernel Shell (PKS)" : "Cangkang Sawit (PKS)",
      stowage: "1×40' HC · 26.0 MT",
      polCode: "IDPNJ",
      podCode: "KRPUS",
      polName: "Panjang",
      podName: "Busan",
      etd: isEn ? "Dec 27" : "27 Des",
      eta: isEn ? "Jan 09, 2027" : "09 Jan 2027",
      statusPill: "amber",
      statusLabel: isEn ? "Depot Ready" : "Siap Muat Depo",
      paymentLabel: "T/T 30% DP / 70% B/L",
      amount: "$19,650.00",
    },
    {
      blNumber: "EKL-JP2026-0487",
      invNumber: "INV-2026-0487",
      buyer: "Kobe Gourmet Spices Co",
      buyerLoc: isEn ? "Kobe, Japan" : "Kobe, Jepang",
      commodity: isEn ? "Zanzibar Super Cloves" : "Cengkeh Zanzibar Super",
      stowage: "1×20' FCL · 11.0 MT",
      polCode: "IDSUB",
      podCode: "JPUKB",
      polName: "Perak",
      podName: "Kobe",
      etd: isEn ? "Dec 30" : "30 Des",
      eta: isEn ? "Jan 15, 2027" : "15 Jan 2027",
      statusPill: "green",
      statusLabel: isEn ? "Green Channel (NPE)" : "Jalur Hijau (NPE)",
      paymentLabel: "L/C at Sight (Paid)",
      amount: "$31,500.00",
    },
  ], [isEn]);

  const filteredShipments = useMemo(() => {
    if (selectedPort === "all") return allShipments;
    return allShipments.filter((s) => s.polCode === selectedPort);
  }, [allShipments, selectedPort]);

  const totalPages = Math.max(1, Math.ceil(filteredShipments.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedShipments = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return filteredShipments.slice(start, start + PAGE_SIZE);
  }, [filteredShipments, safeCurrentPage]);

  const startRecord = filteredShipments.length === 0 ? 0 : (safeCurrentPage - 1) * PAGE_SIZE + 1;
  const endRecord = Math.min(safeCurrentPage * PAGE_SIZE, filteredShipments.length);

  return (
    <div className="space-home-container">
      {/* ROW 1: 4 Sleek, Text-Light Executive KPI Cards */}
      <div className="space-home-stats-grid-4">
        {/* Card 1: Nilai Kontrak Ekspor */}
        <div className="space-stat-card-v2">
          <div className="space-stat-v2-header">
            <span className="space-stat-v2-title">{isEn ? "Export Contract Value" : "Nilai Kontrak Ekspor"}</span>
            <div className="space-stat-v2-icon blue">
              <Briefcase size={16} />
            </div>
          </div>
          <div className="space-stat-v2-value">
            {formatMoney(totalContract, shipment.currency || "USD")}
          </div>
          <div className="space-stat-v2-foot">
            <span className="space-kpi-badge positive">
              <ArrowUpRight size={13} /> +2.9%
            </span>
            <span className="space-kpi-meta">{isEn ? "FOB Tanjung Priok Port" : "FOB Tanjung Priok"}</span>
          </div>
        </div>

        {/* Card 2: Devisa Ekspor Masuk */}
        <div className="space-stat-card-v2">
          <div className="space-stat-v2-header">
            <span className="space-stat-v2-title">{isEn ? "Export FX Inflow (DHE)" : "Realisasi Devisa (DHE)"}</span>
            <div className="space-stat-v2-icon purple">
              <Landmark size={16} />
            </div>
          </div>
          <div className="space-stat-v2-value">
            {formatMoney(totalReceived, shipment.currency || "USD")}
          </div>
          <div className="space-stat-v2-foot">
            <span className="space-kpi-badge neutral">
              Mandiri
            </span>
            <span className="space-kpi-meta" title={isEn ? "Special DHE Natural Resources Account" : "Rekening Khusus DHE SDA"}>
              {isEn ? "Special DHE SDA Acct" : "Rek. Khusus DHE SDA"}
            </span>
          </div>
        </div>

        {/* Card 3: Kepatuhan DHE SDA */}
        <div className="space-stat-card-v2">
          <div className="space-stat-v2-header">
            <span className="space-stat-v2-title">{isEn ? "Export FX Compliance" : "Kepatuhan DHE SDA"}</span>
            <div className="space-stat-v2-icon mint">
              <ShieldCheck size={16} />
            </div>
          </div>
          <div className="space-stat-v2-value">
            {isEn ? "100% Compliant" : "100% Patuh"}
          </div>
          <div className="space-stat-v2-foot">
            <span className="space-kpi-badge positive">
              <Check size={11} /> PP 36
            </span>
            <span className="space-kpi-meta">{isEn ? "30% Retention · 90 Days" : "Retensi 30% · 90 Hari"}</span>
          </div>
        </div>

        {/* Card 4: Volume & Muatan Kontainer */}
        <div className="space-stat-card-v2">
          <div className="space-stat-v2-header">
            <span className="space-stat-v2-title">{isEn ? "Cargo & Container Load" : "Muatan & Kontainer"}</span>
            <div className="space-stat-v2-icon blue">
              <Package size={16} />
            </div>
          </div>
          <div className="space-stat-v2-value">
            19.2 MT · 1x20'
          </div>
          <div className="space-stat-v2-foot">
            <span className="space-kpi-badge info">
              87.2% CBM
            </span>
            <span className="space-kpi-meta">{isEn ? "320 Bags ICO Coffee" : "320 Karung Kopi ICO"}</span>
          </div>
        </div>
      </div>

      {/* ROW 2: Ocean Freight Tracking (65%) + Market Share & Compliance (35%) */}
      <div className="space-home-middle-grid">
        {/* Left Card: Ocean Freight Tracking */}
        <div className="space-vessel-tracker-card">
          <div className="space-chart-v2-head">
            <div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0F172A" }}>
                {isEn ? "Ocean Freight Vessel Tracking" : "Pelacakan Pengapalan Samudera"}
              </h3>
              <p style={{ margin: "2px 0 0 0", fontSize: 12.5, color: "#64748B" }}>
                {isEn ? "Real-time maritime cargo tracking & customs clearance status" : "Pemantauan rute kargo maritim aktif & status izin kepabeanan"}
              </p>
            </div>
            <button
              type="button"
              className="space-btn-secondary"
              onClick={() => navigate("tracking")}
              title={isEn ? "Open Complete Container Tracking" : "Buka Pelacakan Kontainer Lengkap"}
              style={{ padding: "6px 14px", fontSize: 12 }}
            >
              <Ship size={13} />
              <span>{isEn ? "Vessel Details" : "Detail Kapal"}</span>
            </button>
          </div>

          {/* Premium Maritime Navy Ocean Banner (Preserved Layout: Vessel on Top, ETD/ETA Bottom, Tight Spacing) */}
          <div className="space-vessel-top-banner">
            <div className="space-vessel-info-left">
              <div className="space-vessel-badge-icon">
                <Ship size={20} />
              </div>
              <div>
                <div className="space-vessel-name-title">
                  <span>MV CMA CGM Dignity</span>
                  <span className="space-vessel-voyage-badge">
                    Voyage 024W
                  </span>
                </div>
                <div className="space-vessel-route">
                  <span>Tanjung Priok (IDTPP)</span>
                  <span style={{ color: "#FFFFFF", fontWeight: 700 }}>→</span>
                  <span>Port of Los Angeles (USLAX)</span>
                </div>
              </div>
            </div>

            <div className="space-vessel-etd-eta">
              <div className="space-vessel-etd-item">
                <span>ETD (PRIOK)</span>
                <strong>{isEn ? "Nov 28, 2026" : "28 Nov 2026"}</strong>
              </div>
              <div style={{ color: "rgba(255,255,255,0.35)", fontWeight: 300 }}>|</div>
              <div className="space-vessel-etd-item eta">
                <span>ETA (LOS ANGELES)</span>
                <strong>{isEn ? "Dec 18, 2026" : "18 Des 2026"}</strong>
              </div>
            </div>
          </div>

          {/* 6-Stage Export Milestone Stepper (Rata Tengah / Center-Aligned) */}
          <div className="space-export-stepper">
            <div className="space-export-step-item">
              <div className="space-step-head">
                <div className="space-step-dot done"><Check size={12} strokeWidth={2.8} /></div>
                <div className="space-step-line done" />
              </div>
              <span className="space-step-label">Stuffing</span>
              <span className="space-step-sub">Karawang</span>
            </div>

            <div className="space-export-step-item">
              <div className="space-step-head">
                <div className="space-step-dot done"><Check size={12} strokeWidth={2.8} /></div>
                <div className="space-step-line done" />
              </div>
              <span className="space-step-label">{isEn ? "Quarantine" : "Karantina"}</span>
              <span className="space-step-sub">Phyto OK</span>
            </div>

            <div className="space-export-step-item">
              <div className="space-step-head">
                <div className="space-step-dot done"><Check size={12} strokeWidth={2.8} /></div>
                <div className="space-step-line done" />
              </div>
              <span className="space-step-label">{isEn ? "Customs" : "Bea Cukai"}</span>
              <span className="space-step-sub">{isEn ? "Green Lane" : "Jalur Hijau"}</span>
            </div>

            <div className="space-export-step-item">
              <div className="space-step-head">
                <div className="space-step-dot done"><Check size={12} strokeWidth={2.8} /></div>
                <div className="space-step-line done" />
              </div>
              <span className="space-step-label">Gate-in POL</span>
              <span className="space-step-sub">JICT Priok</span>
            </div>

            <div className="space-export-step-item">
              <div className="space-step-head">
                <div className="space-step-dot active"><Ship size={12} strokeWidth={2.2} /></div>
                <div className="space-step-line" />
              </div>
              <span className="space-step-label active">{isEn ? "Sailing" : "Pelayaran"}</span>
              <span className="space-step-sub active">In Transit</span>
            </div>

            <div className="space-export-step-item">
              <div className="space-step-head">
                <div className="space-step-dot pending">6</div>
              </div>
              <span className="space-step-label pending">{isEn ? "POD (Dest.)" : "POD (Tujuan)"}</span>
              <span className="space-step-sub pending">Los Angeles</span>
            </div>
          </div>

          {/* Active Contract & B/L Summary Strip (Preserved Layout Gambar 1: 2 Baris Kiri, Tombol Kanan, Spasi Atas-Bawah Rapat) */}
          <div
            className="space-vessel-bl-strip"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "10px 18px",
              background: "#F8FAFC",
              borderRadius: 10,
              border: "1px solid #E2E8F0",
              gap: 16,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <div style={{ fontSize: 12.5, lineHeight: 1.3 }}>
                <span style={{ color: "#64748B", fontSize: 12 }}>Bill of Lading: </span>
                <strong style={{ color: "#0F172A", fontFamily: "var(--font-mono, monospace)", fontSize: 12.5, fontWeight: 700 }}>
                  EKL-US2026-0881
                </strong>
              </div>
              <div style={{ fontSize: 12.5, lineHeight: 1.3 }}>
                <span style={{ color: "#64748B", fontSize: 12 }}>{isEn ? "Cargo: " : "Muatan: "}</span>
                <strong style={{ color: "#0F172A", fontSize: 12.5, fontWeight: 600 }}>
                  {isEn ? "Gayo Arabica Coffee (19.2 MT · 1x20' FCL)" : "Kopi Arabika Gayo (19.2 MT · 1x20' FCL)"}
                </strong>
              </div>
            </div>
            <button
              type="button"
              className="space-btn-secondary"
              onClick={() => navigate("documents")}
              title={isEn ? "Open Bill of Lading Document" : "Buka Dokumen Bill of Lading"}
              style={{ padding: "6px 14px", fontSize: 12, flexShrink: 0 }}
            >
              <FileText size={13} />
              <span>{isEn ? "View B/L Doc" : "Lihat B/L Dokumen"}</span>
            </button>
          </div>
        </div>

        {/* Right Column: Market Share & Compliance */}
        <div className="space-home-right-col" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Card 1: Pangsa Pasar Ekspor (Professional Donut Pie Chart) */}
          <div className="space-traffic-card-v2">
            <div className="space-payment-v2-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#0F172A" }}>
                  {isEn ? "Export Market Share" : "Pangsa Pasar Ekspor"}
                </h3>
                <span style={{ fontSize: 12, color: "#64748B", fontWeight: 500 }}>{isEn ? "Shipment Distribution (FOB & CIF)" : "Distribusi Pengapalan (FOB & CIF)"}</span>
              </div>
              <span className="space-kpi-badge neutral">18 TEUs</span>
            </div>

            {/* Circular Donut Pie Chart with Center Metric */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "10px 0 4px 0" }}>
              <svg viewBox="0 0 170 170" width="150" height="150">
                <g transform="rotate(-90 85 85)">
                  {/* Base Track */}
                  <circle cx="85" cy="85" r="58" fill="none" stroke="#F1F5F9" strokeWidth="18" />
                  {/* USA 45% (163.99 of 364.42, 2px gap) */}
                  <circle
                    cx="85"
                    cy="85"
                    r="58"
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth="18"
                    strokeDasharray="161.99 364.42"
                    strokeDashoffset="0"
                  />
                  {/* Eropa 35% (127.55 of 364.42, 2px gap) */}
                  <circle
                    cx="85"
                    cy="85"
                    r="58"
                    fill="none"
                    stroke="#8B5CF6"
                    strokeWidth="18"
                    strokeDasharray="125.55 364.42"
                    strokeDashoffset="-163.99"
                  />
                  {/* Jepang 20% (72.88 of 364.42, 2px gap) */}
                  <circle
                    cx="85"
                    cy="85"
                    r="58"
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="18"
                    strokeDasharray="70.88 364.42"
                    strokeDashoffset="-291.54"
                  />
                </g>
                {/* Center Stat */}
                <text x="85" y="81" textAnchor="middle" style={{ fontSize: "18px", fontWeight: 700, fill: "#0F172A", fontFamily: "inherit" }}>
                  18 TEUs
                </text>
                <text x="85" y="99" textAnchor="middle" style={{ fontSize: "11px", fontWeight: 500, fill: "#64748B", fontFamily: "inherit" }}>
                  {isEn ? "Total Export" : "Total Ekspor"}
                </text>
              </svg>
            </div>

            {/* Structured Market Distribution List */}
            <div style={{ display: "flex", flexDirection: "column", gap: 9, padding: "0 4px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <span style={{ width: 9, height: 9, borderRadius: "50%", background: "#2563EB" }} />
                  <span style={{ color: "#334155", fontWeight: 500 }}>USA (Los Angeles)</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ color: "#64748B", fontSize: 11.5 }}>8 TEUs</span>
                  <strong style={{ color: "#2563EB", fontWeight: 700 }}>45%</strong>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <span style={{ width: 9, height: 9, borderRadius: "50%", background: "#8B5CF6" }} />
                  <span style={{ color: "#334155", fontWeight: 500 }}>{isEn ? "Europe (Rotterdam)" : "Eropa (Rotterdam)"}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ color: "#64748B", fontSize: 11.5 }}>6 TEUs</span>
                  <strong style={{ color: "#8B5CF6", fontWeight: 700 }}>35%</strong>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <span style={{ width: 9, height: 9, borderRadius: "50%", background: "#10B981" }} />
                  <span style={{ color: "#334155", fontWeight: 500 }}>{isEn ? "Japan (Kobe / Tokyo)" : "Jepang (Kobe / Tokyo)"}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ color: "#64748B", fontSize: 11.5 }}>4 TEUs</span>
                  <strong style={{ color: "#10B981", fontWeight: 700 }}>20%</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Dokumen Wajib Ekspor */}
          <div className="space-export-matrix-card">
            <div className="space-matrix-header">
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#0F172A" }}>
                {isEn ? "Mandatory Export Documents" : "Dokumen Wajib Ekspor"}
              </h3>
              <span className="status-pill green">{isEn ? "6/6 Valid" : "6/6 Valid"}</span>
            </div>

            <div className="space-checklist-items">
              <div className="space-check-row">
                <span className="space-check-name">
                  <CheckCircle2 size={15} style={{ color: "#10B981" }} />
                  {isEn ? "PEB & NPE (Customs)" : "PEB & NPE (Kepabeanan)"}
                </span>
                <span className="space-check-status green">{isEn ? "Green Lane" : "Jalur Hijau"}</span>
              </div>

              <div className="space-check-row">
                <span className="space-check-name">
                  <CheckCircle2 size={15} style={{ color: "#10B981" }} />
                  Bill of Lading (B/L)
                </span>
                <span className="space-check-status green">On Board</span>
              </div>

              <div className="space-check-row">
                <span className="space-check-name">
                  <CheckCircle2 size={15} style={{ color: "#10B981" }} />
                  Certificate of Origin (COO)
                </span>
                <span className="space-check-status green">{isEn ? "Ministry of Trade" : "Kemendag"}</span>
              </div>

              <div className="space-check-row">
                <span className="space-check-name">
                  <CheckCircle2 size={15} style={{ color: "#10B981" }} />
                  {isEn ? "Quarantine & Fumigation" : "Karantina & Fumigasi"}
                </span>
                <span className="space-check-status green">{isEn ? "Passed" : "Lolos"}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ROW 3: Manifest Pengapalan Ekspor Aktif Table (Full Width) */}
      <div className="space-invoices-card-v2">
        <div className="space-invoices-v2-head">
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0F172A" }}>
              {isEn ? "Active Export Shipments" : "Pengapalan Ekspor Aktif"}
            </h3>
            <p style={{ margin: "2px 0 0 0", fontSize: 12, color: "#64748B" }}>
              {isEn ? "Active maritime shipment manifests & container customs status" : "Manifest pengapalan maritim aktif & status kepabeanan kontainer"}
            </p>
          </div>
          <div className="space-invoices-v2-actions">
            {/* Single Compact Port Filter Dropdown */}
            <div ref={portDropdownRef} style={{ position: "relative" }}>
              <button
                type="button"
                className="space-port-filter-btn"
                onClick={() => setPortMenuOpen((prev) => !prev)}
                title={isEn ? "Filter Loading Port" : "Filter Pelabuhan Muat"}
              >
                <Filter size={13} style={{ color: selectedPort !== "all" ? "#2563EB" : "#64748B" }} />
                <span>{activePortLabel}</span>
                <ChevronDown
                  size={13}
                  style={{
                    color: "#64748B",
                    transform: portMenuOpen ? "rotate(180deg)" : "none",
                    transition: "transform 0.15s ease",
                  }}
                />
              </button>

              {portMenuOpen && (
                <div className="space-port-dropdown-menu">
                  <div style={{ padding: "6px 8px 4px 8px", fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    {isEn ? "Filter Loading Port" : "Filter Pelabuhan Muat"}
                  </div>
                  {portOptions.map((p) => {
                    const isSelected = selectedPort === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className={`space-port-dropdown-item ${isSelected ? "active" : ""}`}
                        onClick={() => {
                          setSelectedPort(p.id);
                          setCurrentPage(1);
                          setPortMenuOpen(false);
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span>{p.label}</span>
                          {p.id !== "all" && (
                            <span className="space-port-code-tag">
                              {p.code}
                            </span>
                          )}
                        </div>
                        {isSelected && <Check size={13} style={{ color: "#2563EB", flexShrink: 0 }} />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              className="space-btn-secondary"
              onClick={() => navigate("transactions")}
              style={{ padding: "6px 14px", fontSize: 12 }}
            >
              <span>{isEn ? "All Transactions" : "Semua Transaksi"}</span>
              <ChevronRight size={13} />
            </button>
          </div>
        </div>

        <div className="space-invoices-scroll-wrap">
          <table className="space-invoices-table-v2">
            <thead>
              <tr>
                <th style={{ minWidth: 140 }}>{isEn ? "B/L No. & Contract" : "No. B/L & Kontrak"}</th>
                <th style={{ minWidth: 175 }}>{isEn ? "Buyer & Destination" : "Buyer & Destinasi"}</th>
                <th style={{ minWidth: 175 }}>{isEn ? "Commodity & Container" : "Komoditas & Kontainer"}</th>
                <th style={{ minWidth: 150 }}>{isEn ? "Shipping Route" : "Rute Pelayaran"}</th>
                <th style={{ minWidth: 135 }}>{isEn ? "Vessel Schedule" : "Jadwal Kapal"}</th>
                <th style={{ minWidth: 160 }}>{isEn ? "Customs Status" : "Status Kepabeanan"}</th>
                <th style={{ minWidth: 115, textAlign: "right" }}>{isEn ? "Export Value" : "Nilai Ekspor"}</th>
                <th style={{ minWidth: 250, textAlign: "right" }}>{isEn ? "Quick Actions" : "Aksi Cepat"}</th>
              </tr>
            </thead>
            <tbody>
              {paginatedShipments.map((s) => (
                <tr key={s.blNumber}>
                  <td>
                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <span className="space-invoice-code" onClick={() => navigate("documents")} title={isEn ? "View B/L Document" : "Lihat Dokumen B/L"}>
                        {s.blNumber}
                      </span>
                      <span style={{ color: "#64748B", fontSize: 11.5 }}>
                        {s.invNumber}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <span style={{ fontWeight: 600, color: "#0F172A", fontSize: 13, whiteSpace: "nowrap" }} title={s.buyer}>
                        {s.buyer}
                      </span>
                      <span style={{ color: "#64748B", fontSize: 11.5, whiteSpace: "nowrap" }} title={s.buyerLoc}>
                        {s.buyerLoc}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <strong style={{ fontSize: 13, color: "#0F172A", fontWeight: 600, whiteSpace: "nowrap" }} title={s.commodity}>
                        {s.commodity}
                      </strong>
                      <span style={{ fontSize: 11.5, color: "#64748B", whiteSpace: "nowrap" }} title={s.stowage}>
                        {s.stowage}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 600, color: "#0F172A", whiteSpace: "nowrap" }}>
                        {s.polCode} → {s.podCode}
                      </span>
                      <span style={{ fontSize: 11.5, color: "#64748B", whiteSpace: "nowrap" }}>
                        {s.polName} → {s.podName}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 600, color: "#0F172A", whiteSpace: "nowrap" }}>
                        ETD: {s.etd} '26
                      </span>
                      <span style={{ fontSize: 11.5, color: "#64748B", whiteSpace: "nowrap" }}>
                        ETA: {s.eta.replace(" 2026", " '26")}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                      <span className={`space-status-badge ${s.statusPill}`}>
                        <span className="space-status-dot" />
                        {s.statusLabel}
                      </span>
                      <span style={{ fontSize: 11, color: "#64748B", whiteSpace: "nowrap" }}>
                        {s.paymentLabel}
                      </span>
                    </div>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 2, alignItems: "flex-end" }}>
                      <span className="space-table-amount">{s.amount}</span>
                      <span style={{ fontSize: 11, color: "#64748B" }}>{isEn ? "FOB Port" : "FOB Pelabuhan"}</span>
                    </div>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <div style={{ display: "inline-flex", gap: 5, alignItems: "center", justifyContent: "flex-end" }}>
                      <button
                        type="button"
                        className="space-btn-table-ghost"
                        onClick={() => navigate("documents")}
                        title={isEn ? "View Export Documents (PEB, B/L, COO)" : "Lihat Dokumen Ekspor (PEB, B/L, COO)"}
                      >
                        <FileText size={11.5} />
                        <span>{isEn ? "Docs" : "Dokumen"}</span>
                      </button>
                      <button
                        type="button"
                        className="space-btn-table-ghost"
                        onClick={() => navigate("cargo")}
                        title={isEn ? "Cargo & Container Plan" : "Rencana Muatan & Kontainer"}
                      >
                        <Package size={11.5} />
                        <span>{isEn ? "Cargo" : "Muatan"}</span>
                      </button>
                      <button
                        type="button"
                        className="space-btn-table-primary"
                        onClick={() => navigate("tracking")}
                        title={isEn ? "Track Vessel Live Position" : "Lacak Posisi Kapal di Laut"}
                      >
                        <Compass size={11.5} />
                        <span>{isEn ? "Track" : "Lacak"}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Functional Clean Pagination Bar */}
        <div className="space-invoices-pagination">
          <div style={{ fontSize: 12.5, color: "#64748B" }}>
            {isEn ? (
              <>Showing <strong style={{ color: "#0F172A" }}>{startRecord}–{endRecord}</strong> of <strong style={{ color: "#0F172A" }}>{filteredShipments.length}</strong> active shipments</>
            ) : (
              <>Menampilkan <strong style={{ color: "#0F172A" }}>{startRecord}–{endRecord}</strong> dari <strong style={{ color: "#0F172A" }}>{filteredShipments.length}</strong> pengapalan aktif</>
            )}
          </div>
          <div className="space-page-controls">
            <button
              type="button"
              className="space-page-nav-btn"
              disabled={safeCurrentPage === 1}
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
            >
              <ChevronLeft size={13} />
              <span>{isEn ? "Previous" : "Sebelumnya"}</span>
            </button>
            <div className="space-page-numbers">
              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                <button
                  key={pageNum}
                  type="button"
                  className={`space-page-num ${safeCurrentPage === pageNum ? "active" : ""}`}
                  onClick={() => setCurrentPage(pageNum)}
                >
                  {pageNum}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="space-page-nav-btn"
              disabled={safeCurrentPage >= totalPages}
              onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
            >
              <span>{isEn ? "Next" : "Berikutnya"}</span>
              <ChevronRight size={13} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const EXPORT_DESTINATION_COUNTRIES = [
  "United States (USA)",
  "Japan (Jepang)",
  "China (Tiongkok)",
  "Germany (Jerman)",
  "Netherlands (Belanda)",
  "Singapore (Singapura)",
  "Malaysia",
  "United Arab Emirates (UAE)",
  "Saudi Arabia (Arab Saudi)",
  "South Korea (Korea Selatan)",
  "Australia",
  "United Kingdom (UK)",
  "India",
  "Vietnam",
  "Philippines (Filipina)",
  "Thailand",
  "Italy (Italia)",
  "Spain (Spanyol)",
  "France (Prancis)",
  "Canada (Kanada)",
  "Taiwan",
  "Egypt (Mesir)",
  "South Africa (Afrika Selatan)",
  "Turkey (Turki)",
  "Brazil",
  "New Zealand",
];

const EXPORT_PAYMENT_TERMS = [
  "T/T 30% Advance, 70% against Copy B/L (Standar Ekspor)",
  "T/T 50% Advance, 50% Before Shipment",
  "T/T 100% Advance Payment (Full DP di Awal)",
  "L/C at Sight (Irrevocable & Confirmed)",
  "Usance L/C 30 Hari",
  "Usance L/C 60 Hari",
  "CAD (Cash Against Documents / D/P)",
  "D/A 30 Hari (Documents Against Acceptance)",
  "Open Account (O/A) Net 30 Hari",
  "Open Account (O/A) Net 60 Hari",
];

const STANDARD_EXPORT_DOCS = [
  {
    id: "coo",
    label: "e-SKA / Certificate of Origin (COO)",
    issuer: "Kemendag / IPSKA",
    desc: "Form A/D/AK/AJ/E/B untuk keringanan tarif bea masuk di negara tujuan.",
  },
  {
    id: "phyto",
    label: "Phytosanitary Certificate",
    issuer: "Barantin (Karantina)",
    desc: "Wajib komoditas hasil bumi, rempah, kopi, briket arang, & produk nabati.",
  },
  {
    id: "fumigation",
    label: "Fumigation Certificate (ISPM #15)",
    issuer: "Badan Fumigasi / AFAS",
    desc: "Perlakuan hama kemasan kayu & pallet kontainer ekspor.",
  },
  {
    id: "coa",
    label: "Certificate of Analysis (CoA)",
    issuer: "Sucofindo / SGS / Lab",
    desc: "Uji mutu kimia, kadar air, kemurnian, & spesifikasi lab independen.",
  },
  {
    id: "halal",
    label: "Halal Export Certificate",
    issuer: "BPJPH / Kemenag RI",
    desc: "Wajib untuk ekspor makanan, minuman & kosmetik ke Timur Tengah & OIC.",
  },
  {
    id: "health",
    label: "Health Certificate (HC)",
    issuer: "Barantin / KKP / BPOM",
    desc: "Sertifikasi higienitas & keamanan pangan untuk konsumsi manusia.",
  },
  {
    id: "surveyor",
    label: "Laporan Surveyor Ekspor (LS / VPTI)",
    issuer: "Surveyor KSO (Sucofindo)",
    desc: "Verifikasi teknis pra-pengapalan kuantitas & mutu sebelum muat kapal.",
  },
  {
    id: "weight",
    label: "Weight & Quality Certificate",
    issuer: "Otoritas Pelabuhan",
    desc: "Sertifikat timbang resmi berat kotor & bersih saat stuffing kontainer.",
  },
];

export function ReadinessView({
  shipment,
  update,
  navigate,
  flow,
}: {
  shipment: Shipment;
  update: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  navigate: (screen: ScreenId) => void;
  flow: WorkspaceFlow;
}) {
  const { locale } = useLanguage();
  const isEn = locale === "EN";

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const { readiness, readinessScore, setReadiness } = flow;
  const [newCustomDoc, setNewCustomDoc] = useState("");

  const activeSpecialDocs = readiness.specialDocs || ["coo", "phyto"];
  const activeCustomDocs = readiness.customDocs || [];
  const totalMappedDocs = activeSpecialDocs.length + activeCustomDocs.length;

  const toggleSpecialDoc = (docId: string) => {
    const next = activeSpecialDocs.includes(docId)
      ? activeSpecialDocs.filter((id) => id !== docId)
      : [...activeSpecialDocs, docId];
    setReadiness({
      specialDocs: next,
      certReady: next.length > 0 || activeCustomDocs.length > 0,
    });
  };

  const handleAddCustomDoc = (nameToAdd?: string) => {
    const val = (nameToAdd || newCustomDoc).trim();
    if (!val) return;
    if (activeCustomDocs.includes(val)) {
      toast.info(isEn ? `Document "${val}" is already in list.` : `Dokumen "${val}" sudah ada di daftar.`);
      return;
    }
    const next = [...activeCustomDocs, val];
    setReadiness({
      customDocs: next,
      certReady: true,
    });
    setNewCustomDoc("");
    toast.success(isEn ? `Buyer special doc "${val}" added.` : `Dokumen khusus buyer "${val}" berhasil ditambahkan.`);
  };

  const handleRemoveCustomDoc = (val: string) => {
    const next = activeCustomDocs.filter((d) => d !== val);
    setReadiness({
      customDocs: next,
      certReady: activeSpecialDocs.length > 0 || next.length > 0,
    });
    toast.info(isEn ? `Document "${val}" removed.` : `Dokumen "${val}" dihapus.`);
  };

  return (
    <div className="module-stack">
      <section className="panel panel-padding">
        <div className="clean-tabs">
          {[
            [1, isEn ? "1 · Product & HS Code" : "1 · Produk & HS Code"],
            [2, isEn ? "2 · Buyer & Target Market" : "2 · Buyer & Pasar Tujuan"],
            [3, isEn ? "3 · Packaging & Certification" : "3 · Kemasan & Sertifikasi"],
            [4, isEn ? "4 · Readiness Summary" : "4 · Ringkasan Kesiapan"],
          ].map(([num, label]) => (
            <button
              key={num}
              type="button"
              className={step === num ? "active" : ""}
              onClick={() => setStep(num as 1 | 2 | 3 | 4)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="content-grid two-thirds" style={{ marginTop: 16, marginBottom: 0 }}>
          <div>
            {step === 1 && (
              <div className="form-grid two">
                <Field
                  label={isEn ? "Main export product" : "Produk utama yang diekspor"}
                  value={shipment.product}
                  onChange={(v) => update("product", v)}
                />
                <Field
                  label={isEn ? "Reference HS Code" : "HS Code referensi"}
                  value={shipment.hsCode}
                  onChange={(v) => update("hsCode", v)}
                />
                <SelectField
                  label={isEn ? "Sales unit" : "Satuan jual"}
                  value={shipment.unit || "carton"}
                  onChange={(v) => update("unit", v)}
                >
                  <option value="carton">{isEn ? "Carton / Box" : "Carton / Karton (Box)"}</option>
                  <option value="karung">{isEn ? "Bag / Gunny Bag" : "Bag / Karung (Jute / Gunny Bag)"}</option>
                  <option value="kg">Kilogram (KG)</option>
                  <option value="MT">Metric Ton (MT / Ton)</option>
                  <option value="drum">{isEn ? "Drum / Barrel" : "Drum / Barel (Minyak / Cairan)"}</option>
                  <option value="pallet">Pallet (PLT)</option>
                  <option value="pcs">{isEn ? "Pieces (Pcs)" : "Pieces / Buah (Pcs)"}</option>
                  <option value="bale">{isEn ? "Bale" : "Bale / Bal (Tekstil / Tembakau)"}</option>
                  <option value="crate">{isEn ? "Crate / Wooden Box" : "Crate / Peti Kayu"}</option>
                  <option value="liter">Liter (LTR)</option>
                  <option value="set">{isEn ? "Set / Package" : "Set / Paket"}</option>
                  {!["carton", "karung", "kg", "MT", "drum", "pallet", "pcs", "bale", "crate", "liter", "set"].includes(shipment.unit) && shipment.unit && (
                    <option value={shipment.unit}>{shipment.unit}</option>
                  )}
                </SelectField>
                <SelectField
                  label={isEn ? "Team export experience" : "Pengalaman ekspor tim"}
                  value={readiness.experience || "Eksportir Pemula (Pengapalan Perdana)"}
                  onChange={(v) => setReadiness({ experience: v })}
                >
                  <option value="Eksportir Pemula (Pengapalan Perdana)">{isEn ? "First-time Exporter (Maiden Shipment)" : "Eksportir Pemula (Pengapalan Perdana)"}</option>
                  <option value="1–3 Kali Pengapalan (Tahap Rintisan)">{isEn ? "1–3 Shipments (Early Stage)" : "1–3 Kali Pengapalan (Tahap Rintisan)"}</option>
                  <option value="Rutin / Berpengalaman (>3 Kontainer/Tahun)">{isEn ? "Regular / Experienced (>3 Containers/Year)" : "Rutin / Berpengalaman (>3 Kontainer/Tahun)"}</option>
                  <option value="Eksportir Mahir & Terakreditasi (AEO)">{isEn ? "Advanced & AEO Accredited" : "Eksportir Mahir & Terakreditasi (AEO)"}</option>
                  {readiness.experience && ![
                    "Eksportir Pemula (Pengapalan Perdana)",
                    "1–3 Kali Pengapalan (Tahap Rintisan)",
                    "Rutin / Berpengalaman (>3 Kontainer/Tahun)",
                    "Eksportir Mahir & Terakreditasi (AEO)"
                  ].includes(readiness.experience) && (
                    <option value={readiness.experience}>{readiness.experience}</option>
                  )}
                </SelectField>
                <div className="row-actions" style={{ gridColumn: "1 / -1", marginTop: 4 }}>
                  <button type="button" className="ghost-button" onClick={() => navigate("products")}>
                    <Package size={14} /> {isEn ? "Select from Product Catalog" : "Ambil dari Katalog Produk"}
                  </button>
                  <button type="button" className="save-button" onClick={() => setStep(2)}>
                    {isEn ? "Continue to Target Market →" : "Lanjut ke Pasar Tujuan →"}
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="form-grid two">
                <Field
                  label={isEn ? "Buyer company name" : "Nama perusahaan buyer"}
                  value={shipment.buyer}
                  onChange={(v) => update("buyer", v)}
                />
                <SelectField
                  label={isEn ? "Destination country" : "Negara tujuan"}
                  value={shipment.buyerCountry || "United States (USA)"}
                  onChange={(v) => update("buyerCountry", v)}
                >
                  {EXPORT_DESTINATION_COUNTRIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  {shipment.buyerCountry &&
                    !EXPORT_DESTINATION_COUNTRIES.includes(shipment.buyerCountry) && (
                      <option value={shipment.buyerCountry}>{shipment.buyerCountry}</option>
                    )}
                </SelectField>
                <Field
                  label={isEn ? "Destination port / city" : "Pelabuhan / kota tujuan"}
                  value={shipment.destination}
                  onChange={(v) => update("destination", v)}
                />
                <SelectField
                  label={isEn ? "Payment terms" : "Terms pembayaran"}
                  value={shipment.paymentTerms || "T/T 30% Advance, 70% against Copy B/L (Standar Ekspor)"}
                  onChange={(v) => update("paymentTerms", v)}
                >
                  {EXPORT_PAYMENT_TERMS.map((term) => (
                    <option key={term} value={term}>
                      {term}
                    </option>
                  ))}
                  {shipment.paymentTerms &&
                    !EXPORT_PAYMENT_TERMS.includes(shipment.paymentTerms) && (
                      <option value={shipment.paymentTerms}>{shipment.paymentTerms}</option>
                    )}
                </SelectField>
                <div className="row-actions" style={{ gridColumn: "1 / -1", marginTop: 4 }}>
                  <button type="button" className="ghost-button" onClick={() => navigate("partners")}>
                    <UserRound size={14} /> {isEn ? "Choose from Partner Directory" : "Pilih dari Direktori Mitra"}
                  </button>
                  <button type="button" className="save-button" onClick={() => setStep(3)}>
                    {isEn ? "Continue to Packaging & Certification →" : "Lanjut ke Kemasan & Sertifikasi →"}
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="form-grid two">
                <Field
                  label={isEn ? "Standard export packaging" : "Kemasan standar ekspor"}
                  value={shipment.packageType}
                  onChange={(v) => update("packageType", v)}
                />
                <SelectField
                  label={isEn ? "Planned Incoterm" : "Rencana Incoterm"}
                  value={shipment.incoterm}
                  onChange={(v) => update("incoterm", v as Incoterm)}
                >
                  {["EXW", "FCA", "FOB", "CFR", "CIF", "DAP", "DDP"].map((term) => (
                    <option key={term}>{term}</option>
                  ))}
                </SelectField>

                {/* Buyer Special Documents & Standard Certification Module */}
                <div className="special-docs-container">
                  <div className="special-docs-head">
                    <div className="special-docs-title-wrap">
                      <div className="special-docs-icon">
                        <FileCheck2 size={18} />
                      </div>
                      <div>
                        <h4>{isEn ? "Special Documents & Certificates" : "Sertifikasi & Dokumen Khusus"}</h4>
                        <p>
                          {isEn
                            ? "Select required certificates or add custom buyer documents."
                            : "Tandai dokumen wajib atau tambahkan persyaratan khusus buyer."}
                        </p>
                      </div>
                    </div>
                    <StatusPill tone={totalMappedDocs > 0 ? "green" : "amber"}>
                      {totalMappedDocs} {isEn ? "Documents Mapped" : "Dokumen Terpetakan"}
                    </StatusPill>
                  </div>

                  {/* Standard Certificate Grid */}
                  <div className="special-docs-grid">
                    {STANDARD_EXPORT_DOCS.map((doc) => {
                      const isChecked = activeSpecialDocs.includes(doc.id);
                      return (
                        <div
                          key={doc.id}
                          className={`special-doc-card ${isChecked ? "active" : ""}`}
                          onClick={() => toggleSpecialDoc(doc.id)}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {}} // handled by parent div onClick
                          />
                          <div className="special-doc-info">
                            <div className="special-doc-title-row">
                              <span className="special-doc-name">{doc.label}</span>
                              <span className="special-doc-issuer">{doc.issuer}</span>
                            </div>
                            <span className="special-doc-desc">{doc.desc}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Custom Buyer Documents Box */}
                  <div className="custom-docs-box">
                    <div className="custom-docs-title">
                      <ShieldCheck size={15} style={{ color: "#D97706" }} />
                      <span>{isEn ? "Additional Buyer Documents" : "Dokumen Tambahan Buyer"}</span>
                    </div>
                    <div className="custom-doc-input-row">
                      <input
                        type="text"
                        className="custom-doc-input"
                        placeholder={isEn ? "Type custom document name (e.g. Fairtrade, FDA)..." : "Ketik nama dokumen khusus (contoh: Fairtrade, FDA)..."}
                        value={newCustomDoc}
                        onChange={(e) => setNewCustomDoc(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddCustomDoc();
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="custom-doc-add-btn"
                        onClick={() => handleAddCustomDoc()}
                      >
                        <Plus size={14} /> {isEn ? "Add Document" : "Tambah Dokumen"}
                      </button>
                    </div>

                    {/* Active Custom Documents Badges */}
                    {activeCustomDocs.length > 0 && (
                      <div className="custom-docs-tag-list">
                        {activeCustomDocs.map((docName) => (
                          <span key={docName} className="custom-doc-badge-tag">
                            <span className="inline-flex items-center gap-1">
                              <FileText size={11} className="text-slate-500" />
                              <span>{docName}</span>
                            </span>
                            <button
                              type="button"
                              title={isEn ? "Remove this document" : "Hapus dokumen ini"}
                              onClick={() => handleRemoveCustomDoc(docName)}
                            >
                              <X size={12} />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="row-actions" style={{ gridColumn: "1 / -1", marginTop: 4 }}>
                  <button type="button" className="ghost-button" onClick={() => navigate("cargo")}>
                    <Box size={14} /> {isEn ? "Configure 3D Container Dimensions" : "Atur Dimensi Kontainer 3D"}
                  </button>
                  <button type="button" className="save-button" onClick={() => setStep(4)}>
                    {isEn ? `View Readiness Summary (${totalMappedDocs} Docs) →` : `Lihat Ringkasan Kesiapan (${totalMappedDocs} Dokumen) →`}
                  </button>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="module-stack">
                <div className="clean-notice" style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", borderRadius: 10, background: "#EFF6FF", border: "1px solid #BFDBFE" }}>
                  <div style={{ width: 30, height: 30, borderRadius: 8, background: "#DBEAFE", color: "#1D4ED8", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <CheckCircle2 size={16} />
                  </div>
                  <div style={{ fontSize: 13, color: "#1E3A8A", lineHeight: 1.5, flex: 1 }}>
                    {isEn ? (
                      <>All assessment data is automatically synchronized to <b>Pricing Calculator</b>, <b>Export Documents</b>, and <b>Risk Center</b> for transaction {shipment.reference ? (
                        <span style={{ fontWeight: 700, background: "#DBEAFE", color: "#1E40AF", padding: "2px 8px", borderRadius: 6, letterSpacing: 0.2 }}>
                          {shipment.reference}
                        </span>
                      ) : (
                        <b>this active export</b>
                      )}.</>
                    ) : (
                      <>Seluruh data asesmen ini otomatis tersinkronisasi ke modul <b>Kalkulator Harga</b>, <b>Dokumen Ekspor</b>, dan <b>Risk Center</b> untuk transaksi {shipment.reference ? (
                        <span style={{ fontWeight: 700, background: "#DBEAFE", color: "#1E40AF", padding: "2px 8px", borderRadius: 6, letterSpacing: 0.2 }}>
                          {shipment.reference}
                        </span>
                      ) : (
                        <b>ekspor aktif ini</b>
                      )}.</>
                    )}
                  </div>
                </div>

                <div className="panel panel-padding" style={{ background: "#F8FAFC", borderRadius: 12 }}>
                  <span className="eyebrow" style={{ marginBottom: 6 }}>{isEn ? "MAPPED DOCUMENTS & COMPLIANCE SUMMARY" : "RINGKASAN DOKUMEN & KEPATUHAN TERPETAKAN"}</span>
                  <div className="readiness-docs-summary-list">
                    {activeSpecialDocs.map((id) => {
                      const found = STANDARD_EXPORT_DOCS.find((d) => d.id === id);
                      return (
                        <div key={id} className="readiness-doc-item">
                          <span><b>{found?.label || id}</b></span>
                          <StatusPill tone="green">{found?.issuer || (isEn ? "Standard" : "Standar")}</StatusPill>
                        </div>
                      );
                    })}
                    {activeCustomDocs.map((cd) => (
                      <div key={cd} className="readiness-doc-item" style={{ background: "#FEF3C7", borderColor: "#FDE68A" }}>
                        <span><b>{cd}</b></span>
                        <StatusPill tone="amber">{isEn ? "Buyer Request" : "Permintaan Buyer"}</StatusPill>
                      </div>
                    ))}
                    {totalMappedDocs === 0 && (
                      <div style={{ color: "#94A3B8", fontSize: 13, fontStyle: "italic" }}>
                        {isEn ? "No custom documents or certificates marked yet." : "Belum ada dokumen atau sertifikat khusus yang ditandai."}
                      </div>
                    )}
                  </div>
                </div>

                <div className="row-actions">
                  <button type="button" className="save-button" onClick={() => navigate("pricing")}>
                    <Calculator size={14} /> {isEn ? "Continue to Pricing & Order" : "Lanjut Susun Harga & Order"}
                  </button>
                  <button type="button" className="ghost-button" onClick={() => navigate("documents")}>
                    <FileCheck2 size={14} /> {isEn ? "Open Export Documents" : "Buka Dokumen Ekspor"}
                  </button>
                  <button type="button" className="ghost-button" onClick={() => navigate("advisor")}>
                    {isEn ? "Ask AI Advisor" : "Tanya AI Advisor"}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="panel panel-padding subtle-subpanel">
            <span className="eyebrow">{isEn ? "INITIAL READINESS SCORE" : "SKOR KESIAPAN AWAL"}</span>
            <div className="score-headline">
              <strong>{readinessScore}</strong>
              <small>{isEn ? "/ 100 · indicative" : "/ 100 · indikatif"}</small>
            </div>
            <div className="progress-track">
              <i style={{ width: `${readinessScore}%` }} />
            </div>
            <div className="clean-kv">
              <span>{isEn ? "Product & HS Code" : "Produk & HS Code"}</span>
              <StatusPill tone={shipment.product && shipment.hsCode ? "green" : "amber"}>
                {shipment.product && shipment.hsCode ? (isEn ? "Completed" : "Terisi") : (isEn ? "Complete" : "Lengkapi")}
              </StatusPill>
            </div>
            <div className="clean-kv">
              <span>{isEn ? "Buyer & destination" : "Buyer & negara tujuan"}</span>
              <StatusPill tone={shipment.buyerCountry ? "green" : "amber"}>
                {shipment.buyerCountry || (isEn ? "Needs input" : "Perlu isi")}
              </StatusPill>
            </div>
            <div className="clean-kv">
              <span>{isEn ? "COO / certificates mapping" : "Pemetaan COO / sertifikat"}</span>
              <StatusPill tone={totalMappedDocs > 0 ? "green" : "amber"}>
                {totalMappedDocs > 0 ? `${totalMappedDocs} ${isEn ? "Docs Mapped" : "Dokumen Terpetakan"}` : (isEn ? "Not marked" : "Belum ditandai")}
              </StatusPill>
            </div>
          </div>
        </div>
      </section>

      <section className="panel panel-padding">
        <div className="panel-head">
          <div>
            <span className="eyebrow">{isEn ? "LINKED ACTION PLANS" : "RENCANA KERJA TERHUBUNG"}</span>
            <h3>{isEn ? "Follow-up by division" : "Tindak lanjut per divisi"}</h3>
          </div>
        </div>
        <div className="clean-table-wrap">
          <table className="clean-table">
            <thead>
              <tr>
                <th>{isEn ? "Preparation Step" : "Langkah Persiapan"}</th>
                <th>{isEn ? "Division" : "Divisi"}</th>
                <th>Status</th>
                <th>{isEn ? "Action" : "Tindakan"}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <b>{isEn ? `Verify package dimensions & ${shipment.containerType} capacity` : `Verifikasi dimensi koli & kapasitas ${shipment.containerType}`}</b>
                </td>
                <td>{isEn ? "Operations" : "Operasional"}</td>
                <td>
                  <StatusPill tone={shipment.cartonLength > 0 ? "green" : "amber"}>
                    {shipment.cartonLength > 0 ? (isEn ? "Measured" : "Terukur") : (isEn ? "Needs input" : "Perlu isi")}
                  </StatusPill>
                </td>
                <td>
                  <button type="button" className="table-inline-btn" onClick={() => navigate("cargo")}>
                    {isEn ? "Open Cargo →" : "Buka Muatan →"}
                  </button>
                </td>
              </tr>
              <tr>
                <td>
                  <b>{isEn ? `Confirm HS Code ${shipment.hsCode || "—"} with Customs Broker` : `Konfirmasi HS Code ${shipment.hsCode || "—"} dengan PPJK / bea cukai`}</b>
                </td>
                <td>Compliance</td>
                <td>
                  <StatusPill tone={flow.legalChecklist.hsCodeReviewed ? "green" : "amber"}>
                    {flow.legalChecklist.hsCodeReviewed ? (isEn ? "Confirmed" : "Terkonfirmasi") : (isEn ? "Expert verification" : "Verifikasi ahli")}
                  </StatusPill>
                </td>
                <td>
                  <button type="button" className="table-inline-btn" onClick={() => navigate("risk")}>
                    {isEn ? "Open Risk Center →" : "Buka Risk Center →"}
                  </button>
                </td>
              </tr>
              <tr>
                <td>
                  <b>{isEn ? `Calculate ${shipment.incoterm} quotation cost & margin` : `Hitung biaya & margin penawaran ${shipment.incoterm}`}</b>
                </td>
                <td>Sales</td>
                <td>
                  <StatusPill
                    tone={flow.effectiveApprovalStatus === "Tercatat direview" ? "green" : "blue"}
                  >
                    {flow.effectiveApprovalStatus === "Tercatat direview" ? (isEn ? "Recorded in Review" : "Tercatat direview") : flow.effectiveApprovalStatus}
                  </StatusPill>
                </td>
                <td>
                  <button type="button" className="table-inline-btn" onClick={() => navigate("pricing")}>
                    {isEn ? "Open Pricing →" : "Buka Harga →"}
                  </button>
                </td>
              </tr>
              <tr>
                <td>
                  <b>{isEn ? `Issuance of COO & special certificates (${totalMappedDocs} mapped docs)` : `Penerbitan COO & sertifikat khusus buyer (${totalMappedDocs} dokumen terpetakan)`}</b>
                </td>
                <td>{isEn ? "Legal & Quality" : "Legal & Mutu"}</td>
                <td>
                  <StatusPill tone={totalMappedDocs > 0 ? "green" : "amber"}>
                    {totalMappedDocs > 0 ? (isEn ? "Mapped" : "Terpetakan") : (isEn ? "Needs Mapping" : "Perlu Pemetaan")}
                  </StatusPill>
                </td>
                <td>
                  <button type="button" className="table-inline-btn" onClick={() => navigate("documents")}>
                    {isEn ? "Open Export Docs →" : "Buka Dokumen Ekspor →"}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export type TeamMember = {
  id: string;
  name: string;
  email: string;
  role: "pimpinan" | "sales" | "ops" | "finance";
  roleLabel: string;
  department: string;
  authority: string;
  status: "Aktif" | "Undangan Terkirim";
  isOwner?: boolean;
};

const DEFAULT_TEAM_MEMBERS: TeamMember[] = [
  {
    id: "mem-1",
    name: "Muhajirin Fatona",
    email: "muhajirin@indico-export.com",
    role: "pimpinan",
    roleLabel: "Pimpinan / Direktur Eksekutif",
    department: "Direksi & Otorisasi",
    authority: "Otorisasi final penawaran harga, dispensasi margin, & penandatanganan kontrak",
    status: "Aktif",
    isOwner: true,
  },
  {
    id: "mem-2",
    name: "Ahmad Fauzi",
    email: "ahmad.fauzi@indico-export.com",
    role: "sales",
    roleLabel: "Sales & Marketing Ekspor",
    department: "Divisi Penjualan Internasional",
    authority: "Negosiasi buyer luar negeri, input PO / LOI, & pengajuan kalkulasi penawaran",
    status: "Aktif",
  },
  {
    id: "mem-3",
    name: "Siti Rahmawati",
    email: "siti.rahma@indico-export.com",
    role: "ops",
    roleLabel: "Operasional & Dokumen Ekspor",
    department: "Divisi Pengiriman & Kepabeanan",
    authority: "Kelola PEB Bea Cukai, perizinan e-SKA/COO Kemendag, karantina mutu, & kontainer",
    status: "Aktif",
  },
  {
    id: "mem-4",
    name: "Budi Hartono",
    email: "budi.hartono@indico-export.com",
    role: "finance",
    roleLabel: "Keuangan & Akuntansi Ekspor",
    department: "Divisi Finansial & Perbankan",
    authority: "Verifikasi pembayaran DP, validasi pencairan L/C, & pelaporan devisa DHE BI",
    status: "Aktif",
  },
];

type ApprovalQueueItem = {
  id: string;
  reference: string;
  revision: number;
  buyer: string;
  buyerCountry: string;
  destination: string;
  salesPic: string;
  product: string;
  quantity: number;
  unit: string;
  incoterm: string;
  offerValue: number;
  costValue: number;
  currency: string;
  margin: number;
  discount: number;
  paymentTerms: string;
  containerType: string;
  approvalStatus: string;
  tone: "green" | "amber" | "red" | "blue" | "gray";
  isCurrent: boolean;
  isCloud: boolean;
  shipmentData?: Shipment;
};

export function ApprovalsView({
  shipment,
  pricing,
  navigate,
  flow,
  user,
  shipmentsList = [],
  activeShipmentId,
  loadShipment,
  loadCustomShipment,
}: {
  shipment: Shipment;
  pricing: Pricing;
  navigate: (screen: ScreenId) => void;
  flow: WorkspaceFlow;
  user?: {
    id?: number;
    name?: string | null;
    email?: string | null;
    companyName?: string | null;
    role?: string | null;
  } | null;
  shipmentsList?: ShipmentListItem[];
  activeShipmentId?: string | null;
  loadShipment?: (id: string) => Promise<void>;
  loadCustomShipment?: (custom: Shipment, id?: string | null) => void;
}) {
  const [activeTab, setActiveTab] = useState<"approvals" | "team" | "matrix">("approvals");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "APPROVED">("ALL");
  const [reviewModalItem, setReviewModalItem] = useState<ApprovalQueueItem | null>(null);
  const [comment, setComment] = useState("");

  // State Tim Workspace (Enterprise RBAC)
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(() => {
    try {
      const saved = localStorage.getItem("eksporflow_team_members_v1");
      if (saved) return JSON.parse(saved) as TeamMember[];
    } catch {}
    return DEFAULT_TEAM_MEMBERS;
  });

  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [newMemberRole, setNewMemberRole] = useState<"pimpinan" | "sales" | "ops" | "finance">("sales");

  // Ambil transaksi lokal
  const [localList] = useState<LocalShipmentRecord[]>(() => {
    try {
      const saved = localStorage.getItem("eksporflow_local_shipments_v1");
      return saved ? (JSON.parse(saved) as LocalShipmentRecord[]) : [];
    } catch {
      return [];
    }
  });

  // Susun antrian penawaran secara bersih dan konsisten
  const queueItems = useMemo(() => {
    const list: ApprovalQueueItem[] = [];

    // 1. Order yang sedang aktif saat ini
    const currentRef = shipment.reference?.trim() || shipment.poNumber?.trim() || "PO-DRAFT-01";
    const currentBuyer = shipment.buyer?.trim() || "Mitra Pembeli Internasional";
    const currentSales = user?.name?.trim() || "Muhajirin Fatona (Sales)";

    list.push({
      id: activeShipmentId || "current-active",
      reference: currentRef,
      revision: shipment.documentRevision || 1,
      buyer: currentBuyer,
      buyerCountry: shipment.buyerCountry?.trim() || "Uni Emirat Arab",
      destination: shipment.destination?.trim() || "Jebel Ali Port",
      salesPic: currentSales,
      product: shipment.product?.trim() || "Biji Kopi Robusta Grade 1",
      quantity: shipment.quantity || 20,
      unit: shipment.unit || "MT",
      incoterm: shipment.incoterm || "FOB",
      offerValue: pricing.active.offer > 0 ? pricing.active.offer : 84000,
      costValue: pricing.active.cost > 0 ? pricing.active.cost : 68880,
      currency: shipment.currency || "USD",
      margin: shipment.margin || 18,
      discount: shipment.discount || 0,
      paymentTerms: shipment.paymentTerms || "T/T 30% DP, 70% against B/L",
      containerType: shipment.containerType || "20ft FCL",
      approvalStatus: flow.effectiveApprovalStatus,
      tone:
        flow.effectiveApprovalStatus === "Tercatat direview"
          ? "green"
          : flow.effectiveApprovalStatus === "Revisi diminta"
            ? "red"
            : "amber",
      isCurrent: true,
      isCloud: Boolean(activeShipmentId),
      shipmentData: shipment,
    });

    // 2. Order dari database cloud
    for (const s of shipmentsList) {
      if (s.id === activeShipmentId) continue;
      if (!s.reference || s.reference === "Transaksi Ekspor" || s.reference.startsWith("EXP-2026-")) continue;

      list.push({
        id: s.id,
        reference: s.reference,
        revision: 1,
        buyer: s.buyer?.trim() || "Tokyo Global Foods Co., Ltd.",
        buyerCountry: s.buyerCountry?.trim() || "Jepang",
        destination: "Port of Tokyo",
        salesPic: "Ahmad Fauzi (Sales)",
        product: s.product?.trim() || "Briket Arang Kelapa Premium",
        quantity: s.quantity || 25,
        unit: s.unit || "MT",
        incoterm: s.incoterm || "CIF",
        offerValue: 62500,
        costValue: 48750,
        currency: "USD",
        margin: 22,
        discount: 500,
        paymentTerms: "Irrevocable At Sight L/C",
        containerType: "40ft HC",
        approvalStatus: s.status === "Confirmed" ? "Tercatat direview" : "Menunggu review",
        tone: s.status === "Confirmed" ? "green" : "amber",
        isCurrent: false,
        isCloud: true,
      });
    }

    // 3. Order dari draft lokal
    for (const loc of localList) {
      if (!loc.reference || loc.reference === "Transaksi Ekspor") continue;
      const already = list.some(
        (item) => item.reference.toLowerCase() === loc.reference.toLowerCase() || item.id === loc.id
      );
      if (!already) {
        list.push({
          id: loc.id,
          reference: loc.reference,
          revision: loc.shipment?.documentRevision || 1,
          buyer: loc.buyer || "Al Barakah Foodstuff LLC",
          buyerCountry: loc.buyerCountry || "Uni Emirat Arab",
          destination: loc.shipment?.destination || "Port of Jebel Ali",
          salesPic: "Muhajirin Fatona (Sales)",
          product: loc.product || "Biji Kopi Robusta",
          quantity: loc.quantity || 20,
          unit: loc.unit || "MT",
          incoterm: loc.incoterm || "FOB",
          offerValue: 84000,
          costValue: 68880,
          currency: loc.shipment?.currency || "USD",
          margin: loc.shipment?.margin || 18,
          discount: loc.shipment?.discount || 0,
          paymentTerms: loc.shipment?.paymentTerms || "T/T 30% DP",
          containerType: loc.shipment?.containerType || "20ft FCL",
          approvalStatus: loc.status === "Confirmed" ? "Tercatat direview" : "Menunggu review",
          tone: loc.status === "Confirmed" ? "green" : "amber",
          isCurrent: false,
          isCloud: false,
          shipmentData: loc.shipment,
        });
      }
    }

    // 4. Jika hanya ada 1 draft, tampilkan 2 contoh transaksi korporasi (Buyer A vs Buyer B)
    if (list.length <= 1) {
      list.push({
        id: "corp-order-a",
        reference: "ABF-PO-2026-089",
        revision: 1,
        buyer: "For Al Barakah Foodstuff Trading LLC",
        buyerCountry: "Uni Emirat Arab",
        destination: "Port of Jebel Ali, Dubai",
        salesPic: "Muhajirin Fatona (Sales)",
        product: "Biji Kopi Robusta Grade 1",
        quantity: 20,
        unit: "MT",
        incoterm: "FOB",
        offerValue: 84000,
        costValue: 68880,
        currency: "USD",
        margin: 18,
        discount: 0,
        paymentTerms: "T/T 30% DP, 70% against B/L",
        containerType: "20ft FCL",
        approvalStatus: "Menunggu review",
        tone: "amber",
        isCurrent: false,
        isCloud: false,
        shipmentData: {
          ...shipment,
          reference: "ABF-PO-2026-089",
          poNumber: "ABF-PO-2026-089",
          buyer: "For Al Barakah Foodstuff Trading LLC",
          buyerCountry: "Uni Emirat Arab",
          destination: "Port of Jebel Ali, Dubai",
          product: "Biji Kopi Robusta Grade 1",
          hsCode: "0901.11",
          quantity: 20,
          unit: "MT",
          unitPrice: 4200,
          incoterm: "FOB",
          namedPlace: "Tanjung Priok, Jakarta",
          margin: 18,
          discount: 0,
          shipmentStatus: "Draft",
          paymentTerms: "T/T 30% DP, 70% against B/L",
        },
      });

      list.push({
        id: "corp-order-b",
        reference: "SNF-PO-2026-114",
        revision: 2,
        buyer: "Tokyo Global Foods Co., Ltd.",
        buyerCountry: "Jepang",
        destination: "Port of Tokyo",
        salesPic: "Ahmad Fauzi (Sales)",
        product: "Briket Arang Kelapa Premium",
        quantity: 25,
        unit: "MT",
        incoterm: "CIF",
        offerValue: 62500,
        costValue: 48750,
        currency: "USD",
        margin: 22,
        discount: 500,
        paymentTerms: "Irrevocable At Sight L/C",
        containerType: "40ft HC",
        approvalStatus: "Tercatat direview",
        tone: "green",
        isCurrent: false,
        isCloud: false,
        shipmentData: {
          ...shipment,
          reference: "SNF-PO-2026-114",
          poNumber: "SNF-PO-2026-114",
          buyer: "Tokyo Global Foods Co., Ltd.",
          buyerCountry: "Jepang",
          destination: "Port of Tokyo",
          product: "Briket Arang Kelapa Premium",
          hsCode: "4402.90",
          quantity: 25,
          unit: "MT",
          unitPrice: 2500,
          incoterm: "CIF",
          namedPlace: "Port of Tokyo",
          margin: 22,
          discount: 500,
          shipmentStatus: "Confirmed",
          paymentTerms: "Irrevocable At Sight L/C",
        },
      });
    }

    return list;
  }, [
    shipment,
    pricing.active.offer,
    pricing.active.cost,
    flow.effectiveApprovalStatus,
    shipmentsList,
    localList,
    activeShipmentId,
    user?.name,
  ]);

  // Filter pencarian dan tab status
  const filteredQueue = useMemo(() => {
    return queueItems.filter((item) => {
      if (statusFilter === "PENDING" && item.approvalStatus === "Tercatat direview") return false;
      if (statusFilter === "APPROVED" && item.approvalStatus !== "Tercatat direview") return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        item.reference.toLowerCase().includes(q) ||
        item.buyer.toLowerCase().includes(q) ||
        item.buyerCountry.toLowerCase().includes(q) ||
        item.salesPic.toLowerCase().includes(q) ||
        item.product.toLowerCase().includes(q)
      );
    });
  }, [queueItems, statusFilter, searchQuery]);

  const pendingCount = queueItems.filter((q) => q.approvalStatus !== "Tercatat direview").length;
  const approvedCount = queueItems.filter((q) => q.approvalStatus === "Tercatat direview").length;
  const totalOfferValue = queueItems.reduce((acc, curr) => acc + curr.offerValue, 0);

  const handleOpenReviewModal = async (item: ApprovalQueueItem) => {
    setReviewModalItem(item);
    setComment(flow.approval.comment || "");

    // Muat ke workspace aktif bila berbeda
    if (!item.isCurrent) {
      if (item.isCloud && loadShipment) {
        await loadShipment(item.id);
      } else if (item.shipmentData && loadCustomShipment) {
        loadCustomShipment(item.shipmentData, item.id);
      }
    }
  };

  const handleDecision = (next: "Revisi diminta" | "Tercatat direview") => {
    if (next === "Revisi diminta" && !comment.trim()) {
      toast.error("Catatan reviewer wajib diisi saat meminta revisi.");
      return;
    }
    flow.recordApprovalDecision(next, comment.trim());
    toast.success(`Keputusan Otorisasi Tercatat: ${next}`, {
      description: `Status telah disinkronkan ke Dokumen Ekspor & Kalkulator Harga.`,
    });
    setReviewModalItem(null);
  };

  const handleAddTeamMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim() || !newMemberEmail.trim()) {
      toast.error("Nama dan email anggota tim wajib diisi.");
      return;
    }

    const roleConfig = {
      pimpinan: {
        roleLabel: "Pimpinan / Approver",
        department: "Direksi & Otorisasi",
        authority: "Otorisasi final penawaran, dispensasi margin, & penandatanganan kontrak",
      },
      sales: {
        roleLabel: "Sales & Marketing Ekspor",
        department: "Divisi Penjualan Internasional",
        authority: "Negosiasi buyer luar negeri, input PO, & pengajuan harga",
      },
      ops: {
        roleLabel: "Operasional & Dokumen Ekspor",
        department: "Divisi Pengiriman & Kepabeanan",
        authority: "Kelola PEB Bea Cukai, sertifikat e-SKA Kemendag, & kontainer",
      },
      finance: {
        roleLabel: "Keuangan & Akuntansi",
        department: "Divisi Finansial & Perbankan",
        authority: "Verifikasi pembayaran DP, pencairan L/C, & pelaporan devisa DHE BI",
      },
    }[newMemberRole];

    const newMember: TeamMember = {
      id: `mem-${Date.now()}`,
      name: newMemberName.trim(),
      email: newMemberEmail.trim(),
      role: newMemberRole,
      roleLabel: roleConfig.roleLabel,
      department: roleConfig.department,
      authority: roleConfig.authority,
      status: "Undangan Terkirim",
    };

    const updated = [...teamMembers, newMember];
    setTeamMembers(updated);
    try {
      localStorage.setItem("eksporflow_team_members_v1", JSON.stringify(updated));
    } catch {}

    toast.success(`Undangan tim berhasil dikirim!`, {
      description: `Undangan peran ${roleConfig.roleLabel} dikirimkan ke ${newMemberEmail}.`,
    });

    setNewMemberName("");
    setNewMemberEmail("");
    setIsInviteModalOpen(false);
  };

  const handleRemoveMember = (id: string, name: string) => {
    if (id === "mem-1") {
      toast.error("Akun utama workspace (Owner) tidak dapat dihapus.");
      return;
    }
    const confirmed = window.confirm(`Apakah Anda yakin ingin menonaktifkan akses tim untuk ${name}?`);
    if (!confirmed) return;

    const filtered = teamMembers.filter((m) => m.id !== id);
    setTeamMembers(filtered);
    try {
      localStorage.setItem("eksporflow_team_members_v1", JSON.stringify(filtered));
    } catch {}
    toast.success(`Akses tim untuk ${name} telah dinonaktifkan.`);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* 1. 3 TOP KPI METRIC CARDS (SERASI DENGAN DASHBOARD & PESANAN EKSPOR) */}
      {activeTab === "approvals" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: 14,
          }}
        >
          <div
            style={{
              background: "#ffffff",
              border: "1px solid #dce6f2",
              borderRadius: 12,
              padding: "14px 16px",
              boxShadow: "inset 0 3px 0 0 #f59e0b, 0 2px 8px -2px rgba(15,41,66,0.06)",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              gap: 6,
              cursor: "default",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span style={{ fontSize: 12.5, color: "#64748b", fontWeight: 500, letterSpacing: "-0.01em" }}>
                Menunggu Otorisasi Direksi
              </span>
              <span
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 7,
                  background: "#fffbeb",
                  border: "1px solid #fde68a",
                  color: "#d97706",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <ClipboardCheck size={14} />
              </span>
            </div>
            <div
              style={{
                fontSize: 21,
                fontWeight: 700,
                color: "#0f172a",
                letterSpacing: "-0.025em",
                fontVariantNumeric: "tabular-nums",
                lineHeight: 1.2,
              }}
            >
              {pendingCount} Penawaran
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "#64748b" }}>
              <span
                style={{
                  background: "#fffbeb",
                  color: "#b45309",
                  border: "1px solid #fde68a",
                  padding: "1.5px 6px",
                  borderRadius: 5,
                  fontWeight: 600,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {formatMoney(totalOfferValue, "USD")}
              </span>
              <span>Nilai akumulasi</span>
            </div>
          </div>

          <div
            style={{
              background: "#ffffff",
              border: "1px solid #dce6f2",
              borderRadius: 12,
              padding: "14px 16px",
              boxShadow: "inset 0 3px 0 0 #10b981, 0 2px 8px -2px rgba(15,41,66,0.06)",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              gap: 6,
              cursor: "default",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span style={{ fontSize: 12.5, color: "#64748b", fontWeight: 500, letterSpacing: "-0.01em" }}>
                Rata-rata Margin Penawaran
              </span>
              <span
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 7,
                  background: "#ecfdf5",
                  border: "1px solid #a7f3d0",
                  color: "#059669",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <TrendingUp size={14} />
              </span>
            </div>
            <div
              style={{
                fontSize: 21,
                fontWeight: 700,
                color: "#0f172a",
                letterSpacing: "-0.025em",
                fontVariantNumeric: "tabular-nums",
                lineHeight: 1.2,
              }}
            >
              18.3%
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "#64748b" }}>
              <span
                style={{
                  background: "#f1f5f9",
                  color: "#475569",
                  border: "1px solid #dce6f2",
                  padding: "1.5px 6px",
                  borderRadius: 5,
                  fontWeight: 600,
                }}
              >
                Min. 20%
              </span>
              <span>Target ambang standar</span>
            </div>
          </div>

          <div
            style={{
              background: "#ffffff",
              border: "1px solid #dce6f2",
              borderRadius: 12,
              padding: "14px 16px",
              boxShadow: "inset 0 3px 0 0 #0d9488, 0 2px 8px -2px rgba(15,41,66,0.06)",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              gap: 6,
              cursor: "default",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span style={{ fontSize: 12.5, color: "#64748b", fontWeight: 500, letterSpacing: "-0.01em" }}>
                Kepatuhan Sanksi Dagang
              </span>
              <span
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 7,
                  background: "#f0fdfa",
                  border: "1px solid #99f6e4",
                  color: "#0f766e",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <ShieldCheck size={14} />
              </span>
            </div>
            <div
              style={{
                fontSize: 21,
                fontWeight: 700,
                color: "#0f172a",
                letterSpacing: "-0.025em",
                fontVariantNumeric: "tabular-nums",
                lineHeight: 1.2,
              }}
            >
              100% Lolos
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "#64748b" }}>
              <span
                style={{
                  background: "#f0fdfa",
                  color: "#0f766e",
                  border: "1px solid #99f6e4",
                  padding: "1.5px 6px",
                  borderRadius: 5,
                  fontWeight: 600,
                }}
              >
                Terverifikasi
              </span>
              <span>AI Sanctions Screening</span>
            </div>
          </div>
        </div>
      )}

      {/* 2. CLEAN SUBNAVIGATION TABS BAR (IDENTIK DENGAN PESANAN EKSPOR) */}
      <div className="space-tabs-pills">
        <button
          type="button"
          className={`space-tab-pill ${activeTab === "approvals" ? "active" : ""}`}
          onClick={() => setActiveTab("approvals")}
        >
          <ClipboardCheck size={14} />
          <span>Antrian Otorisasi</span>
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: "1px 6px",
              borderRadius: 99,
              background: activeTab === "approvals" ? "rgba(255,255,255,0.22)" : "#dce6f2",
              color: activeTab === "approvals" ? "#ffffff" : "#475569",
            }}
          >
            {queueItems.length}
          </span>
        </button>
        <button
          type="button"
          className={`space-tab-pill ${activeTab === "team" ? "active" : ""}`}
          onClick={() => setActiveTab("team")}
        >
          <Users size={14} />
          <span>Kelola Tim &amp; Role RBAC</span>
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: "1px 6px",
              borderRadius: 99,
              background: activeTab === "team" ? "rgba(255,255,255,0.22)" : "#dce6f2",
              color: activeTab === "team" ? "#ffffff" : "#475569",
            }}
          >
            {teamMembers.length}
          </span>
        </button>
        <button
          type="button"
          className={`space-tab-pill ${activeTab === "matrix" ? "active" : ""}`}
          onClick={() => setActiveTab("matrix")}
        >
          <ShieldCheck size={14} />
          <span>Matriks Batas Wewenang (SoD)</span>
        </button>
      </div>

      {/* TAB 1: ANTRIAN PERSETUJUAN PENAWARAN (1 KARTU TERPADU: FILTER + TABEL + FOOTER) */}
      {activeTab === "approvals" && (
        <div className="space-card-table-container" style={{ marginBottom: 48 }}>
          {/* Integrated Filter & Search Header inside Table Card */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 10,
              padding: "12px 14px",
              background: "#ffffff",
              borderBottom: "1px solid #dce6f2",
            }}
          >
            {/* Filter Chips */}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {[
                { key: "ALL" as const, label: "Semua", count: queueItems.length },
                { key: "PENDING" as const, label: "Menunggu Otorisasi", count: pendingCount },
                { key: "APPROVED" as const, label: "Telah Disetujui", count: approvedCount },
              ].map((flt) => {
                const active = statusFilter === flt.key;
                return (
                  <button
                    key={flt.key}
                    type="button"
                    onClick={() => setStatusFilter(flt.key)}
                    style={{
                      padding: "5px 11px",
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: active ? 600 : 500,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      border: active ? "1px solid #1d4ed8" : "1px solid #dce6f2",
                      background: active ? "#1d4ed8" : "#f5f8fd",
                      color: active ? "#ffffff" : "#475569",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <span>{flt.label}</span>
                    <span
                      style={{
                        padding: "1px 5px",
                        borderRadius: 99,
                        fontSize: 10.5,
                        fontWeight: 600,
                        background: active ? "rgba(255,255,255,0.22)" : "#e2e8f0",
                        color: active ? "#ffffff" : "#475569",
                      }}
                    >
                      {flt.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Input Cari */}
            <div style={{ position: "relative", width: 250 }}>
              <Search
                size={14}
                style={{
                  position: "absolute",
                  left: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#94a3b8",
                }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari PO, buyer, negara..."
                style={{
                  width: "100%",
                  padding: "6px 10px 6px 32px",
                  borderRadius: 8,
                  border: "1px solid #d4dfee",
                  fontSize: 12.5,
                  color: "#0f172a",
                  outline: "none",
                }}
              />
            </div>
          </div>

          <div className="space-table-wrap">
            <table
              className="space-table crm-orders-table"
              style={{ width: "100%", minWidth: 840, tableLayout: "fixed" }}
            >
              <colgroup>
                <col style={{ width: "16%" }} />
                <col style={{ width: "22%" }} />
                <col style={{ width: "14%" }} />
                <col style={{ width: "17%" }} />
                <col style={{ width: "13%" }} />
                <col style={{ width: "8%" }} />
                <col style={{ width: "10%" }} />
              </colgroup>
              <thead>
                <tr>
                  <th style={{ textAlign: "left" }}>No. PO</th>
                  <th style={{ textAlign: "left" }}>Buyer &amp; Tujuan</th>
                  <th style={{ textAlign: "left" }}>Pemohon</th>
                  <th style={{ textAlign: "left" }}>Komoditas</th>
                  <th style={{ textAlign: "left" }}>Nilai</th>
                  <th style={{ textAlign: "center" }}>Margin</th>
                  <th style={{ textAlign: "right" }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredQueue.map((item) => {
                  const cleanSalesPic = item.salesPic.replace(/\s*\(Sales\)\s*/i, "").trim();
                  return (
                    <tr
                      key={item.id}
                      style={{
                        background: item.isCurrent ? "rgba(13, 148, 136, 0.03)" : undefined,
                      }}
                    >
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}>
                            <strong
                              title={item.reference}
                              style={{
                                fontSize: 12.5,
                                color: "#0f172a",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                minWidth: 0,
                              }}
                            >
                              {item.reference}
                            </strong>
                            <span
                              style={{
                                fontSize: 10,
                                color: "#475569",
                                background: "#f1f5f9",
                                border: "1px solid #dce6f2",
                                padding: "1px 5px",
                                borderRadius: 4,
                                fontWeight: 600,
                                flexShrink: 0,
                                cursor: "default",
                              }}
                            >
                              R{item.revision}
                            </span>
                          </div>
                          {item.isCurrent ? (
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                width: "fit-content",
                                fontSize: 10.5,
                                fontWeight: 600,
                                color: "#0f766e",
                                background: "#f0fdfa",
                                border: "1px solid #99f6e4",
                                padding: "1px 6px",
                                borderRadius: 4,
                                lineHeight: 1.25,
                                cursor: "default",
                              }}
                            >
                              <span style={{ width: 5, height: 5, borderRadius: "50%", background: "#0d9488" }} />
                              Aktif
                            </span>
                          ) : (
                            <span style={{ fontSize: 11, color: "#64748b", whiteSpace: "nowrap" }}>
                              {item.approvalStatus === "Tercatat direview" ? "Disetujui" : "Menunggu"}
                            </span>
                          )}
                        </div>
                      </td>

                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                          <strong
                            title={item.buyer}
                            style={{
                              fontSize: 13,
                              color: "#0f172a",
                              fontWeight: 600,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {item.buyer}
                          </strong>
                          <span
                            title={`${item.buyerCountry} · ${item.destination}`}
                            style={{
                              fontSize: 11.5,
                              color: "#64748b",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {item.buyerCountry} · {item.destination}
                          </span>
                        </div>
                      </td>

                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                          <span
                            title={cleanSalesPic}
                            style={{
                              fontSize: 12.5,
                              fontWeight: 600,
                              color: "#1e293b",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {cleanSalesPic}
                          </span>
                          <span style={{ fontSize: 11, color: "#64748b", whiteSpace: "nowrap" }}>
                            Sales PIC
                          </span>
                        </div>
                      </td>

                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                          <span
                            title={item.product}
                            style={{
                              fontSize: 12.5,
                              color: "#0f172a",
                              fontWeight: 500,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {item.product}
                          </span>
                          <span
                            style={{
                              fontSize: 11.5,
                              color: "#64748b",
                              fontVariantNumeric: "tabular-nums",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {formatNumber(item.quantity)} {item.unit}
                          </span>
                        </div>
                      </td>

                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 3, alignItems: "flex-start", minWidth: 0 }}>
                          <strong
                            style={{
                              fontSize: 13,
                              color: "#0f172a",
                              fontVariantNumeric: "tabular-nums",
                              whiteSpace: "nowrap",
                              maxWidth: "100%",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {formatMoney(item.offerValue, item.currency)}
                          </strong>
                          <span
                            style={{
                              fontSize: 10.5,
                              color: "#475569",
                              background: "#f1f5f9",
                              border: "1px solid #dce6f2",
                              padding: "0.5px 6px",
                              borderRadius: 4,
                              fontWeight: 600,
                              cursor: "default",
                            }}
                          >
                            {item.incoterm}
                          </span>
                        </div>
                      </td>

                      <td style={{ textAlign: "center" }}>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "2px 7px",
                            borderRadius: 5,
                            fontSize: 11.5,
                            fontWeight: 600,
                            fontVariantNumeric: "tabular-nums",
                            background: item.margin < 20 ? "#fffbeb" : "#ecfdf5",
                            border: item.margin < 20 ? "1px solid #fde68a" : "1px solid #a7f3d0",
                            color: item.margin < 20 ? "#b45309" : "#047857",
                            cursor: "default",
                          }}
                        >
                          {item.margin}%
                        </span>
                      </td>

                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <button
                          type="button"
                          onClick={() => handleOpenReviewModal(item)}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            background:
                              item.approvalStatus === "Tercatat direview" ? "#eff6ff" : "#1d4ed8",
                            border:
                              item.approvalStatus === "Tercatat direview"
                                ? "1px solid #93c5fd"
                                : "1px solid #1d4ed8",
                            color:
                              item.approvalStatus === "Tercatat direview" ? "#1d4ed8" : "#ffffff",
                            padding: "5px 10px",
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                          }}
                        >
                          <span>{item.approvalStatus === "Tercatat direview" ? "Detail" : "Tinjau"}</span>
                          <ArrowRight size={11} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "10px 14px",
              background: "#ffffff",
              borderTop: "1px solid #e2e8f0",
              fontSize: 12,
              color: "#64748b",
            }}
          >
            <span>
              Menampilkan <b style={{ color: "#0f172a" }}>{filteredQueue.length}</b> dari{" "}
              <b style={{ color: "#0f172a" }}>{queueItems.length}</b> antrian otorisasi
            </span>
          </div>
        </div>
      )}

      {/* TAB 2: KELOLA TIM & ROLE RBAC */}
      {activeTab === "team" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16, paddingBottom: 48 }}>
          {/* 4 Kartu Divisi Ringkas & Seragam */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12 }}>
            {[
              {
                title: "Pimpinan / Direktur",
                desc: "Otorisasi harga, margin & kontrak",
                tag: "Approver",
                accent: "#0d9488",
                bg: "#f0fdfa",
                border: "#99f6e4",
                color: "#0f766e",
                icon: <UserCheck size={14} />,
              },
              {
                title: "Sales & Marketing",
                desc: "Negosiasi buyer & input PO",
                tag: "Requester",
                accent: "#10b981",
                bg: "#ecfdf5",
                border: "#a7f3d0",
                color: "#047857",
                icon: <Briefcase size={14} />,
              },
              {
                title: "Operasional",
                desc: "PEB, e-SKA/COO & kontainer",
                tag: "Shipping",
                accent: "#f59e0b",
                bg: "#fffbeb",
                border: "#fde68a",
                color: "#b45309",
                icon: <Box size={14} />,
              },
              {
                title: "Keuangan",
                desc: "Mutasi DP, L/C & devisa DHE",
                tag: "Treasury",
                accent: "#475569",
                bg: "#f1f5f9",
                border: "#dce6f2",
                color: "#334155",
                icon: <CreditCard size={14} />,
              },
            ].map((role) => (
              <div
                key={role.title}
                style={{
                  background: "#ffffff",
                  border: "1px solid #dce6f2",
                  borderRadius: 12,
                  padding: "13px 14px",
                  boxShadow: `inset 0 3px 0 0 ${role.accent}, 0 2px 8px -2px rgba(15,41,66,0.06)`,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: 10,
                  cursor: "default",
                  overflow: "hidden",
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <b style={{ fontSize: 13, color: "#0f172a", lineHeight: 1.25 }}>{role.title}</b>
                    <span
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 7,
                        background: role.bg,
                        border: `1px solid ${role.border}`,
                        color: role.color,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {role.icon}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: "#64748b", lineHeight: 1.4 }}>{role.desc}</div>
                </div>
                <div>
                  <span
                    style={{
                      display: "inline-block",
                      fontSize: 11,
                      fontWeight: 600,
                      color: role.color,
                      background: role.bg,
                      border: `1px solid ${role.border}`,
                      padding: "2px 8px",
                      borderRadius: 5,
                      cursor: "default",
                    }}
                  >
                    {role.tag}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Kartu Tabel Anggota Tim Terpadu */}
          <div className="space-card-table-container">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
                padding: "12px 16px",
                background: "#ffffff",
                borderBottom: "1px solid #dce6f2",
              }}
            >
              <b style={{ fontSize: 14, color: "#0f172a" }}>
                Anggota Tim ({teamMembers.length})
              </b>
              <button
                type="button"
                className="btn-primary"
                style={{ padding: "6px 12px", fontSize: 12 }}
                onClick={() => setIsInviteModalOpen(true)}
              >
                <UserPlus size={14} /> Tambah Anggota
              </button>
            </div>

            <div className="space-table-wrap">
              <table
                className="space-table crm-orders-table"
                style={{ width: "100%", minWidth: 780, tableLayout: "fixed" }}
              >
                <colgroup>
                  <col style={{ width: "26%" }} />
                  <col style={{ width: "22%" }} />
                  <col style={{ width: "33%" }} />
                  <col style={{ width: "10%" }} />
                  <col style={{ width: "9%" }} />
                </colgroup>
                <thead>
                  <tr>
                    <th style={{ textAlign: "left" }}>Anggota Tim</th>
                    <th style={{ textAlign: "left" }}>Peran &amp; Divisi</th>
                    <th style={{ textAlign: "left" }}>Hak Akses</th>
                    <th style={{ textAlign: "left" }}>Status</th>
                    <th style={{ textAlign: "right" }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {teamMembers.map((member) => (
                    <tr key={member.id}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                          <div
                            style={{
                              width: 30,
                              height: 30,
                              borderRadius: "50%",
                              background: member.isOwner ? "#0f766e" : "#e2e8f0",
                              color: member.isOwner ? "#ffffff" : "#475569",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontWeight: 700,
                              fontSize: 11.5,
                              flexShrink: 0,
                            }}
                          >
                            {member.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                              <b
                                title={member.name}
                                style={{
                                  fontSize: 13,
                                  color: "#0f172a",
                                  whiteSpace: "nowrap",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                }}
                              >
                                {member.name}
                              </b>
                              {member.isOwner && (
                                <span
                                  style={{
                                    fontSize: 10,
                                    color: "#0f766e",
                                    background: "#f0fdfa",
                                    border: "1px solid #99f6e4",
                                    padding: "1px 5px",
                                    borderRadius: 4,
                                    fontWeight: 600,
                                    flexShrink: 0,
                                    cursor: "default",
                                  }}
                                >
                                  Owner
                                </span>
                              )}
                            </div>
                            <div
                              title={member.email}
                              style={{
                                fontSize: 11.5,
                                color: "#64748b",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {member.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                          <b
                            style={{
                              fontSize: 12.5,
                              color: "#0f172a",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {member.roleLabel}
                          </b>
                          <span
                            style={{
                              fontSize: 11.5,
                              color: "#64748b",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {member.department}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span
                          title={member.authority}
                          style={{
                            fontSize: 12,
                            color: "#475569",
                            display: "block",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {member.authority}
                        </span>
                      </td>
                      <td>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "2px 7px",
                            borderRadius: 5,
                            fontSize: 11,
                            fontWeight: 600,
                            background: member.status === "Aktif" ? "#ecfdf5" : "#fffbeb",
                            border: member.status === "Aktif" ? "1px solid #a7f3d0" : "1px solid #fde68a",
                            color: member.status === "Aktif" ? "#047857" : "#b45309",
                            cursor: "default",
                          }}
                        >
                          {member.status}
                        </span>
                      </td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        {!member.isOwner ? (
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(member.id, member.name)}
                            style={{
                              background: "#fef2f2",
                              border: "1px solid #fecaca",
                              borderRadius: 5,
                              color: "#dc2626",
                              cursor: "pointer",
                              padding: "3px 8px",
                              fontSize: 11.5,
                              fontWeight: 600,
                            }}
                          >
                            Hapus
                          </button>
                        ) : (
                          <span style={{ fontSize: 11, color: "#94a3b8", cursor: "default" }}>Utama</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MATRIKS KEBIJAKAN OTORISASI (ENTERPRISE SOD RULES) */}
      {activeTab === "matrix" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            style={{
              background: "#ffffff",
              borderRadius: 10,
              border: "1px solid #e2e8f0",
              padding: "20px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
              <ShieldCheck size={20} style={{ color: "var(--brand-primary)" }} />
              <h3 style={{ fontSize: 16, fontWeight: 700, color: "#0f172a", margin: 0 }}>
                Matriks Batas Wewenang &amp; Kebijakan Otorisasi (SoD)
              </h3>
            </div>

            <div className="clean-table-wrap">
              <table className="clean-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                    <th style={{ width: "28%", padding: "10px 14px", textAlign: "left", fontSize: 12, color: "#475569" }}>
                      KATEGORI TRANSAKSI
                    </th>
                    <th style={{ width: "24%", padding: "10px 14px", textAlign: "left", fontSize: 12, color: "#475569" }}>
                      AMBANG BATAS (THRESHOLD)
                    </th>
                    <th style={{ width: "24%", padding: "10px 14px", textAlign: "left", fontSize: 12, color: "#475569" }}>
                      TINGKAT PEJABAT APPROVER
                    </th>
                    <th style={{ width: "24%", padding: "10px 14px", textAlign: "left", fontSize: 12, color: "#475569" }}>
                      STATUS GUARDRAIL
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ borderBottom: "1px solid #f1f5f9" }}>
                    <td style={{ padding: "12px 14px" }}>
                      <b>Nilai Transaksi Material</b>
                      <span className="row-sub">Total nilai FOB/CIF pesanan</span>
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <b style={{ color: "#0f172a" }}>&gt; $25,000 USD</b>
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <b style={{ color: "var(--brand-primary)" }}>Direktur Utama / Owner</b>
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <span style={{ fontSize: 11, fontWeight: 600, color: "#166534", background: "#dcfce7", padding: "2px 6px", borderRadius: 4 }}>
                        Wajib Otorisasi Direksi
                      </span>
                    </td>
                  </tr>

                  <tr style={{ borderBottom: "1px solid #f1f5f9" }}>
                    <td style={{ padding: "12px 14px" }}>
                      <b>Dispensasi Margin Bersih</b>
                      <span className="row-sub">Margin penawaran di bawah target</span>
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <b style={{ color: "#b45309" }}>&lt; 20% Target Kuartal</b>
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <b style={{ color: "var(--brand-primary)" }}>Direktur Operasional / Pimpinan</b>
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <span style={{ fontSize: 11, fontWeight: 600, color: "#b45309", background: "#fef3c7", padding: "2px 6px", borderRadius: 4 }}>
                        Wajib Justifikasi Margin
                      </span>
                    </td>
                  </tr>

                  <tr style={{ borderBottom: "1px solid #f1f5f9" }}>
                    <td style={{ padding: "12px 14px" }}>
                      <b>Pemberian Diskon Khusus</b>
                      <span className="row-sub">Diskon harga yang diajukan sales</span>
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <b style={{ color: "#0f172a" }}>&gt; $1,000 USD</b>
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <b style={{ color: "var(--brand-primary)" }}>Manajer Penjualan Ekspor</b>
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <span style={{ fontSize: 11, fontWeight: 600, color: "#166534", background: "#dcfce7", padding: "2px 6px", borderRadius: 4 }}>
                        Wajib Approval Manajer
                      </span>
                    </td>
                  </tr>

                  <tr>
                    <td style={{ padding: "12px 14px" }}>
                      <b>Syarat Pembayaran Berisiko</b>
                      <span className="row-sub">Metode tanpa uang muka / Open Account</span>
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <b style={{ color: "#dc2626" }}>DP 0% / D/A / D/P</b>
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <b style={{ color: "var(--brand-primary)" }}>Direktur Keuangan (CFO)</b>
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <span style={{ fontSize: 11, fontWeight: 600, color: "#dc2626", background: "#fee2e2", padding: "2px 6px", borderRadius: 4 }}>
                        Wajib Analisis Kredit
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 4. MODAL DIALOG PENINJAUAN & OTORISASI (FOCUS EXECUTIVE MODAL) */}
      {reviewModalItem && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.65)",
            backdropFilter: "blur(2px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: 20,
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: 12,
              width: "100%",
              maxWidth: 680,
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "24px 28px",
              boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                paddingBottom: 14,
                borderBottom: "1px solid #e2e8f0",
                marginBottom: 16,
              }}
            >
              <div>
                <span style={{ fontSize: 11, fontWeight: 700, color: "var(--brand-primary)", textTransform: "uppercase" }}>
                  LEMBAR OTORISASI PENAWARAN EKSEKUTIF
                </span>
                <h3 style={{ fontSize: 18, fontWeight: 700, color: "#0f172a", margin: "2px 0 0" }}>
                  {reviewModalItem.reference} · {reviewModalItem.buyer}
                </h3>
                <div style={{ fontSize: 12, color: "#64748b" }}>
                  Tujuan: {reviewModalItem.buyerCountry} · {reviewModalItem.destination}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setReviewModalItem(null)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: "#64748b",
                  padding: 4,
                }}
              >
                <X size={20} />
              </button>
            </div>

            {/* 3 Metrics di Modal */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 12,
                marginBottom: 16,
              }}
            >
              <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8, padding: "10px 14px" }}>
                <span style={{ fontSize: 11, color: "#64748b", fontWeight: 600 }}>Harga Penawaran</span>
                <div style={{ fontSize: 18, fontWeight: 700, color: "#0f172a", marginTop: 2 }}>
                  {formatMoney(reviewModalItem.offerValue, reviewModalItem.currency)}
                </div>
                <div style={{ fontSize: 11, color: "#64748b" }}>{reviewModalItem.incoterm}</div>
              </div>

              <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8, padding: "10px 14px" }}>
                <span style={{ fontSize: 11, color: "#64748b", fontWeight: 600 }}>HPP &amp; Logistik</span>
                <div style={{ fontSize: 18, fontWeight: 700, color: "#0f172a", marginTop: 2 }}>
                  {formatMoney(reviewModalItem.costValue, reviewModalItem.currency)}
                </div>
                <div style={{ fontSize: 11, color: "#64748b" }}>Cost to serve</div>
              </div>

              <div
                style={{
                  background: reviewModalItem.margin < 20 ? "#fffbeb" : "#f0fdf4",
                  border: reviewModalItem.margin < 20 ? "1px solid #fde68a" : "1px solid #bbf7d0",
                  borderRadius: 8,
                  padding: "10px 14px",
                }}
              >
                <span style={{ fontSize: 11, color: reviewModalItem.margin < 20 ? "#92400e" : "#166534", fontWeight: 600 }}>
                  Margin Keuntungan
                </span>
                <div style={{ fontSize: 18, fontWeight: 700, color: reviewModalItem.margin < 20 ? "#b45309" : "#15803d", marginTop: 2 }}>
                  {reviewModalItem.margin}%
                </div>
                <div style={{ fontSize: 11, color: reviewModalItem.margin < 20 ? "#b45309" : "#166534" }}>
                  {reviewModalItem.margin < 20 ? "Dispensasi Diperlukan" : "Memenuhi Target"}
                </div>
              </div>
            </div>

            {/* Rincian Grid 2 Kolom */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 14,
                marginBottom: 16,
              }}
            >
              <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 8, padding: 12 }}>
                <b style={{ fontSize: 12, color: "#0f172a", display: "block", marginBottom: 8 }}>
                  Spesifikasi Kontrak
                </b>
                <div className="clean-kv">
                  <span>Komoditas</span>
                  <b>{reviewModalItem.product}</b>
                </div>
                <div className="clean-kv">
                  <span>Tonase &amp; Kontainer</span>
                  <b>{reviewModalItem.quantity} {reviewModalItem.unit} ({reviewModalItem.containerType})</b>
                </div>
                <div className="clean-kv">
                  <span>Syarat Pembayaran</span>
                  <b>{reviewModalItem.paymentTerms}</b>
                </div>
                <div className="clean-kv">
                  <span>Diskon Diberikan</span>
                  <b>{formatMoney(reviewModalItem.discount, reviewModalItem.currency)}</b>
                </div>
              </div>

              <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 8, padding: 12 }}>
                <b style={{ fontSize: 12, color: "#0f172a", display: "block", marginBottom: 8 }}>
                  Pemohon &amp; Tata Kelola (SoD)
                </b>
                <div className="clean-kv">
                  <span>Sales PIC (Pemohon)</span>
                  <b>{reviewModalItem.salesPic}</b>
                </div>
                <div className="clean-kv">
                  <span>Dokumen Acuan</span>
                  <b>Proforma Invoice (Rev R{reviewModalItem.revision})</b>
                </div>
                <div className="clean-kv">
                  <span>Screening Legal AI</span>
                  <b style={{ color: "#16a34a" }}><CheckCircle2 size={12} className="inline mr-1" /> Lolos Bebas Sanksi Dagang</b>
                </div>
                <div className="clean-kv">
                  <span>Status Verifikasi</span>
                  <b>{reviewModalItem.approvalStatus}</b>
                </div>
              </div>
            </div>

            {/* Warning Catatan Kebijakan */}
            {reviewModalItem.margin < 20 && (
              <div
                style={{
                  background: "#fffbeb",
                  border: "1px solid #fde68a",
                  borderRadius: 8,
                  padding: "10px 14px",
                  fontSize: 12.5,
                  color: "#92400e",
                  marginBottom: 16,
                }}
              >
                <b>Pemicu Otorisasi Direksi:</b> Estimasi margin bersih ({reviewModalItem.margin}%) berada di bawah target kuartal (20%). Otorisasi Direktur diperlukan untuk memberikan dispensasi harga kepada buyer.
              </div>
            )}

            {/* Catatan Reviewer */}
            <div style={{ marginBottom: 18 }}>
              <Field
                label="Catatan Direktur / Pimpinan (wajib bila meminta revisi)"
                value={comment}
                onChange={setComment}
                placeholder="Contoh: Disetujui dengan klausul DP minimal 30% atau revisi target serah kontainer..."
              />
            </div>

            {/* Tombol Keputusan di Modal */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                paddingTop: 14,
                borderTop: "1px solid #e2e8f0",
              }}
            >
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setReviewModalItem(null);
                    navigate("pricing");
                  }}
                  style={{ fontSize: 12.5 }}
                >
                  ← Buka Kalkulator
                </button>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setReviewModalItem(null);
                    navigate("documents");
                  }}
                  style={{ fontSize: 12.5 }}
                >
                  Buka Proforma Invoice →
                </button>
              </div>

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  onClick={() => handleDecision("Revisi diminta")}
                  style={{
                    background: "#ffffff",
                    border: "1.5px solid #ef4444",
                    color: "#b91c1c",
                    fontWeight: 600,
                    padding: "8px 16px",
                    borderRadius: 6,
                    fontSize: 12.5,
                    cursor: "pointer",
                  }}
                >
                  Minta Revisi ke Sales
                </button>
                <button
                  type="button"
                  onClick={() => handleDecision("Tercatat direview")}
                  style={{
                    background: "var(--brand-primary)",
                    border: "none",
                    color: "#ffffff",
                    fontWeight: 600,
                    padding: "8px 18px",
                    borderRadius: 6,
                    fontSize: 12.5,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <ClipboardCheck size={15} /> Setujui &amp; Otorisasi Penawaran
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. MODAL UNDANG ANGGOTA TIM BARU */}
      {isInviteModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.65)",
            backdropFilter: "blur(2px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: 16,
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: 12,
              width: "100%",
              maxWidth: 480,
              padding: 24,
              boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 16,
                paddingBottom: 10,
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <UserPlus size={18} style={{ color: "var(--brand-primary)" }} />
                <b style={{ fontSize: 16, color: "#0f172a" }}>Undang Anggota Tim Baru</b>
              </div>
              <button
                type="button"
                onClick={() => setIsInviteModalOpen(false)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: "#64748b",
                }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddTeamMember}>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <Field
                  label="Nama Lengkap Anggota Tim"
                  value={newMemberName}
                  onChange={setNewMemberName}
                  placeholder="Contoh: Raden Mas Danang"
                />

                <Field
                  label="Email Perusahaan"
                  value={newMemberEmail}
                  onChange={setNewMemberEmail}
                  placeholder="Contoh: danang@indico-export.com"
                />

                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "#334155", display: "block", marginBottom: 6 }}>
                    Divisi &amp; Peran Tanggung Jawab
                  </label>
                  <select
                    value={newMemberRole}
                    onChange={(e) =>
                      setNewMemberRole(e.target.value as "pimpinan" | "sales" | "ops" | "finance")
                    }
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 6,
                      border: "1px solid #cbd5e1",
                      background: "#ffffff",
                      fontSize: 13,
                      color: "#0f172a",
                    }}
                  >
                    <option value="sales">Sales &amp; Marketing Ekspor (Input &amp; Ajukan Penawaran)</option>
                    <option value="ops">Operasional &amp; Dokumen Ekspor (PEB, SKA, Kontainer)</option>
                    <option value="finance">Keuangan &amp; Akuntansi (Verifikasi DP, LC, &amp; Devisa)</option>
                    <option value="pimpinan">Pimpinan / Direktur (Otorisasi &amp; Dispensasi Margin)</option>
                  </select>
                </div>

                <div
                  style={{
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: 6,
                    padding: "10px 12px",
                    fontSize: 12,
                    color: "#64748b",
                  }}
                >
                  Sistem akan mengirimkan undangan ke email anggota dengan batasan hak akses sesuai peran di atas.
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 10,
                  marginTop: 20,
                  paddingTop: 12,
                  borderTop: "1px solid #e2e8f0",
                }}
              >
                <button
                  type="button"
                  onClick={() => setIsInviteModalOpen(false)}
                  style={{
                    background: "#ffffff",
                    border: "1px solid #cbd5e1",
                    color: "#475569",
                    fontWeight: 600,
                    padding: "7px 14px",
                    borderRadius: 6,
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  style={{
                    background: "var(--brand-primary)",
                    border: "none",
                    color: "#ffffff",
                    fontWeight: 600,
                    padding: "7px 18px",
                    borderRadius: 6,
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  Kirim Undangan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function KnowledgeView({
  navigate,
  flow,
}: {
  navigate: (screen: ScreenId) => void;
  flow: WorkspaceFlow;
}) {
  const [filter, setFilter] = useState<"ALL" | "Published" | "In review">("ALL");
  const [title, setTitle] = useState("");
  const [scope, setScope] = useState("Organisasi · Operasional");
  const [reviewer, setReviewer] = useState("Compliance Team");

  const visible = flow.knowledge.filter((s) => filter === "ALL" || s.status === filter);

  const handleAddSop = () => {
    if (!title.trim()) {
      toast.error("Judul pedoman / SOP wajib diisi.");
      return;
    }
    flow.addKnowledgeSource({
      title: title.trim(),
      scope: scope.trim() || "Organisasi · Umum",
      version: "v1.0 · Berlaku 12 bulan",
      governance: `Workspace User → ${reviewer.trim() || "Compliance"}`,
      status: "Published",
    });
    setTitle("");
    toast.success("SOP berhasil diterbitkan & terhubung ke AI Advisor");
  };

  return (
    <div className="module-stack">
      <div className="content-grid two-thirds items-stretch">
        <section className="panel panel-padding h-full flex flex-col">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
              {(["ALL", "Published", "In review"] as const).map((tab) => {
                const label =
                  tab === "ALL"
                    ? `Semua (${flow.knowledge.length})`
                    : tab === "Published"
                      ? `Aktif (${flow.publishedKnowledge.length})`
                      : "Tinjauan";
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilter(tab)}
                    className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold whitespace-nowrap cursor-pointer transition-all ${
                      filter === tab
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <button type="button" className="save-button shrink-0" onClick={() => navigate("advisor")}>
              <BookOpen size={14} /> Buka AI Advisor
            </button>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Judul SOP</th>
                  <th className="py-3 px-4">Cakupan</th>
                  <th className="py-3 px-4">Versi</th>
                  <th className="py-3 px-4">Peninjau</th>
                  <th className="py-3 px-4 text-right">Status &amp; Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[12.5px]">
                {visible.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 px-6 text-center">
                      <div className="flex flex-col items-center gap-2 max-w-sm mx-auto">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center">
                          <BookOpen size={18} className="text-blue-600" />
                        </div>
                        <h4 className="m-0 text-[13.5px] font-semibold text-slate-900">
                          Belum Ada Dokumen SOP Tim
                        </h4>
                        <p className="m-0 text-[12px] text-slate-500 leading-relaxed">
                          Tambahkan pedoman internal atau checklist pabean di panel kanan agar dibaca AI Advisor.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  visible.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 align-middle font-semibold text-slate-900">
                        {row.title}
                      </td>
                      <td className="py-3.5 px-4 align-middle text-slate-600">{row.scope}</td>
                      <td className="py-3.5 px-4 align-middle text-slate-600">{row.version}</td>
                      <td className="py-3.5 px-4 align-middle text-slate-600">{row.governance}</td>
                      <td className="py-3.5 px-4 align-middle text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${
                              row.status === "Published"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            {row.status === "Published" ? "Aktif" : "Tinjauan"}
                          </span>
                          <button
                            type="button"
                            className="text-[12px] font-semibold text-blue-600 hover:text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
                            onClick={() => {
                              flow.toggleKnowledgeStatus(row.id);
                              toast.success(
                                `Status SOP diubah ke ${row.status === "Published" ? "Tinjauan" : "Aktif"}`,
                              );
                            }}
                          >
                            {row.status === "Published" ? "Tarik" : "Aktifkan"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel panel-padding h-full flex flex-col justify-between">
          <div>
            <h3 className="card-heading-spaced">Tambah SOP Baru</h3>
            <div className="module-stack" style={{ gap: 12 }}>
              <Field
                label="Judul SOP / panduan pasar"
                value={title}
                onChange={setTitle}
                placeholder="Contoh: Checklist Fumigasi ISPM-15 Australia"
              />
              <Field label="Cakupan pasar / komoditas" value={scope} onChange={setScope} />
              <Field label="Peninjau / penanggung jawab" value={reviewer} onChange={setReviewer} />
            </div>
          </div>
          <button
            type="button"
            className="save-button w-full justify-center mt-4"
            onClick={handleAddSop}
          >
            <Plus size={14} /> Simpan &amp; Hubungkan ke Advisor
          </button>
        </section>
      </div>
    </div>
  );
}

export function PartnersView({
  shipment,
  navigate,
  flow,
}: {
  shipment: Shipment;
  navigate: (screen: ScreenId) => void;
  flow: WorkspaceFlow;
}) {
  const [newName, setNewName] = useState("");
  const [newCountry, setNewCountry] = useState("");
  const [newDest, setNewDest] = useState("");
  const [newTerms, setNewTerms] = useState("30% DP / 70% before shipment");

  const handleApply = (buyer: WorkspaceFlow["partners"][number]) => {
    flow.applyPartner(buyer);
    toast.success(`Buyer ${buyer.name} diterapkan ke ${shipment.reference}`, {
      description: "Data otomatis mengalir ke Harga & Order, Dokumen Ekspor, dan Keuangan.",
    });
  };

  const handleAdd = () => {
    if (!newName.trim() || !newCountry.trim()) {
      toast.error("Isi minimal nama perusahaan dan negara buyer.");
      return;
    }
    flow.addPartner({
      name: newName.trim(),
      country: newCountry.trim(),
      destination: newDest.trim() || newCountry.trim(),
      terms: newTerms.trim() || "30% DP / 70% before shipment",
    });
    setNewName("");
    setNewCountry("");
    setNewDest("");
    toast.success("Mitra disimpan ke direktori workspace");
  };

  return (
    <div className="module-stack">
      <div className="content-grid two-thirds items-stretch">
        <section className="panel panel-padding h-full flex flex-col">
          <div className="panel-head mb-3">
            <h3 className="m-0">Direktori Mitra ({flow.partners.length})</h3>
            <div className="row-actions">
              <button
                type="button"
                className="ghost-button"
                onClick={() => {
                  if (flow.saveCurrentBuyerToPartners()) {
                    toast.success(`Buyer "${shipment.buyer}" disinkronkan ke direktori`);
                  }
                }}
              >
                Simpan Buyer Aktif
              </button>
              <button type="button" className="save-button" onClick={() => navigate("pricing")}>
                Lanjut ke Harga →
              </button>
            </div>
          </div>

          <div className="flex-1 flex flex-col">
            {flow.partners.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-xl p-8 bg-slate-50/50">
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center mb-2.5">
                  <Users size={18} className="text-blue-600" />
                </div>
                <h4 className="m-0 text-[13.5px] font-semibold text-slate-900">
                  Belum Ada Data Mitra
                </h4>
                <p className="mt-1 mb-0 text-[12px] text-slate-500 max-w-xs">
                  Tambahkan profil buyer pada formulir di sebelah kanan atau klik Simpan Buyer Aktif.
                </p>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 bg-white">
                {flow.partners.map((buyer) => {
                  const isActive = buyer.name === shipment.buyer;
                  return (
                    <div
                      key={buyer.id}
                      className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3.5 transition-colors ${
                        isActive ? "bg-blue-50/40" : "hover:bg-slate-50/70"
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                          <UserRound size={15} className="text-slate-600" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-slate-900">{buyer.name}</div>
                          <div className="text-[11.5px] text-slate-500 mt-0.5">
                            {buyer.country} · {buyer.destination}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{buyer.terms}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleApply(buyer)}
                        className={`px-3 py-1.5 rounded-lg border text-[12px] font-semibold whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
                          isActive
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-white text-slate-700 border-slate-200 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300"
                        }`}
                      >
                        {isActive ? "Sedang Dipakai" : "Pakai di Transaksi"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="panel panel-padding h-full flex flex-col justify-between">
          <div>
            <h3 className="card-heading-spaced">Tambah Mitra Baru</h3>
            <div className="module-stack" style={{ gap: 12 }}>
              <Field
                label="Nama legal perusahaan"
                value={newName}
                onChange={setNewName}
                placeholder="Contoh: Hamburg Roasters B.V."
              />
              <Field
                label="Negara tujuan"
                value={newCountry}
                onChange={setNewCountry}
                placeholder="Contoh: Jerman"
              />
              <Field
                label="Pelabuhan / kota tujuan"
                value={newDest}
                onChange={setNewDest}
                placeholder="Contoh: Hamburg Port"
              />
              <Field
                label="Terms pembayaran standar"
                value={newTerms}
                onChange={setNewTerms}
              />
            </div>
          </div>
          <button
            type="button"
            className="save-button w-full justify-center mt-4"
            onClick={handleAdd}
          >
            <Plus size={14} /> Simpan ke Direktori Mitra
          </button>
        </section>
      </div>
    </div>
  );
}

export function ProductsView({
  shipment,
  navigate,
  flow,
}: {
  shipment: Shipment;
  updateLineItems: (items: LineItem[]) => void;
  navigate: (screen: ScreenId) => void;
  flow: WorkspaceFlow;
}) {
  const [prodName, setProdName] = useState("");
  const [prodHs, setProdHs] = useState("");
  const [prodPrice, setProdPrice] = useState("");
  const [prodWeight, setProdWeight] = useState("");

  const handleAddToShipment = (prod: WorkspaceFlow["products"][number]) => {
    flow.addProductToShipment(prod);
    toast.success(`${prod.name} ditambahkan ke ${shipment.reference}`, {
      description: `Total kini ${shipment.lineItems.length + 1} line item di Harga & Order, Dokumen, dan Kontainer 3D.`,
    });
  };

  const createCatalogItem = () => {
    if (!prodName.trim()) {
      toast.error("Nama produk wajib diisi.");
      return;
    }
    flow.addProduct({
      name: prodName.trim(),
      sku: `SKU-0${flow.products.length + 1}`,
      hsCode: prodHs.trim(),
      unit: "carton",
      unitPrice: Math.max(0, Number(prodPrice) || 0),
      packagingType: "Karton box",
      weight: Math.max(0.1, Number(prodWeight) || 12),
      length: 40,
      width: 30,
      height: 25,
    });
    setProdName("");
    setProdHs("");
    toast.success("Produk disimpan ke katalog workspace");
  };

  return (
    <div className="module-stack">
      <div className="content-grid two-thirds items-stretch">
        <section className="panel panel-padding h-full flex flex-col">
          <div className="panel-head mb-3">
            <h3 className="m-0">Daftar Produk ({flow.products.length})</h3>
            <div className="row-actions">
              <button type="button" className="ghost-button" onClick={() => navigate("cargo")}>
                Muatan 3D
              </button>
              <button type="button" className="save-button" onClick={() => navigate("pricing")}>
                Buka Harga &amp; Order →
              </button>
            </div>
          </div>

          <div className="flex-1 flex flex-col">
            {flow.products.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-xl p-8 bg-slate-50/50">
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center mb-2.5">
                  <Package size={18} className="text-blue-600" />
                </div>
                <h4 className="m-0 text-[13.5px] font-semibold text-slate-900">
                  Belum Ada Data Produk
                </h4>
                <p className="mt-1 mb-0 text-[12px] text-slate-500 max-w-xs">
                  Tambahkan spesifikasi produk dan HS Code pada formulir di sebelah kanan.
                </p>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 bg-white">
                {flow.products.map((prod) => (
                  <div
                    key={prod.id}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3.5 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                        <Package size={15} className="text-slate-600" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-slate-900">
                          {prod.name} · <span className="mono-code text-slate-600">{prod.sku}</span>
                        </div>
                        <div className="text-[11.5px] text-slate-500 mt-0.5">
                          HS {prod.hsCode || "—"} · {prod.packagingType} ({prod.weight} kg)
                        </div>
                        <div className="text-[11.5px] font-medium text-slate-700 mt-0.5">
                          {formatMoney(prod.unitPrice, shipment.currency)} / {prod.unit}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddToShipment(prod)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 text-[12px] font-semibold text-slate-700 whitespace-nowrap cursor-pointer transition-colors shrink-0"
                    >
                      + Pakai di Transaksi
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="panel panel-padding h-full flex flex-col justify-between">
          <div>
            <h3 className="card-heading-spaced">Tambah Produk Baru</h3>
            <div className="module-stack" style={{ gap: 12 }}>
              <Field
                label="Nama produk"
                value={prodName}
                onChange={setProdName}
                placeholder="Contoh: Kopi Arabika Biji Mentah"
              />
              <Field
                label="HS Code referensi"
                value={prodHs}
                onChange={setProdHs}
                placeholder="Contoh: 0901.11.10"
              />
              <Field
                label="Harga referensi / unit"
                type="number"
                prefix={shipment.currency}
                value={prodPrice}
                onChange={setProdPrice}
              />
              <Field
                label="Berat kotor per koli"
                type="number"
                suffix="kg"
                value={prodWeight}
                onChange={setProdWeight}
              />
            </div>

            <div className="mt-4 pt-3.5 border-t border-slate-100">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Isi Cepat Contoh HS Code
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { name: "Kopi Arabika Biji Mentah", hs: "0901.11.10" },
                  { name: "Briket Arang Tempurung", hs: "4402.90.10" },
                  { name: "Vanili Tidak Ditumbuk", hs: "0905.10.00" },
                ].map((sample) => (
                  <button
                    key={sample.hs}
                    type="button"
                    onClick={() => {
                      setProdName(sample.name);
                      setProdHs(sample.hs);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 text-[11px] font-medium text-slate-600 cursor-pointer transition-colors"
                  >
                    {sample.name.split(" ").slice(0, 2).join(" ")} · {sample.hs}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="save-button w-full justify-center mt-4"
            onClick={createCatalogItem}
          >
            <Plus size={14} /> Simpan ke Katalog
          </button>
        </section>
      </div>
    </div>
  );
}

export function FinanceView({
  shipment,
  pricing,
  navigate,
  flow,
}: {
  shipment: Shipment;
  pricing: Pricing;
  navigate: (screen: ScreenId) => void;
  flow: WorkspaceFlow;
}) {
  const statusBadgeClass =
    flow.finance.arStatus === "Posted"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : flow.finance.arStatus === "Reversed"
        ? "bg-red-50 text-red-700 border-red-200"
        : "bg-amber-50 text-amber-800 border-amber-200";

  return (
    <div className="module-stack">
      <FinanceSubNav active="finance" navigate={navigate} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <section className="panel panel-padding">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Total Tagihan
          </span>
          <strong className="block mt-1.5 text-2xl font-bold text-slate-900">
            {formatMoney(pricing.active.offer, shipment.currency)}
          </strong>
          <small className="block mt-1 text-[12px] text-slate-500">
            {shipment.reference} · {shipment.buyer}
          </small>
        </section>
        <section className="panel panel-padding border-t-2 border-t-amber-400">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Pembayaran Diterima
          </span>
          <strong className="block mt-1.5 text-2xl font-bold text-slate-900">
            {formatMoney(flow.paidAmount, shipment.currency)}
          </strong>
          <small className="block mt-1 text-[12px] text-slate-500">
            {flow.finance.dpConfirmed ? "DP 30% masuk" : "DP belum dikonfirmasi"}
            {flow.finance.settlementConfirmed ? " + Pelunasan 70%" : ""}
          </small>
        </section>
        <section className="panel panel-padding border-t-2 border-t-emerald-500">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Sisa Piutang (AR)
          </span>
          <strong className="block mt-1.5 text-2xl font-bold text-slate-900">
            {formatMoney(flow.remainingReceivable, shipment.currency)}
          </strong>
          <small className="block mt-1 text-[12px] text-slate-500">
            Kurs ref. IDR {formatNumber(shipment.exchangeRate)}
          </small>
        </section>
        <section className="panel panel-padding border-t-2 border-t-blue-500">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Status Ledger AR
          </span>
          <strong className="block mt-1.5 text-xl font-bold text-slate-900 whitespace-nowrap">
            {flow.finance.arStatus}
          </strong>
          <small className="block mt-1.5 text-[11.5px] text-slate-500 leading-snug">
            {shipment.paymentTerms}
          </small>
        </section>
      </div>

      <div className="content-grid two-thirds items-stretch">
        <section className="panel panel-padding h-full flex flex-col">
          <div className="panel-head mb-3.5">
            <h3 className="m-0">Rencana Tagihan &amp; Posting AR</h3>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${statusBadgeClass}`}
            >
              {flow.finance.arStatus}
            </span>
          </div>
          <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 w-[42%]">Transaksi &amp; Dokumen</th>
                  <th className="py-3 px-4 w-[20%]">Total Tagihan</th>
                  <th className="py-3 px-4 w-[18%]">Terbayar</th>
                  <th className="py-3 px-4 w-[20%] text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[12.5px]">
                <tr className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-4 px-4 align-middle">
                    <div className="font-semibold text-slate-900">{shipment.reference}</div>
                    <div className="text-[11.5px] text-slate-500 mt-0.5">
                      {shipment.buyer} ·{" "}
                      <span className="mono-code text-slate-700">CI-{shipment.reference}</span>
                    </div>
                  </td>
                  <td className="py-4 px-4 align-middle font-bold text-slate-900 whitespace-nowrap">
                    {formatMoney(pricing.active.offer, shipment.currency)}
                  </td>
                  <td className="py-4 px-4 align-middle font-medium text-slate-700 whitespace-nowrap">
                    {formatMoney(flow.paidAmount, shipment.currency)}
                  </td>
                  <td className="py-4 px-4 align-middle text-right">
                    {flow.finance.arStatus !== "Posted" ? (
                      <button
                        type="button"
                        className="save-button whitespace-nowrap"
                        onClick={() => {
                          flow.setArStatus("Posted");
                          toast.success("Piutang AR diposting ke Jurnal & Bagan Akun");
                        }}
                      >
                        Posting AR
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="ghost-button whitespace-nowrap"
                        onClick={() => {
                          flow.setArStatus("Reversed");
                          toast.success("Jurnal pembalik (Reversal) dicatat");
                        }}
                      >
                        <RotateCcw size={13} /> Buat Reversal
                      </button>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel panel-padding h-full flex flex-col">
          <h3 className="card-heading-spaced">Langkah Selanjutnya</h3>
          <div className="quick-links">
            <QuickLink
              icon={<Landmark size={16} />}
              title="Rekonsiliasi Bank"
              caption={
                flow.paidAmount > 0
                  ? `Terkonfirmasi ${formatMoney(flow.paidAmount, shipment.currency)}`
                  : "Cocokkan uang muka 30% atau pelunasan 70%"
              }
              onClick={() => navigate("bank")}
            />
            <QuickLink
              icon={<FileSpreadsheet size={16} />}
              title="Jurnal & Bagan Akun"
              caption={`Status jurnal: ${flow.finance.arStatus}`}
              onClick={() => navigate("journals")}
            />
            <QuickLink
              icon={<BarChart3 size={16} />}
              title="Laporan & Analitik Margin"
              caption="Bandingkan quote vs realisasi kas & kurs"
              onClick={() => navigate("reports")}
            />
          </div>
        </section>
      </div>
    </div>
  );
}

export function BankView({
  shipment,
  pricing,
  navigate,
  flow,
}: {
  shipment: Shipment;
  pricing: Pricing;
  navigate: (screen: ScreenId) => void;
  flow: WorkspaceFlow;
}) {
  const dpEstimate = pricing.active.offer * 0.3;
  const settlementEstimate = pricing.active.offer * 0.7;
  const fxDeltaPerUnit = flow.finance.realizedRate - shipment.exchangeRate;

  return (
    <div className="module-stack">
      <FinanceSubNav active="bank" navigate={navigate} />
      <div className="content-grid two-thirds items-stretch">
        <section className="panel panel-padding h-full flex flex-col">
          <h3 className="card-heading-spaced">Pencocokan Mutasi Pembayaran</h3>
          <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 w-[42%]">Tahap &amp; Referensi</th>
                  <th className="py-3 px-4 w-[18%]">Nilai ({shipment.currency})</th>
                  <th className="py-3 px-4 w-[18%]">Status</th>
                  <th className="py-3 px-4 w-[22%] text-right">Konfirmasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[12.5px]">
                <tr className={flow.finance.dpConfirmed ? "bg-emerald-50/20" : "hover:bg-slate-50/70 transition-colors"}>
                  <td className="py-4 px-4 align-middle">
                    <div className="font-semibold text-slate-900">Uang Muka Buyer (30% DP)</div>
                    <div className="text-[11.5px] text-slate-500 mt-0.5">
                      <span className="mono-code text-slate-700">TRX-DP-{shipment.reference}</span> ·{" "}
                      {shipment.buyer}
                    </div>
                  </td>
                  <td className="py-4 px-4 align-middle font-bold text-slate-900 whitespace-nowrap">
                    {formatMoney(dpEstimate, shipment.currency)}
                  </td>
                  <td className="py-4 px-4 align-middle">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${
                        flow.finance.dpConfirmed
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-amber-50 text-amber-800 border-amber-200"
                      }`}
                    >
                      {flow.finance.dpConfirmed ? "Cocok" : "Menunggu"}
                    </span>
                  </td>
                  <td className="py-4 px-4 align-middle text-right">
                    <button
                      type="button"
                      className={`${flow.finance.dpConfirmed ? "ghost-button" : "save-button"} whitespace-nowrap`}
                      onClick={() => {
                        flow.toggleDpConfirmed();
                        toast.success(
                          flow.finance.dpConfirmed
                            ? "Konfirmasi DP dibatalkan"
                            : "DP 30% dikonfirmasi & terhubung ke AR/Jurnal",
                        );
                      }}
                    >
                      {flow.finance.dpConfirmed ? "Batalkan" : "Konfirmasi DP"}
                    </button>
                  </td>
                </tr>
                <tr className={flow.finance.settlementConfirmed ? "bg-emerald-50/20" : "hover:bg-slate-50/70 transition-colors"}>
                  <td className="py-4 px-4 align-middle">
                    <div className="font-semibold text-slate-900">Pelunasan Pengapalan (70%)</div>
                    <div className="text-[11.5px] text-slate-500 mt-0.5">
                      <span className="mono-code text-slate-700">TRX-BAL-{shipment.reference}</span> ·{" "}
                      {shipment.buyer}
                    </div>
                  </td>
                  <td className="py-4 px-4 align-middle font-bold text-slate-900 whitespace-nowrap">
                    {formatMoney(settlementEstimate, shipment.currency)}
                  </td>
                  <td className="py-4 px-4 align-middle">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${
                        flow.finance.settlementConfirmed
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-slate-100 text-slate-600 border-slate-200"
                      }`}
                    >
                      {flow.finance.settlementConfirmed ? "Cocok" : "Belum masuk"}
                    </span>
                  </td>
                  <td className="py-4 px-4 align-middle text-right">
                    <button
                      type="button"
                      className={`${flow.finance.settlementConfirmed ? "ghost-button" : "save-button"} whitespace-nowrap`}
                      onClick={() => {
                        flow.toggleSettlementConfirmed();
                        toast.success(
                          flow.finance.settlementConfirmed
                            ? "Konfirmasi pelunasan dibatalkan"
                            : "Pelunasan 70% dikonfirmasi & terhubung ke AR/Jurnal",
                        );
                      }}
                    >
                      {flow.finance.settlementConfirmed ? "Batalkan" : "Konfirmasi 70%"}
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel panel-padding h-full flex flex-col justify-between">
          <div>
            <h3 className="card-heading-spaced">Parameter Kurs Pembayaran</h3>
            <div className="clean-kv">
              <span>Total Penawaran</span>
              <b>{formatMoney(pricing.active.offer, shipment.currency)}</b>
            </div>
            <div className="clean-kv">
              <span>Total Kas Terkonfirmasi</span>
              <b>{formatMoney(flow.paidAmount, shipment.currency)}</b>
            </div>
            <div className="clean-kv">
              <span>Kurs Referensi Quote</span>
              <b>IDR {formatNumber(shipment.exchangeRate)}</b>
            </div>
            <div className="mt-3">
              <Field
                label="Kurs realisasi bank (IDR)"
                type="number"
                suffix="IDR"
                value={flow.finance.realizedRate}
                onChange={(val) => flow.setRealizedRate(Number(val) || 0)}
              />
            </div>
            <div className="clean-kv mt-2">
              <span>Selisih kurs per {shipment.currency}</span>
              <b className={fxDeltaPerUnit >= 0 ? "positive-delta" : ""}>
                {fxDeltaPerUnit >= 0 ? "+" : ""}IDR {formatNumber(fxDeltaPerUnit)}
              </b>
            </div>
          </div>
          <button
            type="button"
            className="save-button w-full justify-center mt-4"
            onClick={() => navigate("journals")}
          >
            Lihat Jurnal Kas &amp; AR →
          </button>
        </section>
      </div>
    </div>
  );
}

export function JournalsView({
  shipment,
  pricing,
  navigate,
  flow,
}: {
  shipment: Shipment;
  pricing: Pricing;
  navigate: (screen: ScreenId) => void;
  flow: WorkspaceFlow;
}) {
  return (
    <div className="module-stack">
      <FinanceSubNav active="journals" navigate={navigate} />

      <div className="content-grid two-thirds">
        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <span className="eyebrow">LEDGER CONTROL · DOUBLE-ENTRY</span>
              <h3>Jurnal terhubung transaksi {shipment.reference}</h3>
            </div>
            <StatusPill
              tone={
                flow.finance.arStatus === "Posted"
                  ? "green"
                  : flow.finance.arStatus === "Reversed"
                    ? "red"
                    : "amber"
              }
            >
              {flow.finance.arStatus}
            </StatusPill>
          </div>
          <div className="clean-table-wrap">
            <table className="clean-table">
              <thead>
                <tr>
                  <th>Akun Buku Besar</th>
                  <th>Posisi</th>
                  <th>Nilai ({shipment.currency})</th>
                  <th>Sumber Terhubung</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <b>1100 · Piutang Usaha Ekspor</b>
                  </td>
                  <td>Debit</td>
                  <td>{formatMoney(pricing.active.offer, shipment.currency)}</td>
                  <td className="mono-code">CI-{shipment.reference}</td>
                </tr>
                <tr>
                  <td>
                    <b>4100 · Penjualan Barang Ekspor</b>
                  </td>
                  <td>Kredit</td>
                  <td>{formatMoney(pricing.active.offer, shipment.currency)}</td>
                  <td className="mono-code">CI-{shipment.reference}</td>
                </tr>
                {flow.paidAmount > 0 && (
                  <>
                    <tr className="active-row">
                      <td>
                        <b>1020 · Bank Valas ({shipment.currency})</b>
                      </td>
                      <td>Debit</td>
                      <td>{formatMoney(flow.paidAmount, shipment.currency)}</td>
                      <td className="mono-code">BANK-{shipment.reference}</td>
                    </tr>
                    <tr className="active-row">
                      <td>
                        <b>1100 · Pelunasan Piutang Ekspor</b>
                      </td>
                      <td>Kredit</td>
                      <td>{formatMoney(flow.paidAmount, shipment.currency)}</td>
                      <td className="mono-code">BANK-{shipment.reference}</td>
                    </tr>
                  </>
                )}
                {flow.finance.arStatus === "Reversed" && (
                  <>
                    <tr>
                      <td>
                        <b>4100 · Pembalik Penjualan Ekspor (Reversal)</b>
                      </td>
                      <td>Debit</td>
                      <td>{formatMoney(pricing.active.offer, shipment.currency)}</td>
                      <td className="mono-code">REV-{shipment.reference}</td>
                    </tr>
                    <tr>
                      <td>
                        <b>1100 · Pembalik Piutang Ekspor (Reversal)</b>
                      </td>
                      <td>Kredit</td>
                      <td>{formatMoney(pricing.active.offer, shipment.currency)}</td>
                      <td className="mono-code">REV-{shipment.reference}</td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel panel-padding">
          <span className="eyebrow">BAGAN AKUN STANDAR EKSPOR</span>
          <h3 className="card-heading-spaced">Kelompok akun utama</h3>
          <div className="clean-kv">
            <span>1000 · Aset</span>
            <b>Bank Valas · Piutang Ekspor</b>
          </div>
          <div className="clean-kv">
            <span>2000 · Liabilitas</span>
            <b>Utang Forwarder · Uang Muka Buyer</b>
          </div>
          <div className="clean-kv">
            <span>4000 · Pendapatan</span>
            <b>Penjualan Barang Ekspor</b>
          </div>
          <div className="clean-kv">
            <span>5000 · Beban Pokok &amp; Logistik</span>
            <b>HPP · Ocean Freight · Kepabeanan</b>
          </div>
          <div className="row-actions" style={{ marginTop: 14 }}>
            <button type="button" className="ghost-button" onClick={() => navigate("bank")}>
              ← Rekonsiliasi Bank
            </button>
            <button type="button" className="save-button" onClick={() => navigate("reports")}>
              Laporan Margin →
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

export function ReportsView({
  shipment,
  pricing,
  navigate,
  flow,
}: {
  shipment: Shipment;
  pricing: Pricing;
  navigate: (screen: ScreenId) => void;
  flow: WorkspaceFlow;
}) {
  const collectionPercent =
    pricing.active.offer > 0 ? Math.round((flow.paidAmount / pricing.active.offer) * 100) : 0;

  return (
    <div className="module-stack">
      <FinanceSubNav active="reports" navigate={navigate} />

      <div className="clean-grid-4">
        <section className="panel panel-padding clean-stat-card">
          <span className="eyebrow">NILAI BARANG</span>
          <strong>{formatMoney(pricing.goods, shipment.currency)}</strong>
          <small>{formatNumber(pricing.totalQuantity)} unit total</small>
        </section>
        <section className="panel panel-padding clean-stat-card">
          <span className="eyebrow">ESTIMASI COST TO SERVE</span>
          <strong>{formatMoney(pricing.active.cost, shipment.currency)}</strong>
          <small>Incoterm {shipment.incoterm}</small>
        </section>
        <section className="panel panel-padding clean-stat-card">
          <span className="eyebrow">ESTIMASI MARGIN BERSIH</span>
          <strong>{formatMoney(pricing.active.profit, shipment.currency)}</strong>
          <small>Target {shipment.margin}% · pra-realisasi</small>
        </section>
        <section className="panel panel-padding clean-stat-card">
          <span className="eyebrow">REALISASI KAS MASUK</span>
          <strong>{collectionPercent}%</strong>
          <small>
            {formatMoney(flow.paidAmount, shipment.currency)} dari{" "}
            {formatMoney(pricing.active.offer, shipment.currency)}
          </small>
        </section>
      </div>

      <section className="panel panel-padding">
        <div className="panel-head">
          <div>
            <span className="eyebrow">ANALITIK BIAYA &amp; REALISASI</span>
            <h3>Komposisi biaya penawaran {shipment.reference}</h3>
          </div>
          <button type="button" className="ghost-button" onClick={() => navigate("pricing")}>
            Sesuaikan Struktur Biaya →
          </button>
        </div>
        <div className="clean-table-wrap">
          <table className="clean-table">
            <thead>
              <tr>
                <th>Komponen</th>
                <th>Nilai ({shipment.currency})</th>
                <th>Ekuivalen IDR (Kurs Ref.)</th>
                <th>Status Sumber</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Nilai Barang ({shipment.lineItems.length} line item)</td>
                <td>
                  <b>{formatMoney(pricing.goods, shipment.currency)}</b>
                </td>
                <td>IDR {formatNumber(Math.round(pricing.goods * shipment.exchangeRate))}</td>
                <td>
                  <StatusPill tone="green">Tercatat di Quote</StatusPill>
                </td>
              </tr>
              <tr>
                <td>Packaging, Inland &amp; Origin Customs</td>
                <td>
                  <b>
                    {formatMoney(
                      shipment.packaging +
                        shipment.inlandTransport +
                        shipment.originHandling +
                        shipment.customs,
                      shipment.currency,
                    )}
                  </b>
                </td>
                <td>
                  IDR{" "}
                  {formatNumber(
                    Math.round(
                      (shipment.packaging +
                        shipment.inlandTransport +
                        shipment.originHandling +
                        shipment.customs) *
                        shipment.exchangeRate,
                    ),
                  )}
                </td>
                <td>
                  <StatusPill tone="blue">Estimasi Operasional</StatusPill>
                </td>
              </tr>
              <tr>
                <td>Ocean Freight &amp; Marine Insurance</td>
                <td>
                  <b>{formatMoney(shipment.freight + shipment.insurance, shipment.currency)}</b>
                </td>
                <td>
                  IDR{" "}
                  {formatNumber(
                    Math.round((shipment.freight + shipment.insurance) * shipment.exchangeRate),
                  )}
                </td>
                <td>
                  <StatusPill tone="amber">Estimasi Forwarder</StatusPill>
                </td>
              </tr>
              <tr className="active-row">
                <td>
                  <b>Penerimaan Pembayaran Buyer (Bank Matching)</b>
                </td>
                <td>
                  <b>{formatMoney(flow.paidAmount, shipment.currency)}</b>
                </td>
                <td>IDR {formatNumber(Math.round(flow.paidAmount * flow.finance.realizedRate))}</td>
                <td>
                  <StatusPill tone={flow.paidAmount > 0 ? "green" : "gray"}>
                    {flow.paidAmount > 0 ? `Kurs realisasi IDR ${formatNumber(flow.finance.realizedRate)}` : "Belum terealisasi"}
                  </StatusPill>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

const RBAC_ROLES: {
  id: NonNullable<Shipment["activeRbacRole"]>;
  label: string;
  scope: string;
  permissions: string[];
}[] = [
  {
    id: "owner_admin",
    label: "Owner / Direktur Ekspor",
    scope: "Akses Penuh Seluruh Modul & Persetujuan",
    permissions: [
      "Kelola Pra-Transaksi, Harga Incoterms & Approval Kontrak",
      "Ekspor Final Dokumen & Pengaturan Rekening Bank T/T",
      "Akses Penuh Audit Vault DJBC & Manajemen Tim",
    ],
  },
  {
    id: "dokumen_ops",
    label: "Staf Operasional & Dokumen Ekspor",
    scope: "Fokus Dokumen, Kepatuhan Lartas, Muatan & Logistik",
    permissions: [
      "Buat & Edit PI, SC, CI, PL, SI serta OCR Scrutiny B/L",
      "Kelola Sertifikat Karantina, e-SKA/COO & Timeline H-7 PEB",
      "Terkunci: Tidak dapat mengubah Margin Profit atau Rekening Bank",
    ],
  },
  {
    id: "finance_tax",
    label: "Keuangan, Pajak & Penagihan T/T",
    scope: "Fokus Harga Pokok, Kurs BI, Invoice & Rekonsiliasi T/T",
    permissions: [
      "Verifikasi DP 30%, Pelunasan T/T & Penerbitan Cap Scanned Copy",
      "Ekspor Dossier Audit Pajak & Kepabeanan (DJBC)",
      "Hanya-Baca pada Rencana Muatan Kontainer & Data Teknis Forwarder",
    ],
  },
  {
    id: "viewer_auditor",
    label: "Auditor / Konsultan PPJK (Read-Only)",
    scope: "Pemeriksaan Indeks Audit & Validasi HS Code / Lartas",
    permissions: [
      "Baca & Unduh Manifest Audit Vault DJBC & Riwayat Revisi",
      "Tinjau HS Code, Checklist Risiko & Draf Surat Jalan",
      "Terkunci: Tidak dapat mengubah nominal atau menghapus transaksi",
    ],
  },
];

export function SettingsView({
  user,
  shipment,
  update,
  version,
  saveState,
  activeShipmentId,
  login,
  logout,
  onUpgradeFromDemo,
  navigate,
}: {
  user:
    | ({
        name?: string | null;
        email?: string | null;
        role?: string | null;
        isDemo?: boolean;
        demoExpiresAt?: string;
      } & Partial<UserSession>)
    | null;
  shipment: Shipment;
  update?: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  version: number;
  saveState: PersistenceSaveState;
  activeShipmentId: string | null;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  onUpgradeFromDemo?: () => void;
  navigate: (screen: ScreenId) => void;
}) {
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("monthly");
  const [simDocsPerMonth, setSimDocsPerMonth] = useState<number>(45);
  const [localPlan, setLocalPlan] = useState<SubscriptionPlanSpec["id"]>(
    shipment.subscriptionPlan || "growth",
  );
  const [localRole, setLocalRole] = useState<NonNullable<Shipment["activeRbacRole"]>>(
    shipment.activeRbacRole || "owner_admin",
  );

  const selectedPlan = shipment.subscriptionPlan || localPlan;
  const selectedRole = shipment.activeRbacRole || localRole;
  const isDemo = Boolean(user?.isDemo);
  const demoRemainingMs = isDemo ? getDemoRemainingMs(user as UserSession) : 0;
  const demoRemainingLabel = isDemo ? formatDemoRemainingLabel(demoRemainingMs) : "";
  const billingPreview = useMemo(
    () => calculatePlanBilling(selectedPlan, billingCycle, simDocsPerMonth),
    [selectedPlan, billingCycle, simDocsPerMonth],
  );
  const activeRoleSpec = RBAC_ROLES.find((r) => r.id === selectedRole) ?? RBAC_ROLES[0];

  const handleSelectPlan = (planId: SubscriptionPlanSpec["id"]) => {
    setLocalPlan(planId);
    update?.("subscriptionPlan", planId);
    toast.success(`Simulasi paket diubah ke ${planId.toUpperCase()}`);
  };

  const handleSelectRole = (roleId: NonNullable<Shipment["activeRbacRole"]>) => {
    setLocalRole(roleId);
    update?.("activeRbacRole", roleId);
    const label = RBAC_ROLES.find((r) => r.id === roleId)?.label || roleId;
    toast.info(`Pratinjau hak akses RBAC: ${label}`);
  };
  const exportJson = () => {
    const blob = new Blob(
      [JSON.stringify({ shipment, version, exportedAt: new Date().toISOString() }, null, 2)],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${shipment.reference}-snapshot.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Snapshot JSON berhasil diunduh");
  };

  return (
    <div className="module-stack">
      <div className="content-grid two-thirds">
        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <span className="eyebrow">ADMIN &amp; GOVERNANCE</span>
              <h3>Sesi pengguna &amp; database workspace</h3>
            </div>
            <StatusPill tone={user ? "green" : "amber"}>
              {user ? "Terautentikasi" : "Mode Draft Lokal"}
            </StatusPill>
          </div>

          <div className="clean-kv">
            <span>Organisasi Eksportir</span>
            <b>{shipment.exporter}</b>
          </div>
          <div className="clean-kv">
            <span>Pengguna Aktif</span>
            <b>{user ? `${user.name || "Pengguna"} (${user.email || "akun aktif"})` : "Belum masuk akun"}</b>
          </div>
          <div className="clean-kv">
            <span>Mesin Database Server</span>
            <b>PostgreSQL / Supabase (RLS Diaktifkan)</b>
          </div>
          <div className="clean-kv">
            <span>Status Transaksi Aktif</span>
            <b>
              {activeShipmentId
                ? `Cloud ID terhubung · v${version} (${saveState})`
                : "Draft browser lokal"}
            </b>
          </div>

          <div className="row-actions" style={{ marginTop: 14 }}>
            {user ? (
              <button type="button" className="ghost-button" onClick={() => void logout()}>
                Keluar Sesi Akun
              </button>
            ) : (
              <button type="button" className="save-button" onClick={() => void login()}>
                Masuk ke Workspace Cloud
              </button>
            )}
            <button type="button" className="ghost-button" onClick={exportJson}>
              <Download size={14} /> Ekspor JSON Transaksi
            </button>
            <button type="button" className="ghost-button" onClick={() => navigate("transactions")}>
              Kelola Daftar Transaksi →
            </button>
          </div>
        </section>

        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <span className="eyebrow">KEAMANAN &amp; HAK AKSES</span>
              <h3>Perlindungan Workspace</h3>
            </div>
            <ShieldCheck size={18} className="panel-spark" />
          </div>
          <div className="guardrail-list">
            <div>
              <b>Row Level Security (RLS) Aktif</b>
              <p>Seluruh akses database diverifikasi melalui keanggotaan workspace di server.</p>
            </div>
            <div>
              <b>Transaksi Database Atomik</b>
              <p>Header pesanan, item barang, dan log audit disimpan secara konsisten dalam satu transaksi.</p>
            </div>
            <div>
              <b>Proteksi Kuota AI Advisor</b>
              <p>Akses AI Advisor dilindungi autentikasi sesi dan batas kuota per pengguna.</p>
            </div>
          </div>
        </section>

        {/* Fitur 4.3: Kesiapan Legalitas Entitas (KYC / KYB) */}
        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <span className="eyebrow">LEGALITAS ENTITAS (SIAP LAUNCH VPS)</span>
              <h3>Identitas Usaha &amp; Kesiapan KYC / KYB</h3>
            </div>
            <StatusPill tone="blue">KYC/OTP Diaktifkan Saat Rilis VPS</StatusPill>
          </div>
          <div className="module-stack" style={{ gap: 10 }}>
            <div className="clean-kv">
              <span>Status Verifikasi Lanjutan</span>
              <b>Draft Identitas Lokal (Verifikasi KTP/NPWP &amp; OTP Email aktif saat migrasi VPS)</b>
            </div>
            <div className="clean-kv">
              <span>NPWP Perusahaan (dari profil transaksi)</span>
              <b className="mono-code">{shipment.npwp?.trim() || "Belum dicatat"}</b>
            </div>
            <div className="clean-kv">
              <span>NIB (Nomor Induk Berusaha)</span>
              <b className="mono-code">{shipment.nib?.trim() || "Belum dicatat"}</b>
            </div>
            <p className="muted-note" style={{ marginTop: 4 }}>
              Saat peluncuran penuh di VPS, setiap pengajuan final PEB dan multi-user RBAC terlindungi oleh
              otentikasi OTP dan verifikasi legalitas KYB perusahaan.
            </p>
          </div>
        </section>

        {/* Fitur 5: Mode Demo 3 Hari Real-Time & Skema Langganan 3 Tingkat */}
        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <span className="eyebrow">STATUS LISENSI &amp; KONTRAK CLOUD</span>
              <h3>Status Langganan Enterprise &amp; Kuota Dokumen</h3>
            </div>
            <StatusPill tone="green">Akun Cloud Supabase Aktif</StatusPill>
          </div>
          <div className="module-stack" style={{ gap: 10 }}>
            <div className="clean-kv">
              <span>Status Sesi Saat Ini</span>
              <b>Akun Perusahaan Terdaftar (Cloud Sync Supabase Aktif)</b>
            </div>
            <div className="clean-kv">
              <span>Simulasi Paket Pilihan</span>
              <b>
                {billingPreview.plan.name} · Kuota {billingPreview.plan.monthlyDocQuota} dokumen/bln
              </b>
            </div>

            {isDemo && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 8,
                  background: "#fffbeb",
                  border: "1px solid #fcd34d",
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <span style={{ fontSize: 12, color: "#78350f" }}>
                  Mode Demo tidak menyimpan data ke Cloud produksi. Daftarkan akun gratis kapan saja untuk
                  sinkronisasi cloud permanen.
                </span>
                {onUpgradeFromDemo && (
                  <button type="button" className="save-button" onClick={onUpgradeFromDemo}>
                    Buat Akun / Masuk Permanen →
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Skema Langganan 3 Tingkat & Kuota Hibrida + Pratinjau RBAC */}
      <div className="content-grid two-thirds">
        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <span className="eyebrow">SKEMA LANGGANAN 3 TINGKAT (PERSONAL / GROWTH / ENTERPRISE)</span>
              <h3>Kalkulator Kuota Bulanan &amp; Ekstra Kuota Hibrida</h3>
            </div>
            <div className="clean-tabs">
              <button
                type="button"
                className={billingCycle === "monthly" ? "active" : ""}
                onClick={() => setBillingCycle("monthly")}
              >
                Bulanan
              </button>
              <button
                type="button"
                className={billingCycle === "annual" ? "active" : ""}
                onClick={() => setBillingCycle("annual")}
              >
                Tahunan (-10%)
              </button>
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginBottom: 6 }}>
              <span>Estimasi Kebutuhan Penerbitan Dokumen:</span>
              <b>{simDocsPerMonth} dokumen / bulan</b>
            </div>
            <input
              type="range"
              min={5}
              max={300}
              step={5}
              value={simDocsPerMonth}
              onChange={(e) => setSimDocsPerMonth(Number(e.target.value))}
              style={{ width: "100%" }}
            />
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
              gap: 10,
            }}
          >
            {SUBSCRIPTION_PLANS.map((plan) => {
              const est = calculatePlanBilling(plan.id, billingCycle, simDocsPerMonth);
              const active = selectedPlan === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => handleSelectPlan(plan.id)}
                  style={{
                    textAlign: "left",
                    padding: 12,
                    borderRadius: 10,
                    border: active ? "2px solid var(--brand-primary)" : "1px solid #cbd5e1",
                    background: active ? "#eff6ff" : "#ffffff",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <b style={{ fontSize: 14, color: "#0f172a" }}>{plan.name}</b>
                    {active && <StatusPill tone="green">Dipilih</StatusPill>}
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: "var(--brand-primary)", margin: "6px 0 2px" }}>
                    Rp {est.effectiveMonthlyIdr.toLocaleString("id-ID")}
                    <small style={{ fontWeight: 500, fontSize: 11, color: "#64748b" }}>/bln</small>
                  </div>
                  <div style={{ fontSize: 11.5, color: "#475569" }}>
                    Kuota: <b>{plan.monthlyDocQuota} dok/bln</b> · Maks {plan.maxUsers} user
                  </div>
                  <div style={{ fontSize: 11.5, color: "#0369a1", marginTop: 4 }}>
                    {est.extraDocsCount === 0
                      ? "Cukup dalam kuota dasar"
                      : `+${est.extraDocsCount} dok ekstra = Rp ${est.overageChargeIdr.toLocaleString("id-ID")}`}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* RBAC Role Access Control Preview */}
        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <span className="eyebrow">ROLE-BASED ACCESS CONTROL (RBAC)</span>
              <h3>Simulasi Hak Akses Peran Tim Ekspor</h3>
            </div>
            <StatusPill tone="blue">{activeRoleSpec.label.split(" ")[0]}</StatusPill>
          </div>

          <div className="module-stack" style={{ gap: 8, marginBottom: 12 }}>
            {RBAC_ROLES.map((roleItem) => {
              const active = selectedRole === roleItem.id;
              return (
                <button
                  key={roleItem.id}
                  type="button"
                  onClick={() => handleSelectRole(roleItem.id)}
                  style={{
                    textAlign: "left",
                    padding: "9px 12px",
                    borderRadius: 8,
                    border: active ? "2px solid var(--brand-primary)" : "1px solid #e2e8f0",
                    background: active ? "#eff6ff" : "#f8fafc",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: "#0f172a" }}>{roleItem.label}</div>
                  <small style={{ color: "#64748b" }}>{roleItem.scope}</small>
                </button>
              );
            })}
          </div>

          <div
            style={{
              padding: 12,
              borderRadius: 8,
              background: "#f8fafc",
              border: "1px solid #cbd5e1",
            }}
          >
            <span className="eyebrow" style={{ display: "block", marginBottom: 6 }}>
              MATRIKS IZIN PERAN AKTIF
            </span>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: "#334155", lineHeight: 1.65 }}>
              {activeRoleSpec.permissions.map((perm) => (
                <li key={perm}>{perm}</li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
