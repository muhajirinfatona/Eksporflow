import React, { useState, useRef, useEffect } from "react";
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  TrendingUp,
  Package,
  ArrowUpRight,
  Download,
  Info,
  DollarSign,
  ChevronRight,
  ChevronDown,
  Check,
  Layers,
  Sparkles,
} from "lucide-react";
import { SpaceBadge } from "./Primitives";

export type ComparisonTimeframe = "weekly" | "monthly" | "quarterly" | "semester" | "yearly";

interface PeriodDataPoint {
  id: string;
  label: string;
  fullLabel: string;
  realization: number; // in USD
  target: number; // in USD
  previousYear: number; // in USD
  unitLabel: string;
}

interface TimeframeConfig {
  id: ComparisonTimeframe;
  tabLabel: string;
  tabLabelEn: string;
  title: string;
  titleEn: string;
  subtitle: string;
  subtitleEn: string;
  badge: string;
  badgeEn: string;
  yMax: number;
  yStep: number;
  data: PeriodDataPoint[];
  commodityBreakdown: {
    name: string;
    nameEn: string;
    sharePercent: number;
    amountUsd: number;
    tone: "primary" | "success" | "warning" | "neutral";
  }[];
  insights: {
    target: { title: string; titleEn: string; desc: string; descEn: string };
    growth: { title: string; titleEn: string; desc: string; descEn: string };
    strategy: { title: string; titleEn: string; desc: string; descEn: string };
  };
}

const COMPARISON_DATASETS: Record<ComparisonTimeframe, TimeframeConfig> = {
  weekly: {
    id: "weekly",
    tabLabel: "Per Minggu (Weekly)",
    tabLabelEn: "Weekly",
    title: "Realisasi Ekspor Mingguan vs Target",
    titleEn: "Weekly Export Realization vs Target",
    subtitle: "November 2026 · Minggu 1–4 (USD)",
    subtitleEn: "November 2026 · Weeks 1–4 (USD)",
    badge: "Minggu 1 – 4 Nov 2026",
    badgeEn: "Weeks 1 – 4 Nov 2026",
    yMax: 90000,
    yStep: 18000,
    data: [
      { id: "w1", label: "M-1", fullLabel: "Minggu 1 (1–7 Nov 2026)", realization: 48500, target: 45000, previousYear: 38000, unitLabel: "4 Kontainer" },
      { id: "w2", label: "M-2", fullLabel: "Minggu 2 (8–14 Nov 2026)", realization: 56200, target: 50000, previousYear: 42000, unitLabel: "5 Kontainer" },
      { id: "w3", label: "M-3", fullLabel: "Minggu 3 (15–21 Nov 2026)", realization: 62800, target: 58000, previousYear: 46000, unitLabel: "6 Kontainer" },
      { id: "w4", label: "M-4", fullLabel: "Minggu 4 (22–28 Nov 2026)", realization: 77500, target: 67000, previousYear: 49000, unitLabel: "7 Kontainer" },
    ],
    commodityBreakdown: [
      { name: "Kopi Arabika Gayo", nameEn: "Gayo Arabica Coffee", sharePercent: 42, amountUsd: 102900, tone: "primary" },
      { name: "Udang Windu Beku", nameEn: "Frozen Black Tiger Shrimp", sharePercent: 28, amountUsd: 68600, tone: "success" },
      { name: "Organic Coconut Sugar", nameEn: "Organic Coconut Sugar", sharePercent: 18, amountUsd: 44100, tone: "primary" },
      { name: "Mebel Kayu & Rotan", nameEn: "Wood & Rattan Furniture", sharePercent: 12, amountUsd: 29400, tone: "warning" },
    ],
    insights: {
      target: {
        title: "Melampaui Target (+11.4%)",
        titleEn: "Above Target (+11.4%)",
        desc: "Realisasi $245k melampaui target $220k; tertinggi di Minggu 4 ($77.5k).",
        descEn: "$245k realized vs $220k target; Week 4 peaked at $77.5k.",
      },
      growth: {
        title: "Tumbuh +40.0% YoY",
        titleEn: "Up +40.0% YoY",
        desc: "Naik +$70k dari Nov 2025 ($175k), didorong slot reefer Busan.",
        descEn: "Up +$70k vs Nov 2025 ($175k), led by Busan reefer slots.",
      },
      strategy: {
        title: "Aksi Minggu Ini",
        titleEn: "Next Action",
        desc: "Amankan booking feeder JKT–SIN lebih awal sebelum antrean Priok padat.",
        descEn: "Book JKT–SIN feeder space early ahead of Tanjung Priok congestion.",
      },
    },
  },

  monthly: {
    id: "monthly",
    tabLabel: "Per Bulan (Monthly)",
    tabLabelEn: "Monthly",
    title: "Realisasi Ekspor Bulanan vs Target",
    titleEn: "Monthly Export Realization vs Target",
    subtitle: "Mei – Oktober 2026 (USD)",
    subtitleEn: "May – October 2026 (USD)",
    badge: "Mei – Oktober 2026",
    badgeEn: "May – October 2026",
    yMax: 260000,
    yStep: 52000,
    data: [
      { id: "m5", label: "Mei", fullLabel: "Mei 2026", realization: 140000, target: 120000, previousYear: 105000, unitLabel: "14 Shipment" },
      { id: "m6", label: "Jun", fullLabel: "Juni 2026", realization: 165000, target: 140000, previousYear: 115000, unitLabel: "16 Shipment" },
      { id: "m7", label: "Jul", fullLabel: "Juli 2026", realization: 180000, target: 160000, previousYear: 130000, unitLabel: "18 Shipment" },
      { id: "m8", label: "Agu", fullLabel: "Agustus 2026", realization: 195000, target: 180000, previousYear: 145000, unitLabel: "19 Shipment" },
      { id: "m9", label: "Sep", fullLabel: "September 2026", realization: 210000, target: 200000, previousYear: 160000, unitLabel: "21 Shipment" },
      { id: "m10", label: "Okt", fullLabel: "Oktober 2026", realization: 245000, target: 220000, previousYear: 175000, unitLabel: "25 Shipment" },
    ],
    commodityBreakdown: [
      { name: "Kopi Arabika Gayo", nameEn: "Gayo Arabica Coffee", sharePercent: 42, amountUsd: 476700, tone: "primary" },
      { name: "Udang Windu Beku", nameEn: "Frozen Black Tiger Shrimp", sharePercent: 28, amountUsd: 317800, tone: "success" },
      { name: "Organic Coconut Sugar", nameEn: "Organic Coconut Sugar", sharePercent: 18, amountUsd: 204300, tone: "primary" },
      { name: "Mebel Kayu & Rotan", nameEn: "Wood & Rattan Furniture", sharePercent: 12, amountUsd: 136200, tone: "warning" },
    ],
    insights: {
      target: {
        title: "Melampaui Target (+11.3%)",
        titleEn: "Above Target (+11.3%)",
        desc: "Total $1.14M melampaui target $1.02M; tertinggi di Oktober ($245k).",
        descEn: "$1.14M realized vs $1.02M target; October peaked at $245k.",
      },
      growth: {
        title: "Tumbuh +36.7% YoY",
        titleEn: "Up +36.7% YoY",
        desc: "Naik +$305k dari 2025 ($830k) berkat buyer baru Belanda & Korea.",
        descEn: "Up +$305k vs 2025 ($830k) from new Netherlands & Korea buyers.",
      },
      strategy: {
        title: "Fokus Q4",
        titleEn: "Q4 Priority",
        desc: "Kopi & Udang sumbang 70% omzet; kunci slot reefer & 40HC lebih awal.",
        descEn: "Coffee & Shrimp drive 70% of revenue; lock reefer & 40HC slots early.",
      },
    },
  },

  quarterly: {
    id: "quarterly",
    tabLabel: "Per 3 Bulan (Kuartal / Q1–Q4)",
    tabLabelEn: "Quarterly (3 Months)",
    title: "Realisasi Ekspor Kuartalan vs Target",
    titleEn: "Quarterly Export Realization vs Target",
    subtitle: "Kuartal Q1 – Q4 2026 (USD)",
    subtitleEn: "Quarters Q1 – Q4 2026 (USD)",
    badge: "Q1 – Q4 2026",
    badgeEn: "Q1 – Q4 2026",
    yMax: 760000,
    yStep: 152000,
    data: [
      { id: "q1", label: "Q1", fullLabel: "Kuartal 1 (Jan–Mar 2026)", realization: 380000, target: 350000, previousYear: 280000, unitLabel: "38 Pengapalan" },
      { id: "q2", label: "Q2", fullLabel: "Kuartal 2 (Apr–Jun 2026)", realization: 475000, target: 420000, previousYear: 345000, unitLabel: "47 Pengapalan" },
      { id: "q3", label: "Q3", fullLabel: "Kuartal 3 (Jul–Sep 2026)", realization: 585000, target: 540000, previousYear: 435000, unitLabel: "58 Pengapalan" },
      { id: "q4", label: "Q4*", fullLabel: "Kuartal 4 (Okt–Des 2026 Est.)", realization: 710000, target: 650000, previousYear: 510000, unitLabel: "70 Pengapalan" },
    ],
    commodityBreakdown: [
      { name: "Kopi Arabika Gayo", nameEn: "Gayo Arabica Coffee", sharePercent: 44, amountUsd: 946000, tone: "primary" },
      { name: "Udang Windu Beku", nameEn: "Frozen Black Tiger Shrimp", sharePercent: 27, amountUsd: 580500, tone: "success" },
      { name: "Organic Coconut Sugar", nameEn: "Organic Coconut Sugar", sharePercent: 17, amountUsd: 365500, tone: "primary" },
      { name: "Mebel Kayu & Rotan", nameEn: "Wood & Rattan Furniture", sharePercent: 12, amountUsd: 258000, tone: "warning" },
    ],
    insights: {
      target: {
        title: "Ketercapaian Rata-rata 109.8%",
        titleEn: "109.8% Avg. Attainment",
        desc: "Semua kuartal di atas target; YTD $2.15M vs target $1.96M.",
        descEn: "Every quarter topped target; YTD $2.15M vs $1.96M plan.",
      },
      growth: {
        title: "Naik Stabil +21.4% QoQ",
        titleEn: "Steady +21.4% QoQ",
        desc: "Tumbuh dari $380k (Q1) ke est. $710k (Q4) lewat ekspansi Uni Eropa.",
        descEn: "Grew from $380k (Q1) to est. $710k (Q4) via EU expansion.",
      },
      strategy: {
        title: "Prioritas Berikutnya",
        titleEn: "Next Priority",
        desc: "Kunci hedging USD/IDR & ubah order Jepang jadi kontrak tahunan.",
        descEn: "Lock USD/IDR FX forward & convert Japan orders to annual contracts.",
      },
    },
  },

  semester: {
    id: "semester",
    tabLabel: "Per Semester (6 Bulan)",
    tabLabelEn: "Semi-Annual (6 Months)",
    title: "Realisasi Ekspor Semesteran vs Target",
    titleEn: "Semi-Annual Export Realization vs Target",
    subtitle: "Semester I vs Semester II 2026 (USD)",
    subtitleEn: "Semester I vs Semester II 2026 (USD)",
    badge: "Semester I & II 2026",
    badgeEn: "Semester I & II 2026",
    yMax: 1400000,
    yStep: 280000,
    data: [
      { id: "s1", label: "Semester I", fullLabel: "Semester I (Jan – Jun 2026)", realization: 855000, target: 770000, previousYear: 625000, unitLabel: "85 Kontainer" },
      { id: "s2", label: "Semester II*", fullLabel: "Semester II (Jul – Des 2026 Est.)", realization: 1295000, target: 1190000, previousYear: 945000, unitLabel: "128 Kontainer" },
    ],
    commodityBreakdown: [
      { name: "Kopi Arabika Gayo", nameEn: "Gayo Arabica Coffee", sharePercent: 43, amountUsd: 924500, tone: "primary" },
      { name: "Udang Windu Beku", nameEn: "Frozen Black Tiger Shrimp", sharePercent: 28, amountUsd: 602000, tone: "success" },
      { name: "Organic Coconut Sugar", nameEn: "Organic Coconut Sugar", sharePercent: 17, amountUsd: 365500, tone: "primary" },
      { name: "Mebel Kayu & Rotan", nameEn: "Wood & Rattan Furniture", sharePercent: 12, amountUsd: 258000, tone: "warning" },
    ],
    insights: {
      target: {
        title: "Semester II Naik +51.5%",
        titleEn: "Semester II Up +51.5%",
        desc: "S2 capai $1.30M, didorong panen raya kopi & kuota cold-storage Korea.",
        descEn: "S2 hit $1.30M on peak coffee harvest & Korea cold-storage quota.",
      },
      growth: {
        title: "Target & DHE Terpenuhi",
        titleEn: "Targets & DHE Compliant",
        desc: "S1 (111.0%) & S2 (108.8%) lampaui target; DHE 30% patuh PP 36/2023.",
        descEn: "S1 (111.0%) & S2 (108.8%) beat targets; 30% DHE complies with PP 36/2023.",
      },
      strategy: {
        title: "Fokus 2027",
        titleEn: "2027 Focus",
        desc: "Optimalkan COO Form D & IJEPA agar buyer dapat tarif bea masuk 0%.",
        descEn: "Use COO Form D & IJEPA to secure 0% import tariffs for buyers.",
      },
    },
  },

  yearly: {
    id: "yearly",
    tabLabel: "Per Tahun (Tahunan / Multi-Year)",
    tabLabelEn: "Yearly (Multi-Year)",
    title: "Tren Ekspor Tahunan vs Target",
    titleEn: "Annual Export Trend vs Target",
    subtitle: "Realisasi & Rencana 2023 – 2027 (USD)",
    subtitleEn: "Actuals & Plan 2023 – 2027 (USD)",
    badge: "Tren 2023 – 2027",
    badgeEn: "2023 – 2027 Trend",
    yMax: 3000000,
    yStep: 600000,
    data: [
      { id: "y23", label: "2023", fullLabel: "Tahun 2023 (Realisasi Historis)", realization: 980000, target: 950000, previousYear: 750000, unitLabel: "98 Shipment" },
      { id: "y24", label: "2024", fullLabel: "Tahun 2024 (Realisasi Historis)", realization: 1250000, target: 1200000, previousYear: 980000, unitLabel: "125 Shipment" },
      { id: "y25", label: "2025", fullLabel: "Tahun 2025 (Realisasi Penuh)", realization: 1570000, target: 1500000, previousYear: 1250000, unitLabel: "157 Shipment" },
      { id: "y26", label: "2026*", fullLabel: "Tahun 2026 (Berjalan & Est.)", realization: 2150000, target: 1960000, previousYear: 1570000, unitLabel: "213 Shipment" },
      { id: "y27", label: "2027*", fullLabel: "Tahun 2027 (Target RKAP)", realization: 2800000, target: 2800000, previousYear: 2150000, unitLabel: "280 Target" },
    ],
    commodityBreakdown: [
      { name: "Kopi Arabika Gayo", nameEn: "Gayo Arabica Coffee", sharePercent: 45, amountUsd: 3937500, tone: "primary" },
      { name: "Udang Windu Beku", nameEn: "Frozen Black Tiger Shrimp", sharePercent: 26, amountUsd: 2275000, tone: "success" },
      { name: "Organic Coconut Sugar", nameEn: "Organic Coconut Sugar", sharePercent: 17, amountUsd: 1487500, tone: "primary" },
      { name: "Mebel Kayu & Rotan", nameEn: "Wood & Rattan Furniture", sharePercent: 12, amountUsd: 1050000, tone: "warning" },
    ],
    insights: {
      target: {
        title: "CAGR +30.0% per Tahun",
        titleEn: "+30.0% Annual CAGR",
        desc: "Tumbuh konsisten dari $980k (2023) ke est. $2.15M (2026).",
        descEn: "Grew steadily from $980k (2023) to est. $2.15M (2026).",
      },
      growth: {
        title: "Demurrage Turun 92%",
        titleEn: "Demurrage Cut 92%",
        desc: "Otomatisasi dokumen ekspor menghemat rata-rata $18.4k per kuartal.",
        descEn: "Automated trade docs save an average of $18.4k per quarter.",
      },
      strategy: {
        title: "Target 2027: $2.80M",
        titleEn: "2027 Target: $2.80M",
        desc: "Fokus sertifikasi Fairtrade & BRCGS untuk retail Inggris & Jerman.",
        descEn: "Target Fairtrade & BRCGS certifications for UK & German retail.",
      },
    },
  },
};

function formatCompactUsd(num: number): string {
  if (num >= 1000000) return `$${(num / 1000000).toFixed(2)}M`;
  if (num >= 1000) return `$${Math.round(num / 1000)}k`;
  return `$${num.toLocaleString("en-US")}`;
}

function formatFullUsd(num: number): string {
  return `$${num.toLocaleString("en-US")}`;
}

const TIMEFRAME_OPTIONS: {
  id: ComparisonTimeframe;
  label: string;
  labelEn: string;
  periodDesc: string;
  periodDescEn: string;
  badge: string;
  badgeEn: string;
}[] = [
  {
    id: "weekly",
    label: "Per Minggu (Weekly)",
    labelEn: "Weekly",
    periodDesc: "Siklus 4 Minggu (November 2026)",
    periodDescEn: "4-Week Cycle (Nov 2026)",
    badge: "Minggu 1 – 4",
    badgeEn: "Weeks 1 – 4",
  },
  {
    id: "monthly",
    label: "Per Bulan (Monthly)",
    labelEn: "Monthly",
    periodDesc: "Semester II (Mei – Oktober 2026)",
    periodDescEn: "Semester II (May – Oct 2026)",
    badge: "6 Bulan",
    badgeEn: "6 Months",
  },
  {
    id: "quarterly",
    label: "Per 3 Bulan (Kuartal / Q1–Q4)",
    labelEn: "Quarterly (3 Months)",
    periodDesc: "Tahun 2026 (Triwulan Q1 – Q4)",
    periodDescEn: "Year 2026 (Quarters Q1 – Q4)",
    badge: "4 Kuartal",
    badgeEn: "4 Quarters",
  },
  {
    id: "semester",
    label: "Per Semester (6 Bulan)",
    labelEn: "Semi-Annual (6 Months)",
    periodDesc: "Semester I vs Semester II 2026",
    periodDescEn: "Semester I vs Semester II 2026",
    badge: "2 Semester",
    badgeEn: "2 Semesters",
  },
  {
    id: "yearly",
    label: "Per Tahun (Tahunan / Multi-Year)",
    labelEn: "Yearly (Multi-Year)",
    periodDesc: "Tren Historis & Rencana (2023 – 2027)",
    periodDescEn: "Historical Trend & Plan (2023 – 2027)",
    badge: "5 Tahun",
    badgeEn: "5 Years",
  },
];

export function ExportComparisonAnalytics({ isEn = false }: { isEn?: boolean }) {
  const [activeTimeframe, setActiveTimeframe] = useState<ComparisonTimeframe>("monthly");
  const [hoveredPointId, setHoveredPointId] = useState<string | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Click outside and Esc key listener to close dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsDropdownOpen(false);
      }
    }
    if (isDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isDropdownOpen]);

  const currentConfig = COMPARISON_DATASETS[activeTimeframe];

  // Calculate totals for active timeframe
  const totalRealization = currentConfig.data.reduce((sum, d) => sum + d.realization, 0);
  const totalTarget = currentConfig.data.reduce((sum, d) => sum + d.target, 0);
  const totalPreviousYear = currentConfig.data.reduce((sum, d) => sum + d.previousYear, 0);

  const attainmentPercent = totalTarget > 0 ? ((totalRealization / totalTarget) * 100).toFixed(1) : "0";
  const yoyPercent = totalPreviousYear > 0 ? (((totalRealization - totalPreviousYear) / totalPreviousYear) * 100).toFixed(1) : "0";
  const varianceUsd = totalRealization - totalTarget;

  // Active or hovered data point (default to last point)
  const activePoint = currentConfig.data.find((d) => d.id === hoveredPointId) || currentConfig.data[currentConfig.data.length - 1];

  // SVG Chart Dimensions
  const svgWidth = 840;
  const svgHeight = 280;
  const paddingLeft = 65;
  const paddingRight = 30;
  const paddingTop = 35;
  const paddingBottom = 45;
  const plotWidth = svgWidth - paddingLeft - paddingRight;
  const plotHeight = svgHeight - paddingTop - paddingBottom;
  const baseY = paddingTop + plotHeight;

  // Grid steps (5 horizontal lines)
  const gridSteps = 5;
  const stepValue = currentConfig.yMax / gridSteps;
  const gridLines = Array.from({ length: gridSteps + 1 }, (_, i) => {
    const val = currentConfig.yMax - i * stepValue;
    const y = paddingTop + (i * plotHeight) / gridSteps;
    return { val, y };
  });

  const numItems = currentConfig.data.length;
  const groupWidth = plotWidth / numItems;
  const barWidth = Math.min(22, Math.max(12, groupWidth * 0.22));
  const barSpacing = Math.min(5, barWidth * 0.25);

  return (
    <div className="space-crm-container" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* CARD UTAMA ANALITIK PERBANDINGAN */}
      <div
        className="space-chart-card"
        style={{
          padding: "24px",
          background: "#FFFFFF",
          borderRadius: 14,
          border: "1px solid #E2E8F0",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04), 0 4px 12px rgba(15, 23, 42, 0.03)",
        }}
      >
        {/* HEADER SECTION DENGAN DROPDOWN WAKTU */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 14, borderBottom: "1px solid #F1F5F9", paddingBottom: 16 }}>
          <div style={{ flex: "1 1 380px", minWidth: 260 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: "#EFF6FF",
                  border: "1px solid #DBEAFE",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#2563EB",
                  flexShrink: 0,
                }}
              >
                <BarChart3 size={18} />
              </div>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "#0F172A", letterSpacing: "-0.01em" }}>
                {isEn ? currentConfig.titleEn : currentConfig.title}
              </h3>
            </div>
            <p style={{ margin: 0, color: "#64748B", fontSize: "13px", lineHeight: 1.4, paddingLeft: 40 }}>
              {isEn ? currentConfig.subtitleEn : currentConfig.subtitle}
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", flexShrink: 0 }}>
            {/* DROPDOWN FILTER PERIODE (PERSIS SEPERTI PILIH TANGGAL) */}
            <div ref={dropdownRef} style={{ position: "relative" }}>
              <button
                type="button"
                onClick={() => setIsDropdownOpen((prev) => !prev)}
                aria-expanded={isDropdownOpen}
                aria-haspopup="listbox"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  background: isDropdownOpen ? "#F8FAFC" : "#FFFFFF",
                  border: isDropdownOpen ? "1.5px solid #2563EB" : "1px solid #CBD5E1",
                  borderRadius: 8,
                  padding: "8px 16px",
                  fontSize: "13.5px",
                  fontWeight: 500,
                  color: "#0F172A",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  boxShadow: isDropdownOpen
                    ? "0 0 0 3px rgba(37, 99, 235, 0.12)"
                    : "0 1px 2px rgba(15, 23, 42, 0.04)",
                  transition: "all 0.15s ease",
                }}
                title={
                  isEn
                    ? "Select comparison timeframe (weekly, monthly, quarterly, semester, yearly)"
                    : "Pilih rentang waktu perbandingan (mingguan, bulanan, kuartal, semester, tahunan)"
                }
              >
                <Calendar size={15} style={{ color: "#2563EB" }} />
                <span>
                  <span style={{ fontWeight: 600, color: "#64748B", marginRight: 5 }}>
                    {isEn ? "Period:" : "Periode:"}
                  </span>
                  <strong style={{ fontWeight: 600, color: "#0F172A" }}>
                    {isEn ? currentConfig.tabLabelEn : currentConfig.tabLabel}
                  </strong>
                </span>
                <ChevronDown
                  size={13}
                  style={{
                    color: "#64748B",
                    transform: isDropdownOpen ? "rotate(180deg)" : "none",
                    transition: "transform 0.15s ease",
                  }}
                />
              </button>

              {/* Popover Menu Dropdown */}
              {isDropdownOpen && (
                <div
                  role="listbox"
                  style={{
                    position: "absolute",
                    top: "calc(100% + 6px)",
                    left: 0,
                    width: 320,
                    maxWidth: "92vw",
                    background: "#FFFFFF",
                    border: "1px solid #CBD5E1",
                    borderRadius: 10,
                    boxShadow:
                      "0 12px 28px -4px rgba(15, 23, 42, 0.14), 0 4px 10px rgba(15, 23, 42, 0.06)",
                    zIndex: 100,
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                  }}
                >
                    {/* Header Label Popover */}
                    <div
                      style={{
                        padding: "10px 14px 6px",
                        borderBottom: "1px solid #F1F5F9",
                        background: "#F8FAFC",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "10.5px",
                          fontWeight: 700,
                          color: "#64748B",
                          textTransform: "uppercase",
                          letterSpacing: "0.06em",
                        }}
                      >
                        {isEn ? "Comparison Timeframe" : "Rentang Waktu Perbandingan"}
                      </span>
                      <span style={{ fontSize: "10px", color: "#94A3B8" }}>
                        5 {isEn ? "Presets" : "Pilihan"}
                      </span>
                    </div>

                    {/* Options List */}
                    <div style={{ padding: "6px", display: "flex", flexDirection: "column", gap: 3 }}>
                      {TIMEFRAME_OPTIONS.map((opt) => {
                        const isActive = activeTimeframe === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="option"
                            aria-selected={isActive}
                            onClick={() => {
                              setActiveTimeframe(opt.id);
                              setHoveredPointId(null);
                              setIsDropdownOpen(false);
                            }}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              padding: "8px 10px",
                              borderRadius: 7,
                              border: isActive ? "1px solid #BFDBFE" : "1px solid transparent",
                              background: isActive ? "#EFF6FF" : "transparent",
                              cursor: "pointer",
                              textAlign: "left",
                              transition: "all 0.12s ease",
                            }}
                            onMouseEnter={(e) => {
                              if (!isActive) e.currentTarget.style.background = "#F8FAFC";
                            }}
                            onMouseLeave={(e) => {
                              if (!isActive) e.currentTarget.style.background = "transparent";
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "flex-start", gap: 9 }}>
                              <Calendar
                                size={14}
                                style={{
                                  color: isActive ? "#2563EB" : "#94A3B8",
                                  marginTop: 2,
                                  flexShrink: 0,
                                }}
                              />
                              <div>
                                <div
                                  style={{
                                    fontSize: "13.5px",
                                    fontWeight: isActive ? 700 : 500,
                                    color: isActive ? "#1D4ED8" : "#1E293B",
                                    lineHeight: 1.3,
                                  }}
                                >
                                  {isEn ? opt.labelEn : opt.label}
                                </div>
                                <div style={{ fontSize: "12px", color: "#64748B", marginTop: 2 }}>
                                  {isEn ? opt.periodDescEn : opt.periodDesc}
                                </div>
                              </div>
                            </div>

                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                              <span
                                style={{
                                  fontSize: "11.5px",
                                  fontWeight: 600,
                                  padding: "2px 8px",
                                  borderRadius: 99,
                                  background: isActive ? "#DBEAFE" : "#F1F5F9",
                                  color: isActive ? "#1E40AF" : "#64748B",
                                }}
                              >
                                {isEn ? opt.badgeEn : opt.badge}
                              </span>
                              {isActive ? (
                                <Check size={14} style={{ color: "#2563EB", strokeWidth: 2.5 }} />
                              ) : (
                                <span style={{ width: 14 }} />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Helper Footer Popover */}
                    <div
                      style={{
                        padding: "7px 12px",
                        background: "#F8FAFC",
                        borderTop: "1px solid #F1F5F9",
                        fontSize: "11px",
                        color: "#64748B",
                        display: "flex",
                        alignItems: "center",
                        gap: 5,
                      }}
                    >
                      <Info size={11} style={{ color: "#94A3B8" }} />
                      <span>
                        {isEn
                          ? "Updates chart, metrics & insights instantly"
                          : "Memperbarui grafik, metrik & analisa seketika"}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Status Badge */}
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "6px 12px",
                  borderRadius: 8,
                  background: "#F0FDF4",
                  border: "1px solid #DCFCE7",
                  color: "#15803D",
                  fontSize: "12px",
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                }}
              >
                <CheckCircle2 size={13} />
                {isEn ? currentConfig.badgeEn : currentConfig.badge}
              </span>
            </div>
          </div>

        {/* GRAFIK UTAMA: HIGH-RESOLUTION SVG CHART DENGAN HOVER & TOOLTIP */}
        <div style={{ marginTop: 14, background: "#FAFBFD", border: "1px solid #E2E8F0", borderRadius: 12, padding: "16px 20px 12px 14px", position: "relative" }}>
          {/* LEGEND DI ATAS GRAFIK */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: "12px", color: "#334155" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <span style={{ width: 12, height: 12, borderRadius: 3, background: "#2563EB", display: "inline-block" }} />
                <span style={{ fontWeight: 600 }}>{isEn ? "Actual Realization" : "Realisasi Ekspor 2026"}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <span style={{ width: 12, height: 12, borderRadius: 3, background: "#10B981", display: "inline-block" }} />
                <span style={{ fontWeight: 600 }}>{isEn ? "Corporate Target" : "Target Perusahaan"}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <span style={{ width: 12, height: 12, borderRadius: 3, background: "#CBD5E1", display: "inline-block" }} />
                <span style={{ fontWeight: 600 }}>{isEn ? "Previous Year (2025)" : "Tahun Lalu (2025)"}</span>
              </div>
            </div>

            <div style={{ fontSize: "11px", color: "#64748B", display: "flex", alignItems: "center", gap: 4 }}>
              <Info size={12} />
              <span>{isEn ? "Hover bar to inspect specific period metrics" : "Arahkan kursor pada batang untuk melihat detail"}</span>
            </div>
          </div>

          {/* SVG RENDERING */}
          <div style={{ width: "100%", height: 300, position: "relative" }}>
            <svg width="100%" height="100%" viewBox={`0 0 ${svgWidth} ${svgHeight}`} preserveAspectRatio="none">
              <defs>
                <linearGradient id="realizationGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3B82F6" />
                  <stop offset="100%" stopColor="#1D4ED8" />
                </linearGradient>
                <linearGradient id="targetGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34D399" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
                <linearGradient id="prevGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#E2E8F0" />
                  <stop offset="100%" stopColor="#94A3B8" />
                </linearGradient>
              </defs>

              {/* Grid lines horizontal & Y-Axis Labels */}
              {gridLines.map((gl) => (
                <g key={gl.val}>
                  <line
                    x1={paddingLeft}
                    y1={gl.y}
                    x2={svgWidth - paddingRight}
                    y2={gl.y}
                    stroke="#E2E8F0"
                    strokeWidth={gl.val === 0 ? 1.5 : 1}
                    strokeDasharray={gl.val === 0 ? "none" : "3 4"}
                  />
                  <text
                    x={paddingLeft - 10}
                    y={gl.y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fill="#64748B"
                    fontWeight="600"
                  >
                    {formatCompactUsd(gl.val)}
                  </text>
                </g>
              ))}

              {/* Grouped Bars per Data Point */}
              {currentConfig.data.map((item, idx) => {
                const groupCenterX = paddingLeft + (idx + 0.5) * groupWidth;
                const isHovered = hoveredPointId === item.id;

                const hPrev = Math.max(3, (item.previousYear / currentConfig.yMax) * plotHeight);
                const hTgt = Math.max(3, (item.target / currentConfig.yMax) * plotHeight);
                const hReal = Math.max(3, (item.realization / currentConfig.yMax) * plotHeight);

                const xPrev = groupCenterX - (barWidth * 1.5 + barSpacing);
                const xTgt = groupCenterX - barWidth * 0.5;
                const xReal = groupCenterX + (barWidth * 0.5 + barSpacing);

                const attainment = ((item.realization / item.target) * 100).toFixed(0);

                return (
                  <g
                    key={item.id}
                    onMouseEnter={() => setHoveredPointId(item.id)}
                    onMouseLeave={() => setHoveredPointId(null)}
                    style={{ cursor: "pointer" }}
                  >
                    {/* Hover highlight background column */}
                    {isHovered && (
                      <rect
                        x={paddingLeft + idx * groupWidth}
                        y={paddingTop}
                        width={groupWidth}
                        height={plotHeight}
                        fill="#EFF6FF"
                        opacity="0.45"
                        rx="6"
                      />
                    )}

                    {/* Bar 1: Previous Year (Slate) */}
                    <rect
                      x={xPrev}
                      y={baseY - hPrev}
                      width={barWidth}
                      height={hPrev}
                      fill={isHovered ? "#94A3B8" : "url(#prevGradient)"}
                      rx="3"
                    >
                      <title>{isEn ? `Previous Year: $${item.previousYear.toLocaleString()}` : `Tahun Lalu: $${item.previousYear.toLocaleString()}`}</title>
                    </rect>

                    {/* Bar 2: Target (Emerald) */}
                    <rect
                      x={xTgt}
                      y={baseY - hTgt}
                      width={barWidth}
                      height={hTgt}
                      fill={isHovered ? "#059669" : "url(#targetGradient)"}
                      rx="3"
                    >
                      <title>{isEn ? `Target: $${item.target.toLocaleString()}` : `Target: $${item.target.toLocaleString()}`}</title>
                    </rect>

                    {/* Bar 3: Realization (Royal Blue) */}
                    <rect
                      x={xReal}
                      y={baseY - hReal}
                      width={barWidth}
                      height={hReal}
                      fill={isHovered ? "#1D4ED8" : "url(#realizationGradient)"}
                      rx="3"
                      filter={isHovered ? "drop-shadow(0 2px 5px rgba(29, 78, 216, 0.4))" : undefined}
                    >
                      <title>{isEn ? `Realization: $${item.realization.toLocaleString()}` : `Realisasi: $${item.realization.toLocaleString()}`}</title>
                    </rect>

                    {/* Floating Value Tag above Realization Bar */}
                    <text
                      x={xReal + barWidth / 2}
                      y={baseY - hReal - 7}
                      textAnchor="middle"
                      fontSize={isHovered ? "11.5" : "10"}
                      fill="#1E40AF"
                      fontWeight="800"
                    >
                      {formatCompactUsd(item.realization)}
                    </text>

                    {/* X-Axis Label */}
                    <text
                      x={groupCenterX}
                      y={baseY + 18}
                      textAnchor="middle"
                      fontSize="12"
                      fill={isHovered ? "#0F172A" : "#334155"}
                      fontWeight={isHovered ? "700" : "600"}
                    >
                      {item.label}
                    </text>

                    {/* Sub-label (Ketercapaian % atau Unit) */}
                    <text
                      x={groupCenterX}
                      y={baseY + 32}
                      textAnchor="middle"
                      fontSize="10"
                      fill={Number(attainment) >= 100 ? "#16A34A" : "#64748B"}
                      fontWeight="600"
                    >
                      {attainment}% Tgt
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* ACTIVE HOVER DETAIL PANEL (INFO CARD) */}
          {activePoint && (
            <div
              style={{
                marginTop: 10,
                background: "#FFFFFF",
                border: "1px solid #DBEAFE",
                borderRadius: 8,
                padding: "10px 14px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 12,
                boxShadow: "0 1px 4px rgba(37, 99, 235, 0.08)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: "#2563EB",
                  }}
                />
                <span style={{ fontWeight: 700, color: "#0F172A", fontSize: "13px" }}>
                  {activePoint.fullLabel}:
                </span>
                <span style={{ color: "#64748B", fontSize: "12px" }}>
                  {activePoint.unitLabel}
                </span>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: "12.5px" }}>
                <span>
                  <strong style={{ color: "#2563EB" }}>{isEn ? "Realization:" : "Realisasi:"}</strong> {formatFullUsd(activePoint.realization)} USD
                </span>
                <span>
                  <strong style={{ color: "#059669" }}>{isEn ? "Target:" : "Target:"}</strong> {formatFullUsd(activePoint.target)} USD
                </span>
                <span>
                  <strong style={{ color: "#64748B" }}>{isEn ? "Previous Year:" : "Tahun Lalu:"}</strong> {formatFullUsd(activePoint.previousYear)} USD
                </span>
                <span
                  style={{
                    padding: "2px 8px",
                    borderRadius: 4,
                    fontSize: "11.5px",
                    fontWeight: 700,
                    background: activePoint.realization >= activePoint.target ? "#DCFCE7" : "#FEF3C7",
                    color: activePoint.realization >= activePoint.target ? "#15803D" : "#B45309",
                  }}
                >
                  {activePoint.realization >= activePoint.target
                    ? isEn ? "✓ Outperforms Target" : "✓ Melampaui Target"
                    : isEn ? "Under Target" : "Di Bawah Target"}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* DISTRIBUSI KOMODITAS TERKAIT PERIODE (COMMODITY BREAKDOWN) */}
        <div style={{ marginTop: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <Package size={16} color="#2563EB" />
            <span style={{ fontSize: "13.5px", fontWeight: 700, color: "#1E293B" }}>
              {isEn ? "Commodity Revenue Contribution in Selected Period" : "Kontribusi Komoditas Ekspor pada Periode Ini"}
            </span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 14 }}>
            {currentConfig.commodityBreakdown.map((item, idx) => (
              <div
                key={idx}
                style={{
                  background: "#F8FAFC",
                  padding: "14px 16px",
                  borderRadius: 10,
                  border: "1px solid #E2E8F0",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "13.5px" }}>
                  <span style={{ fontWeight: 600, color: "#0F172A", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {isEn ? item.nameEn : item.name}
                  </span>
                  <span style={{ fontWeight: 700, color: "#0F172A" }}>
                    {item.sharePercent}%
                  </span>
                </div>
                <div style={{ width: "100%", height: 6, background: "#E2E8F0", borderRadius: 99, overflow: "hidden" }}>
                  <div
                    style={{
                      width: `${item.sharePercent}%`,
                      height: "100%",
                      borderRadius: 99,
                      background: "#2563EB",
                    }}
                  />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "#64748B" }}>
                  <span style={{ fontWeight: 500 }}>{formatFullUsd(item.amountUsd)} USD</span>
                  <span>{item.sharePercent}% {isEn ? "share" : "kontribusi"}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* KESIMPULAN & ANALISIS EKSEKUTIF BERDASARKAN PERIODE PILIHAN */}
        <div
          style={{
            marginTop: 10,
            background: "#F8FAFC",
            border: "1px solid #E2E8F0",
            borderRadius: 12,
            padding: "20px 22px",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <TrendingUp size={17} color="#2563EB" />
              <h4 style={{ margin: 0, fontSize: 15.5, fontWeight: 700, color: "#0F172A" }}>
                {isEn ? "Key Takeaways" : "Kesimpulan Kinerja"}
              </h4>
            </div>
            <SpaceBadge tone="primary">
              {isEn ? currentConfig.badgeEn : currentConfig.badge}
            </SpaceBadge>
          </div>

          {/* Ringkasan Data Periode Terintegrasi di Dalam Kesimpulan */}
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: 10,
              padding: "14px 18px",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: 16,
            }}
          >
            {/* Ringkasan 1: Total Realisasi */}
            <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={{ fontSize: "12px", color: "#64748B", fontWeight: 500 }}>
                {isEn ? "Total Export Realization" : "Total Realisasi Ekspor"}
              </span>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ fontSize: "18px", fontWeight: 700, color: "#0F172A", fontVariantNumeric: "tabular-nums" }}>
                  {formatFullUsd(totalRealization)}
                </strong>
                <span
                  style={{
                    fontSize: "11.5px",
                    fontWeight: 600,
                    color: varianceUsd >= 0 ? "#15803D" : "#B91C1C",
                  }}
                >
                  {varianceUsd >= 0 ? `+${formatCompactUsd(varianceUsd)}` : formatCompactUsd(varianceUsd)} vs Target
                </span>
              </div>
            </div>

            {/* Ringkasan 2: Ketercapaian Target */}
            <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={{ fontSize: "12px", color: "#64748B", fontWeight: 500 }}>
                {isEn ? "Target Attainment" : "Ketercapaian Target"}
              </span>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ fontSize: "18px", fontWeight: 700, color: Number(attainmentPercent) >= 100 ? "#15803D" : "#1D4ED8", fontVariantNumeric: "tabular-nums" }}>
                  {attainmentPercent}%
                </strong>
                <span style={{ fontSize: "12px", color: "#64748B" }}>
                  Target {formatFullUsd(totalTarget)}
                </span>
              </div>
            </div>

            {/* Ringkasan 3: Pertumbuhan YoY */}
            <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={{ fontSize: "12px", color: "#64748B", fontWeight: 500 }}>
                {isEn ? "YoY Period Growth" : "Pertumbuhan Periode YoY"}
              </span>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ fontSize: "18px", fontWeight: 700, color: "#15803D", fontVariantNumeric: "tabular-nums" }}>
                  +{yoyPercent}%
                </strong>
                <span style={{ fontSize: "12px", color: "#64748B" }}>
                  +{formatCompactUsd(totalRealization - totalPreviousYear)} (vs 2025: {formatCompactUsd(totalPreviousYear)})
                </span>
              </div>
            </div>

            {/* Ringkasan 4: Komoditas Terbesar */}
            <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
              <span style={{ fontSize: "12px", color: "#64748B", fontWeight: 500 }}>
                {isEn ? "Top Export Commodity" : "Komoditas Terbesar"}
              </span>
              <div style={{ display: "flex", alignItems: "baseline", gap: 6, flexWrap: "wrap" }}>
                <strong style={{ fontSize: "15px", fontWeight: 700, color: "#0F172A" }}>
                  {isEn ? currentConfig.commodityBreakdown[0]?.nameEn : currentConfig.commodityBreakdown[0]?.name}
                </strong>
                <span style={{ fontSize: "12px", color: "#64748B" }}>
                  {currentConfig.commodityBreakdown[0]?.sharePercent}% · {formatFullUsd(currentConfig.commodityBreakdown[0]?.amountUsd || 0)}
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 12 }}>
            {/* Insight 1: Ketercapaian Target */}
            <div style={{ background: "#FFFFFF", padding: "13px 15px", borderRadius: 10, border: "1px solid #E2E8F0" }}>
              <span style={{ fontSize: "13px", fontWeight: 700, color: "#059669", display: "flex", alignItems: "center", gap: 6 }}>
                <CheckCircle2 size={15} />
                {isEn ? currentConfig.insights.target.titleEn : currentConfig.insights.target.title}
              </span>
              <p style={{ margin: "6px 0 0 0", fontSize: "12.5px", color: "#475569", lineHeight: 1.45 }}>
                {isEn ? currentConfig.insights.target.descEn : currentConfig.insights.target.desc}
              </p>
            </div>

            {/* Insight 2: Pertumbuhan YoY */}
            <div style={{ background: "#FFFFFF", padding: "13px 15px", borderRadius: 10, border: "1px solid #E2E8F0" }}>
              <span style={{ fontSize: "13px", fontWeight: 700, color: "#2563EB", display: "flex", alignItems: "center", gap: 6 }}>
                <TrendingUp size={15} />
                {isEn ? currentConfig.insights.growth.titleEn : currentConfig.insights.growth.title}
              </span>
              <p style={{ margin: "6px 0 0 0", fontSize: "12.5px", color: "#475569", lineHeight: 1.45 }}>
                {isEn ? currentConfig.insights.growth.descEn : currentConfig.insights.growth.desc}
              </p>
            </div>

            {/* Insight 3: Rekomendasi Strategis */}
            <div style={{ background: "#FFFFFF", padding: "13px 15px", borderRadius: 10, border: "1px solid #E2E8F0" }}>
              <span style={{ fontSize: "13px", fontWeight: 700, color: "#0284C7", display: "flex", alignItems: "center", gap: 6 }}>
                <Package size={15} />
                {isEn ? currentConfig.insights.strategy.titleEn : currentConfig.insights.strategy.title}
              </span>
              <p style={{ margin: "6px 0 0 0", fontSize: "12.5px", color: "#475569", lineHeight: 1.45 }}>
                {isEn ? currentConfig.insights.strategy.descEn : currentConfig.insights.strategy.desc}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
