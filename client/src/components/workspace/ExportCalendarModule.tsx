import React, { useState, useMemo, useEffect } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  CheckCircle2,
  Circle,
  Trash2,
  MapPin,
  Building2,
  AlertCircle,
  Ship,
  Package,
  FileText,
  DollarSign,
  Search,
  Filter,
  Check,
  X,
  ExternalLink,
  Users,
} from "lucide-react";
import {
  SpaceButton,
  SpaceBadge,
  SpaceInput,
  SpaceSelect,
} from "./Primitives";
import { toast } from "sonner";
import type { ScreenId } from "@shared/risk";

export interface ExportPlan {
  id: string;
  title: string;
  category: "stuffing" | "vessel" | "peb" | "finance" | "inspection" | "meeting";
  date: string; // YYYY-MM-DD
  time?: string;
  buyerOrPo?: string;
  location?: string;
  priority: "high" | "medium" | "low";
  status: "planned" | "completed";
  notes?: string;
}

export type PeriodFilterKey =
  | "today"
  | "yesterday"
  | "today_yesterday"
  | "7days"
  | "14days"
  | "28days"
  | "30days"
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month"
  | "custom";

export const DATE_PRESETS: {
  key: PeriodFilterKey;
  label: string;
  start: string;
  end: string;
}[] = [
  { key: "today", label: "Hari ini", start: "2026-11-24", end: "2026-11-24" },
  { key: "yesterday", label: "Kemarin", start: "2026-11-23", end: "2026-11-23" },
  { key: "today_yesterday", label: "Hari ini dan kemarin", start: "2026-11-23", end: "2026-11-24" },
  { key: "7days", label: "7 hari terakhir", start: "2026-11-18", end: "2026-11-24" },
  { key: "14days", label: "14 hari terakhir", start: "2026-11-11", end: "2026-11-24" },
  { key: "28days", label: "28 hari terakhir", start: "2026-10-28", end: "2026-11-24" },
  { key: "30days", label: "30 hari terakhir", start: "2026-10-26", end: "2026-11-24" },
  { key: "this_week", label: "Minggu ini", start: "2026-11-23", end: "2026-11-29" },
  { key: "last_week", label: "Minggu lalu", start: "2026-11-16", end: "2026-11-22" },
  { key: "this_month", label: "Bulan ini", start: "2026-11-01", end: "2026-11-30" },
  { key: "last_month", label: "Bulan lalu", start: "2026-10-01", end: "2026-10-31" },
];

interface UnifiedTxSimple {
  id: string;
  reference?: string;
  buyer?: string;
  buyerCountry?: string;
  product?: string;
}

interface ExportCalendarModuleProps {
  allTransactions?: UnifiedTxSimple[];
  onNavigate?: (screen: ScreenId) => void;
  onSelectBuyer?: (buyerName: string) => void;
}

// Initial realistic export plans for simulation
const INITIAL_EXPORT_PLANS: ExportPlan[] = [
  {
    id: "plan-1",
    title: "Stuffing 40HC Kopi Arabika Gayo",
    category: "stuffing",
    date: "2026-11-05",
    time: "08:30 WIB",
    buyerOrPo: "Global Coffee LLC / PO-2026/US/089",
    location: "Gudang Belawan",
    priority: "high",
    status: "completed",
    notes: "Selesai muat 320 karung goni (@60kg), segel terpasang.",
  },
  {
    id: "plan-2",
    title: "ETD KM Nusantara → Port of Tokyo",
    category: "vessel",
    date: "2026-11-12",
    time: "14:00 WIB",
    buyerOrPo: "Marubeni Specialty Foods / PO-2026/TYO/04",
    location: "Dermaga 102 Belawan",
    priority: "high",
    status: "completed",
    notes: "Kapal bertolak tepat waktu, estimasi transit Singapura 2 hari.",
  },
  {
    id: "plan-3",
    title: "Closing PEB & e-SKA Form D",
    category: "peb",
    date: "2026-11-18",
    time: "16:00 WIB",
    buyerOrPo: "Siam Bio Agro Co. / INQ-2026/BKK/08",
    location: "CEISA 4.0 Bea Cukai",
    priority: "high",
    status: "completed",
    notes: "NPE terbit jalur hijau tanpa kendala.",
  },
  {
    id: "plan-4",
    title: "Jatuh Tempo Pelunasan 70% L/C",
    category: "finance",
    date: "2026-11-22",
    time: "11:00 WIB",
    buyerOrPo: "Nordic Pantry AB / NEG-2026/SWE/01",
    location: "Bank Mandiri Ekspor Impor",
    priority: "high",
    status: "completed",
    notes: "Dokumen B/L, Invoice, dan COO di-endorse ke advising bank.",
  },
  {
    id: "plan-5",
    title: "Validasi Draft Bill of Lading (B/L)",
    category: "peb",
    date: "2026-11-23",
    time: "15:00 WIB",
    buyerOrPo: "Hamburg Roasters B.V. / PO-2026/DEU/12",
    location: "Maersk Line",
    priority: "medium",
    status: "completed",
    notes: "Draft B/L terverifikasi, shipper & consignee sesuai.",
  },
  {
    id: "plan-6",
    title: "ETA KM Meratus · Hub Singapura",
    category: "vessel",
    date: "2026-11-24",
    time: "10:00 WIB",
    buyerOrPo: "Olam International Ltd / PO-2026/SIN/01",
    location: "Port of Singapore PSA",
    priority: "high",
    status: "planned",
    notes: "Transit transshipment ke kapal feeder lanjutan.",
  },
  {
    id: "plan-7",
    title: "Uji Kadar Air & Kemasan Briket",
    category: "stuffing",
    date: "2026-11-24",
    time: "13:30 WIB",
    buyerOrPo: "Al-Barakah Global Trading / INQ-2026/DXB/03",
    location: "Pabrik Gresik, Jatim",
    priority: "medium",
    status: "planned",
    notes: "Pastikan kadar air < 6% dan sertifikat self-heating siap.",
  },
  {
    id: "plan-8",
    title: "Inspeksi Karantina & Fumigasi Rotan",
    category: "inspection",
    date: "2026-11-26",
    time: "09:00 WIB",
    buyerOrPo: "Van Dijk Furniture BV / QUO-2026/AMS/07",
    location: "Depo Tanjung Emas",
    priority: "high",
    status: "planned",
    notes: "Fumigasi Methyl Bromide & penerbitan Phytosanitary Certificate.",
  },
  {
    id: "plan-9",
    title: "Rapat Kontrak Ulang Ekspor Q1 2027",
    category: "meeting",
    date: "2026-11-28",
    time: "14:00 WIB",
    buyerOrPo: "Siam Bio Agro Co. / Thailand",
    location: "Zoom Meeting",
    priority: "medium",
    status: "planned",
    notes: "Penyelarasan kuota minyak atsiri nilam Q1.",
  },
  {
    id: "plan-10",
    title: "Estimasi Kargo Tiba (ETA) Rotterdam",
    category: "vessel",
    date: "2026-11-30",
    time: "17:00 WIB",
    buyerOrPo: "Van Dijk Furniture BV / Belanda",
    location: "Port of Rotterdam",
    priority: "high",
    status: "planned",
    notes: "Kargo CFR tiba, koordinasi serah terima dengan buyer.",
  },
  {
    id: "plan-11",
    title: "Audit Kesiapan Sertifikasi Halal & HACCP Pabrik",
    category: "inspection",
    date: "2026-10-15",
    time: "09:00 WIB",
    buyerOrPo: "Umum / Semua Pesanan Ekspor",
    location: "Pabrik Pengolahan Kopi Takengon",
    priority: "medium",
    status: "completed",
    notes: "Sertifikasi ISO 22000 & Halal resmi diperpanjang.",
  },
  {
    id: "plan-12",
    title: "Penerimaan DP 30% Kontrak Ekspor Kopi",
    category: "finance",
    date: "2026-10-28",
    time: "10:30 WIB",
    buyerOrPo: "Global Coffee LLC / Amerika Serikat",
    location: "Rekening Escrow Bank Mandiri",
    priority: "high",
    status: "completed",
    notes: "Dana DP $17,100 telah masuk rekening valas USD perusahaan.",
  },
];

const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const MONTH_NAMES_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const DAY_NAMES_ID = ["SEN", "SEL", "RAB", "KAM", "JUM", "SAB", "MIN"];
const DAY_NAMES_EN = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

const CATEGORY_METAS = {
  stuffing: {
    label: "Stuffing & Muat",
    icon: Package,
    color: "#059669",
    bgColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  vessel: {
    label: "Kapal & Pelayaran",
    icon: Ship,
    color: "#0284C7",
    bgColor: "#F0F9FF",
    borderColor: "#BAE6FD",
  },
  peb: {
    label: "Dokumen & PEB",
    icon: FileText,
    color: "#D97706",
    bgColor: "#FFFBEB",
    borderColor: "#FDE68A",
  },
  finance: {
    label: "Finansial & L/C",
    icon: DollarSign,
    color: "#7C3AED",
    bgColor: "#F5F3FF",
    borderColor: "#DDD6FE",
  },
  inspection: {
    label: "Inspeksi & Mutu",
    icon: AlertCircle,
    color: "#E11D48",
    bgColor: "#FFF1F2",
    borderColor: "#FECDD3",
  },
  meeting: {
    label: "Rapat & Negosiasi",
    icon: Users,
    color: "#475569",
    bgColor: "#F8FAFC",
    borderColor: "#E2E8F0",
  },
};

export function ExportCalendarModule({
  allTransactions = [],
  onNavigate,
  onSelectBuyer,
}: ExportCalendarModuleProps) {
  const { locale } = useLanguage();
  const isEn = locale === "EN";

  const getPresetLabel = (key: PeriodFilterKey, defaultLabel: string) => {
    if (!isEn) return defaultLabel;
    switch (key) {
      case "today": return "Today";
      case "yesterday": return "Yesterday";
      case "today_yesterday": return "Today and yesterday";
      case "7days": return "Last 7 days";
      case "14days": return "Last 14 days";
      case "28days": return "Last 28 days";
      case "30days": return "Last 30 days";
      case "this_week": return "This week";
      case "last_week": return "Last week";
      case "this_month": return "This month";
      case "last_month": return "Last month";
      case "custom": return "Custom range";
      default: return defaultLabel;
    }
  };

  // Calendar base reference: November 2026 (today = 24 Nov 2026)
  const [currentYear, setCurrentYear] = useState(2026);
  const [currentMonth, setCurrentMonth] = useState(10); // 10 = November (0-indexed)
  const [selectedDate, setSelectedDate] = useState<string>("2026-11-24");

  // Filter Period Key
  const [periodFilter, setPeriodFilter] = useState<PeriodFilterKey>("this_month");
  const [selectedDateFilter, setSelectedDateFilter] = useState<string | null>(null);
  
  // Custom range dates
  const [customStartDate, setCustomStartDate] = useState<string>("2026-11-01");
  const [customEndDate, setCustomEndDate] = useState<string>("2026-11-30");

  // Date Range Popover Modal state (matching Gambar 2)
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [tempPreset, setTempPreset] = useState<PeriodFilterKey>("this_month");
  const [tempStart, setTempStart] = useState<string>("2026-11-01");
  const [tempEnd, setTempEnd] = useState<string>("2026-11-30");

  // Dual Mini-Calendar View in Popover (right month = pickerNavMonth, left month = leftMiniMonth)
  const [pickerNavMonth, setPickerNavMonth] = useState(10); // November (0-indexed)
  const [pickerNavYear, setPickerNavYear] = useState(2026);

  const leftMiniMonth = pickerNavMonth === 0 ? 11 : pickerNavMonth - 1;
  const leftMiniYear = pickerNavMonth === 0 ? pickerNavYear - 1 : pickerNavYear;

  const handlePickerPrev = () => {
    if (pickerNavMonth === 0) {
      setPickerNavMonth(11);
      setPickerNavYear((y) => y - 1);
    } else {
      setPickerNavMonth((m) => m - 1);
    }
  };

  const handlePickerNext = () => {
    if (pickerNavMonth === 11) {
      setPickerNavMonth(0);
      setPickerNavYear((y) => y + 1);
    } else {
      setPickerNavMonth((m) => m + 1);
    }
  };

  const formatShortDateID = (dateStr: string): string => {
    if (!dateStr) return "";
    const parts = dateStr.split("-");
    if (parts.length < 3) return dateStr;
    const y = parts[0];
    const m = parts[1];
    const d = parts[2];
    const monthNamesEn = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const monthNamesId = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const mIdx = parseInt(m, 10) - 1;
    const mArr = isEn ? monthNamesEn : monthNamesId;
    return `${parseInt(d, 10)} ${mArr[mIdx] || m} ${y}`;
  };

  // Plan search and status filter
  const [planStatusFilter, setPlanStatusFilter] = useState<"ALL" | "planned" | "completed">("ALL");
  const [planSearchQuery, setPlanSearchQuery] = useState("");

  // Modal State for adding/scheduling a plan
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [newPlanTitle, setNewPlanTitle] = useState("");
  const [newPlanCategory, setNewPlanCategory] = useState<ExportPlan["category"]>("stuffing");
  const [newPlanDate, setNewPlanDate] = useState("2026-11-24");
  const [newPlanTime, setNewPlanTime] = useState("09:00 WIB");
  const [newPlanBuyer, setNewPlanBuyer] = useState("");
  const [newPlanLocation, setNewPlanLocation] = useState("");
  const [newPlanPriority, setNewPlanPriority] = useState<"high" | "medium" | "low">("high");
  const [newPlanNotes, setNewPlanNotes] = useState("");

  // Stored Plans with LocalStorage Persistence
  const [plans, setPlans] = useState<ExportPlan[]>(() => {
    try {
      const saved = localStorage.getItem("eksporflow_export_plans");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return INITIAL_EXPORT_PLANS;
  });

  // Collapsible toggle for the monthly calendar grid
  const [isCalendarExpanded, setIsCalendarExpanded] = useState(true);

  // Sync to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("eksporflow_export_plans", JSON.stringify(plans));
    } catch {
      // ignore
    }
  }, [plans]);

  // Determine active date range for filtering plans
  const dateRangeBounds = useMemo(() => {
    const found = DATE_PRESETS.find((p) => p.key === periodFilter);
    if (found && periodFilter !== "custom") {
      return { start: found.start, end: found.end, label: getPresetLabel(found.key, found.label) };
    }
    const s = customStartDate || "2026-11-01";
    const e = customEndDate || "2026-11-30";
    const start = s <= e ? s : e;
    const end = s <= e ? e : s;
    return { start, end, label: `${formatShortDateID(start)} - ${formatShortDateID(end)}` };
  }, [periodFilter, customStartDate, customEndDate, isEn]);

  const activePeriodLabel = useMemo(() => {
    const found = DATE_PRESETS.find((p) => p.key === periodFilter);
    if (found && periodFilter !== "custom") {
      if (periodFilter === "today") return isEn ? "Today (24 Nov 2026)" : "Hari Ini (24 Nov 2026)";
      if (periodFilter === "yesterday") return isEn ? "Yesterday (23 Nov 2026)" : "Kemarin (23 Nov 2026)";
      if (periodFilter === "this_month") return isEn ? "This Month (November 2026)" : "Bulan Ini (November 2026)";
      if (periodFilter === "last_month") return isEn ? "Last Month (October 2026)" : "Bulan Lalu (Oktober 2026)";
      const pLabel = getPresetLabel(found.key, found.label);
      return `${pLabel} (${formatShortDateID(dateRangeBounds.start)} - ${formatShortDateID(dateRangeBounds.end)})`;
    }
    return `${formatShortDateID(dateRangeBounds.start)} - ${formatShortDateID(dateRangeBounds.end)}`;
  }, [periodFilter, dateRangeBounds, isEn]);

  const handleMiniDayClick = (dStr: string) => {
    if (tempStart && tempEnd && tempStart !== tempEnd) {
      setTempStart(dStr);
      setTempEnd(dStr);
      setTempPreset("custom");
    } else if (tempStart && tempStart === tempEnd) {
      if (dStr < tempStart) {
        setTempStart(dStr);
      } else {
        setTempEnd(dStr);
      }
      setTempPreset("custom");
    } else {
      setTempStart(dStr);
      setTempEnd(dStr);
      setTempPreset("custom");
    }
  };

  const handleApplyDateRangePicker = () => {
    setPeriodFilter(tempPreset);
    setSelectedDateFilter(null);
    const finalStart = tempStart <= tempEnd ? tempStart : tempEnd;
    const finalEnd = tempStart <= tempEnd ? tempEnd : tempStart;
    setCustomStartDate(finalStart);
    setCustomEndDate(finalEnd);

    if (tempPreset === "this_month") {
      setCurrentMonth(10);
      setCurrentYear(2026);
    } else if (tempPreset === "last_month") {
      setCurrentMonth(9);
      setCurrentYear(2026);
    } else if (tempPreset === "today") {
      setCurrentMonth(10);
      setCurrentYear(2026);
      setSelectedDate("2026-11-24");
    } else {
      const parts = finalStart.split("-");
      if (parts.length === 3) {
        setCurrentMonth(parseInt(parts[1], 10) - 1);
        setCurrentYear(parseInt(parts[0], 10));
      }
    }

    setIsDatePickerOpen(false);
    toast.success(`Filter periode diterapkan: ${formatShortDateID(finalStart)} s/d ${formatShortDateID(finalEnd)}`);
  };

  const syncPeriodToMonth = (m: number, y: number) => {
    setSelectedDateFilter(null);
    if (m === 10 && y === 2026) {
      setPeriodFilter("this_month");
      setCustomStartDate("2026-11-01");
      setCustomEndDate("2026-11-30");
    } else if (m === 9 && y === 2026) {
      setPeriodFilter("last_month");
      setCustomStartDate("2026-10-01");
      setCustomEndDate("2026-10-31");
    } else {
      setPeriodFilter("custom");
      const daysInM = new Date(y, m + 1, 0).getDate();
      setCustomStartDate(`${y}-${String(m + 1).padStart(2, "0")}-01`);
      setCustomEndDate(`${y}-${String(m + 1).padStart(2, "0")}-${String(daysInM).padStart(2, "0")}`);
    }
  };

  // Navigating months in main calendar (otomatis sinkron dengan rentang waktu periode)
  const handlePrevMonth = () => {
    let newM = currentMonth - 1;
    let newY = currentYear;
    if (newM < 0) {
      newM = 11;
      newY -= 1;
    }
    setCurrentMonth(newM);
    setCurrentYear(newY);
    syncPeriodToMonth(newM, newY);
  };

  const handleNextMonth = () => {
    let newM = currentMonth + 1;
    let newY = currentYear;
    if (newM > 11) {
      newM = 0;
      newY += 1;
    }
    setCurrentMonth(newM);
    setCurrentYear(newY);
    syncPeriodToMonth(newM, newY);
  };

  const renderMiniCalendar = (m: number, y: number, showLeftArrow: boolean, showRightArrow: boolean) => {
    const monthName = MONTH_NAMES_ID[m] ? MONTH_NAMES_ID[m].slice(0, 3) : "";
    const daysInM = new Date(y, m + 1, 0).getDate();
    const startDay = new Date(y, m, 1).getDay(); // Sunday = 0

    const miniDays: (string | null)[] = [];
    for (let i = 0; i < startDay; i++) {
      miniDays.push(null);
    }
    for (let d = 1; d <= daysInM; d++) {
      miniDays.push(`${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
    }

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
        {/* Month & Nav Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 26 }}>
          {showLeftArrow ? (
            <button
              type="button"
              onClick={handlePickerPrev}
              style={{
                width: 24,
                height: 24,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                border: "none",
                background: "transparent",
                cursor: "pointer",
                borderRadius: 4,
                color: "#475569",
              }}
              title="Bulan sebelumnya"
            >
              <ChevronLeft size={16} />
            </button>
          ) : (
            <div style={{ width: 24 }} />
          )}

          <div style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 13, fontWeight: 700, color: "#0F172A" }}>
            <span>{monthName}</span>
            <ChevronDown size={11} color="#64748B" />
            <span style={{ marginLeft: 6 }}>{y}</span>
            <ChevronDown size={11} color="#64748B" />
          </div>

          {showRightArrow ? (
            <button
              type="button"
              onClick={handlePickerNext}
              style={{
                width: 24,
                height: 24,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                border: "none",
                background: "transparent",
                cursor: "pointer",
                borderRadius: 4,
                color: "#475569",
              }}
              title="Bulan berikutnya"
            >
              <ChevronRight size={16} />
            </button>
          ) : (
            <div style={{ width: 24 }} />
          )}
        </div>

        {/* Day of Week Headers */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 1, textAlign: "center" }}>
          {["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"].map((dow) => (
            <div key={dow} style={{ fontSize: 11, color: "#94A3B8", fontWeight: 600 }}>
              {dow}
            </div>
          ))}
        </div>

        {/* Day Cells Grid */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "1px 0", textAlign: "center" }}>
          {miniDays.map((dStr, idx) => {
            if (!dStr) {
              return <div key={`empty-${idx}`} style={{ height: 22 }} />;
            }
            const dayNum = parseInt(dStr.split("-")[2], 10);
            const isStart = dStr === tempStart;
            const isEnd = dStr === tempEnd;
            const isInRange = dStr >= tempStart && dStr <= tempEnd;

            return (
              <button
                key={dStr}
                type="button"
                onClick={() => handleMiniDayClick(dStr)}
                style={{
                  height: 22,
                  border: "none",
                  padding: 0,
                  fontSize: 11,
                  fontWeight: isStart || isEnd ? 700 : isInRange ? 600 : 400,
                  color: isStart || isEnd ? "#FFFFFF" : isInRange ? "#0369A1" : "#1E293B",
                  background: isStart || isEnd ? "#0284C7" : isInRange ? "#E0F2FE" : "transparent",
                  borderRadius: isStart ? "4px 0 0 4px" : isEnd ? "0 4px 4px 0" : 0,
                  cursor: "pointer",
                  transition: "background 0.1s ease",
                }}
              >
                {dayNum}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  // Filtered plans list for the Agenda panel
  const filteredPlans = useMemo(() => {
    return plans.filter((plan) => {
      // 1. Filter by selected date if clicked; otherwise filter by active date range
      if (selectedDateFilter) {
        if (plan.date !== selectedDateFilter) {
          return false;
        }
      } else {
        if (plan.date < dateRangeBounds.start || plan.date > dateRangeBounds.end) {
          return false;
        }
      }
      // 2. Status filter
      if (planStatusFilter !== "ALL" && plan.status !== planStatusFilter) {
        return false;
      }
      // 3. Search query
      if (planSearchQuery.trim()) {
        const q = planSearchQuery.toLowerCase();
        const matchTitle = plan.title.toLowerCase().includes(q);
        const matchBuyer = plan.buyerOrPo?.toLowerCase().includes(q);
        const matchLocation = plan.location?.toLowerCase().includes(q);
        const matchNotes = plan.notes?.toLowerCase().includes(q);
        if (!matchTitle && !matchBuyer && !matchLocation && !matchNotes) return false;
      }
      return true;
    }).sort((a, b) => a.date.localeCompare(b.date));
  }, [plans, dateRangeBounds, selectedDateFilter, planStatusFilter, planSearchQuery]);

  // Plan KPI summary
  const planStats = useMemo(() => {
    const total = filteredPlans.length;
    const completed = filteredPlans.filter((p) => p.status === "completed").length;
    const pending = total - completed;
    return { total, completed, pending };
  }, [filteredPlans]);

  // Toggle plan completion
  const handleTogglePlanStatus = (id: string) => {
    setPlans((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          const nextStatus = p.status === "completed" ? "planned" : "completed";
          toast.success(
            nextStatus === "completed"
              ? `Plan "${p.title}" ditandai selesai! ✓`
              : `Status plan dikembalikan ke belum selesai.`
          );
          return { ...p, status: nextStatus };
        }
        return p;
      })
    );
  };

  // Delete plan
  const handleDeletePlan = (id: string, title: string) => {
    if (confirm(`Hapus jadwal plan "${title}"?`)) {
      setPlans((prev) => prev.filter((p) => p.id !== id));
      toast.success(`Jadwal "${title}" telah dihapus.`);
    }
  };

  // Open modal with preselected date
  const handleOpenAddModalForDate = (dateStr: string) => {
    setSelectedDate(dateStr);
    setNewPlanDate(dateStr);
    setIsPlanModalOpen(true);
  };

  // Save new plan from modal
  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlanTitle.trim()) {
      toast.error("Judul rencana / plan wajib diisi.");
      return;
    }
    if (!newPlanDate) {
      toast.error("Tanggal rencana wajib dipilih.");
      return;
    }

    const newId = `plan-${Date.now()}`;
    const newPlan: ExportPlan = {
      id: newId,
      title: newPlanTitle.trim(),
      category: newPlanCategory,
      date: newPlanDate,
      time: newPlanTime.trim() || "09:00 WIB",
      buyerOrPo: newPlanBuyer.trim() || "Umum / Semua Pesanan Ekspor",
      location: newPlanLocation.trim() || "Gudang / Pelabuhan Muat",
      priority: newPlanPriority,
      status: "planned",
      notes: newPlanNotes.trim(),
    };

    setPlans((prev) => [...prev, newPlan]);
    toast.success(`Jadwal rencana "${newPlan.title}" berhasil dijadwalkan!`);
    setIsPlanModalOpen(false);

    // Reset form
    setNewPlanTitle("");
    setNewPlanNotes("");
    setNewPlanLocation("");
  };

  // Helper chips to quickly fill template plans
  const handleApplyPlanTemplate = (
    title: string,
    category: ExportPlan["category"],
    location: string
  ) => {
    setNewPlanTitle(title);
    setNewPlanCategory(category);
    setNewPlanLocation(location);
  };

  // Calendar cells computation (Monday to Sunday)
  const calendarCells = useMemo(() => {
    const daysInCurrentMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    // Monday = 0, Sunday = 6
    const startDayOfWeek = (new Date(currentYear, currentMonth, 1).getDay() + 6) % 7;
    const daysInPrevMonth = new Date(currentYear, currentMonth, 0).getDate();

    const cells: {
      dayNum: number;
      dateStr: string;
      isCurrentMonth: boolean;
      isToday: boolean;
      isSelected: boolean;
      isInActiveRange: boolean;
      plans: ExportPlan[];
    }[] = [];

    // Leading days from previous month
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const dNum = daysInPrevMonth - i;
      const prevM = currentMonth === 0 ? 11 : currentMonth - 1;
      const prevY = currentMonth === 0 ? currentYear - 1 : currentYear;
      const dateStr = `${prevY}-${String(prevM + 1).padStart(2, "0")}-${String(dNum).padStart(2, "0")}`;
      const dayPlans = plans.filter((p) => p.date === dateStr);
      cells.push({
        dayNum: dNum,
        dateStr,
        isCurrentMonth: false,
        isToday: dateStr === "2026-11-24",
        isSelected: Boolean(selectedDateFilter && dateStr === selectedDateFilter),
        isInActiveRange: dateStr >= dateRangeBounds.start && dateStr <= dateRangeBounds.end,
        plans: dayPlans,
      });
    }

    // Days in current month
    for (let day = 1; day <= daysInCurrentMonth; day++) {
      const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const dayPlans = plans.filter((p) => p.date === dateStr);
      cells.push({
        dayNum: day,
        dateStr,
        isCurrentMonth: true,
        isToday: dateStr === "2026-11-24",
        isSelected: Boolean(selectedDateFilter && dateStr === selectedDateFilter),
        isInActiveRange: dateStr >= dateRangeBounds.start && dateStr <= dateRangeBounds.end,
        plans: dayPlans,
      });
    }

    // Trailing days from next month to make a complete 35 or 42 grid
    const totalCells = cells.length <= 35 ? 35 : 42;
    const remaining = totalCells - cells.length;
    for (let nextDay = 1; nextDay <= remaining; nextDay++) {
      const nextM = currentMonth === 11 ? 0 : currentMonth + 1;
      const nextY = currentMonth === 11 ? currentYear + 1 : currentYear;
      const dateStr = `${nextY}-${String(nextM + 1).padStart(2, "0")}-${String(nextDay).padStart(2, "0")}`;
      const dayPlans = plans.filter((p) => p.date === dateStr);
      cells.push({
        dayNum: nextDay,
        dateStr,
        isCurrentMonth: false,
        isToday: dateStr === "2026-11-24",
        isSelected: Boolean(selectedDateFilter && dateStr === selectedDateFilter),
        isInActiveRange: dateStr >= dateRangeBounds.start && dateStr <= dateRangeBounds.end,
        plans: dayPlans,
      });
    }

    return cells;
  }, [currentYear, currentMonth, selectedDateFilter, dateRangeBounds, plans]);

  return (
    <div className="space-crm-container" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* 1. TOP TOOLBAR: JUDUL & TOMBOL BUAT PLAN */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          padding: "16px 20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: "#0F172A" }}>
              {isEn ? "Export Calendar & Operational Scheduling" : "Kalender Ekspor & Penjadwalan Rencana Operasional"}
            </h3>
            <SpaceBadge tone="primary">
              {isEn ? `${plans.length} Total Scheduled Plans` : `${plans.length} Total Plan Terjadwal`}
            </SpaceBadge>
          </div>
          <p style={{ margin: "4px 0 0 0", fontSize: 13, color: "#64748B" }}>
            {isEn
              ? "Monitor and schedule export shipping operations (Stuffing, Vessel ETD/ETA, Customs PEB, and L/C Settlement) for the selected period."
              : "Pantau dan jadwalkan kegiatan pengapalan ekspor (Stuffing, Vessel ETD/ETA, Closing PEB DJBC, dan Pelunasan L/C) sesuai periode yang dipilih."}
          </p>
        </div>

        {/* Tombol Buat Jadwal Plan */}
        <SpaceButton
          variant="primary"
          size="md"
          icon={<Plus size={16} />}
          onClick={() => handleOpenAddModalForDate(selectedDate || "2026-11-24")}
        >
          {isEn ? "+ Schedule / Add Plan" : "+ Buat Jadwal / Tambah Plan"}
        </SpaceButton>
      </div>

      {/* 2. MAIN LAYOUT: MONTHLY CALENDAR GRID + OPERATIONAL PLAN AGENDA PANEL */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 16 }}>
        {/* CALENDAR CARD */}
        <div
          className="space-calendar-card"
          style={{ padding: isCalendarExpanded ? "18px 20px" : "12px 20px", transition: "padding 0.15s ease" }}
        >
          {/* Calendar Header Navigation */}
          <div
            className="space-calendar-nav"
            style={{
              marginBottom: isCalendarExpanded ? 14 : 0,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button
                type="button"
                onClick={() => setIsCalendarExpanded((prev) => !prev)}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  color: "#0F172A",
                }}
                title={
                  isCalendarExpanded
                    ? isEn
                      ? "Hide calendar grid"
                      : "Tutup tampilan kalender"
                    : isEn
                    ? "Show calendar grid"
                    : "Buka tampilan kalender"
                }
              >
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: "#0F172A" }}>
                  {(isEn ? MONTH_NAMES_EN : MONTH_NAMES_ID)[currentMonth]} {currentYear}
                </h3>
              </button>
              {currentMonth === 10 && currentYear === 2026 && periodFilter === "this_month" && (
                <SpaceBadge tone="primary">{isEn ? "This Month" : "Bulan Ini"}</SpaceBadge>
              )}
              {currentMonth === 9 && currentYear === 2026 && (periodFilter === "last_month" || periodFilter === "this_month") && (
                <SpaceBadge tone="neutral">{isEn ? "Last Month" : "Bulan Lalu"}</SpaceBadge>
              )}
              {periodFilter !== "this_month" && periodFilter !== "last_month" && (
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: "#0284C7",
                    background: "#F0F9FF",
                    border: "1px solid #BAE6FD",
                    padding: "2px 8px",
                    borderRadius: 6,
                  }}
                >
                  {dateRangeBounds.label}
                </span>
              )}
            </div>

            {/* Navigation buttons: Sebelumnya | [ Bulan ▾ ] | Berikutnya */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", position: "relative" }}>
              <SpaceButton
                variant="secondary"
                size="sm"
                icon={<ChevronLeft size={14} />}
                onClick={handlePrevMonth}
                title={isEn ? "Previous month" : "Bulan sebelumnya"}
              >
                {isEn ? "Previous" : "Sebelumnya"}
              </SpaceButton>

              {/* TOMBOL PEMILIH PERIODE (DI TENGAH - SESUAI GAMBAR 2) */}
              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  onClick={() => {
                    setTempPreset(periodFilter);
                    setTempStart(dateRangeBounds.start);
                    setTempEnd(dateRangeBounds.end);
                    setIsDatePickerOpen((prev) => !prev);
                  }}
                  style={{
                    height: 32,
                    padding: "0 12px",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    fontSize: 12,
                    fontWeight: 600,
                    color: "#0F2942",
                    background: isDatePickerOpen ? "#E2E8F0" : "#FFFFFF",
                    border: "1px solid #CBD5E1",
                    borderRadius: 6,
                    cursor: "pointer",
                    boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
                    transition: "all 0.15s ease",
                  }}
                  title={isEn ? "Click to select date range & time period" : "Klik untuk memilih rentang tanggal & periode waktu"}
                >
                  <CalendarIcon size={14} color="#0284C7" />
                  <span>{activePeriodLabel}</span>
                  <ChevronDown size={14} color="#64748B" />
                </button>

                {/* POPOVER DATE RANGE PICKER (PERSIS GAMBAR 2) */}
                {isDatePickerOpen && (
                  <>
                    {/* Backdrop */}
                    <div
                      onClick={() => setIsDatePickerOpen(false)}
                      style={{
                        position: "fixed",
                        inset: 0,
                        zIndex: 998,
                        background: "rgba(15, 23, 42, 0.1)",
                      }}
                    />

                    {/* Popover Window */}
                    <div
                      style={{
                        position: "absolute",
                        top: "calc(100% + 8px)",
                        right: -100,
                        zIndex: 999,
                        background: "#FFFFFF",
                        border: "1px solid #CBD5E1",
                        borderRadius: 8,
                        boxShadow: "0 20px 40px -10px rgba(0,0,0,0.2), 0 0 0 1px rgba(0,0,0,0.05)",
                        width: 710,
                        maxWidth: "92vw",
                        display: "flex",
                        flexDirection: "column",
                        overflow: "hidden",
                      }}
                    >
                      <div style={{ display: "flex", flex: 1, minHeight: 330 }}>
                        {/* LEFT COLUMN: PRESETS LIST (PERSIS GAMBAR 2) */}
                        <div
                          style={{
                            width: 195,
                            borderRight: "1px solid #E2E8F0",
                            background: "#F8FAFC",
                            padding: "14px 10px",
                            overflowY: "auto",
                            maxHeight: 380,
                            display: "flex",
                            flexDirection: "column",
                            gap: 2,
                            flexShrink: 0,
                          }}
                        >
                          <div style={{ fontSize: 11, fontWeight: 700, color: "#1E293B", marginBottom: 8, paddingLeft: 6 }}>
                            {isEn ? "Recently used" : "Baru-baru ini digunakan"}
                          </div>

                          {DATE_PRESETS.map((p) => {
                            const isSelected = tempPreset === p.key;
                            return (
                              <label
                                key={p.key}
                                onClick={() => {
                                  setTempPreset(p.key);
                                  setTempStart(p.start);
                                  setTempEnd(p.end);
                                  const endMonth = parseInt(p.end.split("-")[1], 10) - 1;
                                  const endYear = parseInt(p.end.split("-")[0], 10);
                                  setPickerNavMonth(endMonth);
                                  setPickerNavYear(endYear);
                                }}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 8,
                                  padding: "6px 8px",
                                  borderRadius: 6,
                                  cursor: "pointer",
                                  fontSize: 12,
                                  color: isSelected ? "#0F2942" : "#475569",
                                  fontWeight: isSelected ? 700 : 500,
                                  background: isSelected ? "#E2E8F0" : "transparent",
                                  transition: "background 0.15s ease",
                                }}
                              >
                                <div
                                  style={{
                                    width: 14,
                                    height: 14,
                                    borderRadius: "50%",
                                    border: isSelected ? "4px solid #0284C7" : "1.5px solid #94A3B8",
                                    background: "#FFFFFF",
                                    flexShrink: 0,
                                    boxSizing: "border-box",
                                  }}
                                />
                                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                  {getPresetLabel(p.key, p.label)}
                                </span>
                              </label>
                            );
                          })}
                        </div>

                        {/* RIGHT COLUMN: DUAL MONTH CALENDARS & INPUTS */}
                        <div
                          style={{
                            flex: 1,
                            padding: "16px 20px",
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "space-between",
                            background: "#FFFFFF",
                          }}
                        >
                          {/* Dual Calendars Container */}
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                            {/* Left Month Calendar */}
                            {renderMiniCalendar(leftMiniMonth, leftMiniYear, true, false)}

                            {/* Right Month Calendar */}
                            {renderMiniCalendar(pickerNavMonth, pickerNavYear, false, true)}
                          </div>

                          {/* Middle Row: Preset Selector & Date Inputs */}
                          <div
                            style={{
                              marginTop: 14,
                              paddingTop: 12,
                              borderTop: "1px solid #F1F5F9",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "flex-end",
                              flexWrap: "wrap",
                              gap: 10,
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                              {/* Dropdown Preset Selector */}
                              <select
                                value={tempPreset}
                                onChange={(e) => {
                                  const val = e.target.value as PeriodFilterKey;
                                  const found = DATE_PRESETS.find((p) => p.key === val);
                                  if (found) {
                                    setTempPreset(val);
                                    setTempStart(found.start);
                                    setTempEnd(found.end);
                                  } else {
                                    setTempPreset("custom");
                                  }
                                }}
                                style={{
                                  height: 28,
                                  fontSize: 11.5,
                                  padding: "0 6px",
                                  borderRadius: 5,
                                  border: "1px solid #CBD5E1",
                                  background: "#F8FAFC",
                                  color: "#0F172A",
                                }}
                              >
                                {DATE_PRESETS.map((p) => (
                                  <option key={p.key} value={p.key}>{getPresetLabel(p.key, p.label)}</option>
                                ))}
                                <option value="custom">{isEn ? "Custom..." : "Kustom..."}</option>
                              </select>

                              {/* Date Text Inputs */}
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 4,
                                  fontSize: 11.5,
                                  color: "#475569",
                                }}
                              >
                                <input
                                  type="date"
                                  value={tempStart}
                                  onChange={(e) => {
                                    setTempStart(e.target.value);
                                    setTempPreset("custom");
                                  }}
                                  style={{
                                    height: 28,
                                    padding: "0 6px",
                                    borderRadius: 5,
                                    border: "1px solid #CBD5E1",
                                    fontSize: 11.5,
                                    color: "#0F172A",
                                    background: "#FFFFFF",
                                  }}
                                />
                                <span>-</span>
                                <input
                                  type="date"
                                  value={tempEnd}
                                  onChange={(e) => {
                                    setTempEnd(e.target.value);
                                    setTempPreset("custom");
                                  }}
                                  style={{
                                    height: 28,
                                    padding: "0 6px",
                                    borderRadius: 5,
                                    border: "1px solid #CBD5E1",
                                    fontSize: 11.5,
                                    color: "#0F172A",
                                    background: "#FFFFFF",
                                  }}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* FOOTER BAR: Jakarta Time label + Batal & Update Buttons (Persis Gambar 2) */}
                      <div
                        style={{
                          padding: "10px 16px",
                          background: "#F8FAFC",
                          borderTop: "1px solid #E2E8F0",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <span style={{ fontSize: 11.5, color: "#64748B" }}>
                          {isEn ? "Dates shown in Jakarta Time (WIB)" : "Tanggal ditampilkan dalam Waktu Jakarta (WIB)"}
                        </span>

                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <button
                            type="button"
                            onClick={() => setIsDatePickerOpen(false)}
                            style={{
                              padding: "6px 14px",
                              borderRadius: 6,
                              border: "1px solid #CBD5E1",
                              background: "#FFFFFF",
                              color: "#334155",
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            {isEn ? "Cancel" : "Batal"}
                          </button>

                          <button
                            type="button"
                            onClick={handleApplyDateRangePicker}
                            style={{
                              padding: "6px 18px",
                              borderRadius: 6,
                              border: "none",
                              background: "#0284C7",
                              color: "#FFFFFF",
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: "pointer",
                              boxShadow: "0 1px 3px rgba(2, 132, 199, 0.3)",
                            }}
                          >
                            Update
                          </button>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <SpaceButton
                variant="secondary"
                size="sm"
                iconRight={<ChevronRight size={14} />}
                onClick={handleNextMonth}
                title={isEn ? "Next month" : "Bulan berikutnya"}
              >
                {isEn ? "Next" : "Berikutnya"}
              </SpaceButton>

              <button
                type="button"
                onClick={() => setIsCalendarExpanded((prev) => !prev)}
                aria-expanded={isCalendarExpanded}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  height: 32,
                  padding: "0 11px",
                  borderRadius: 8,
                  border: isCalendarExpanded ? "1px solid #CBD8E8" : "1px solid #1D4ED8",
                  background: isCalendarExpanded ? "#F5F8FD" : "#1D4ED8",
                  color: isCalendarExpanded ? "#1E3A5F" : "#FFFFFF",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  transition: "all 0.15s ease",
                }}
                title={
                  isCalendarExpanded
                    ? isEn
                      ? "Collapse calendar grid"
                      : "Sembunyikan kalender"
                    : isEn
                    ? "Expand calendar grid"
                    : "Tampilkan kalender"
                }
              >
                {isCalendarExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                <span>
                  {isCalendarExpanded
                    ? isEn
                      ? "Hide Calendar"
                      : "Tutup Kalender"
                    : isEn
                    ? "Show Calendar"
                    : "Buka Kalender"}
                </span>
              </button>
            </div>
          </div>

          {isCalendarExpanded && (
            <>
          {/* Day Headers (SEN, SEL, RAB, KAM, JUM, SAB, MIN) */}
          <div className="space-calendar-grid" style={{ marginBottom: 4, gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>
            {(isEn ? DAY_NAMES_EN : DAY_NAMES_ID).map((day) => (
              <div
                key={day}
                className="space-calendar-day-header"
                style={{
                  fontWeight: 700,
                  color: "#475569",
                  minWidth: 0,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {day}
              </div>
            ))}
          </div>

          {/* Calendar Day Cells */}
          <div className="space-calendar-grid" style={{ gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>
            {calendarCells.map((cell, idx) => {
              const cellClasses = [
                "space-calendar-cell",
                cell.isToday ? "today" : "",
                !cell.isCurrentMonth ? "other-month" : "",
                cell.isSelected ? "selected" : "",
                cell.isInActiveRange && !cell.isSelected ? "in-range" : "",
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <div
                  key={`${cell.dateStr}-${idx}`}
                  className={cellClasses}
                  style={{
                    cursor: "pointer",
                    position: "relative",
                    minHeight: 90,
                    minWidth: 0,
                    overflow: "hidden",
                    outline: cell.isSelected ? "2px solid #2563EB" : "none",
                  }}
                  onClick={() => {
                    setSelectedDate(cell.dateStr);
                    setSelectedDateFilter(cell.dateStr);
                    toast.info(`Tanggal dipilih: ${formatShortDateID(cell.dateStr)} (${cell.plans.length} plan)`);
                  }}
                  onDoubleClick={() => handleOpenAddModalForDate(cell.dateStr)}
                  title={`Klik untuk melihat agenda | Double-click untuk tambah plan (${cell.dateStr})`}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minWidth: 0 }}>
                    <span
                      className="space-calendar-date-num"
                      style={{
                        color: cell.isToday
                          ? "#0F2942"
                          : cell.isCurrentMonth
                          ? "#1E293B"
                          : "#94A3B8",
                      }}
                    >
                      {cell.dayNum}
                    </span>
                    {cell.isToday && (
                      <span
                        style={{
                          fontSize: 9,
                          fontWeight: 800,
                          color: "#FFFFFF",
                          background: "#0F2942",
                          padding: "1px 5px",
                          borderRadius: 4,
                          letterSpacing: 0.5,
                          flexShrink: 0,
                        }}
                      >
                        {isEn ? "TODAY" : "HARI INI"}
                      </span>
                    )}
                  </div>

                  {/* Render plan chips inside calendar cell */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 2, minWidth: 0, overflow: "hidden" }}>
                    {cell.plans.slice(0, 3).map((plan) => {
                      const meta = CATEGORY_METAS[plan.category] || CATEGORY_METAS.stuffing;
                      const isCompleted = plan.status === "completed";
                      const catLabel = isEn
                        ? plan.category === "stuffing"
                          ? "Stuffing & Loading"
                          : plan.category === "vessel"
                          ? "Vessel & Shipping"
                          : plan.category === "peb"
                          ? "Docs & Customs"
                          : plan.category === "finance"
                          ? "Finance & L/C"
                          : plan.category === "inspection"
                          ? "Inspection & Quality"
                          : "Meeting & Negotiation"
                        : meta.label;

                      return (
                        <div
                          key={plan.id}
                          className={`space-calendar-event ${plan.category}`}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                            opacity: isCompleted ? 0.85 : 1,
                            textDecoration: "none",
                            fontSize: 10,
                            padding: "2px 5px",
                            borderRadius: 4,
                            minWidth: 0,
                            maxWidth: "100%",
                            overflow: "hidden",
                            boxSizing: "border-box",
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDate(plan.date);
                            setSelectedDateFilter(plan.date);
                            toast.info(`[${catLabel}] ${plan.title} (${plan.time || ""}) - ${plan.status === "completed" ? (isEn ? "Completed" : "Selesai") : (isEn ? "Scheduled" : "Terjadwal")}`);
                          }}
                          title={`${catLabel}: ${plan.title}\nBuyer: ${plan.buyerOrPo || "-"}\nLokasi: ${plan.location || "-"}`}
                        >
                          <span style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: meta.color, flexShrink: 0, marginTop: 4 }} />
                          <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {plan.title}
                          </span>
                        </div>
                      );
                    })}

                    {cell.plans.length > 3 && (
                      <span style={{ fontSize: 9.5, color: "#64748B", fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {isEn ? `+${cell.plans.length - 3} more activities` : `+${cell.plans.length - 3} kegiatan lainnya`}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginTop: 14,
              paddingTop: 12,
              borderTop: "1px solid #F1F5F9",
              flexWrap: "wrap",
              gap: 8,
              fontSize: 11.5,
              color: "#64748B",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <span style={{ fontWeight: 600, color: "#334155" }}>{isEn ? "Activity Categories:" : "Kategori Kegiatan:"}</span>
              {Object.entries(CATEGORY_METAS).map(([catKey, meta]) => {
                const label = isEn
                  ? catKey === "stuffing"
                    ? "Stuffing & Loading"
                    : catKey === "vessel"
                    ? "Vessel & Shipping"
                    : catKey === "peb"
                    ? "Docs & Customs"
                    : catKey === "finance"
                    ? "Finance & L/C"
                    : catKey === "inspection"
                    ? "Inspection & Quality"
                    : "Meeting & Negotiation"
                  : meta.label;
                return (
                  <div key={catKey} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        background: meta.color,
                      }}
                    />
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>
            <span><em>{isEn ? <>Click on a calendar date to view plans or click <strong>+ Schedule Plan</strong>.</> : <>Klik tanggal pada kalender untuk melihat rencana atau klik <strong>+ Buat Jadwal</strong>.</>}</em></span>
          </div>
            </>
          )}
        </div>

        {/* 3. OPERATIONAL PLAN AGENDA PANEL (MENGETAHUI PLAN YANG AKAN DILAKUKAN) */}
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 12,
            padding: "20px",
            boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          {/* Header Panel Agenda */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Clock size={18} color="#0F2942" />
                <h4 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0F172A" }}>
                  {isEn ? "Operational Action Plan & Schedule" : "Daftar Rencana & Action Plan Operasional"}
                </h4>
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: "#0F2942",
                    background: "#E2E8F0",
                    padding: "2px 8px",
                    borderRadius: 12,
                  }}
                >
                  {filteredPlans.length} {isEn ? "Plans" : "Rencana"}
                </span>
              </div>
              <div style={{ margin: "4px 0 0 0", fontSize: 12.5, color: "#64748B", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span>{isEn ? "Showing plans for:" : "Menampilkan rencana untuk:"}</span>
                {selectedDateFilter ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <strong style={{ color: "#0284C7", background: "#F0F9FF", border: "1px solid #BAE6FD", padding: "2px 8px", borderRadius: 6 }}>
                      {formatShortDateID(selectedDateFilter)}
                    </strong>
                    <button
                      type="button"
                      onClick={() => setSelectedDateFilter(null)}
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: "#0F2942",
                        background: "#E2E8F0",
                        border: "none",
                        borderRadius: 4,
                        padding: "2px 8px",
                        cursor: "pointer",
                      }}
                      title={isEn ? "Back to all plans in this period" : "Kembali ke semua rencana periode ini"}
                    >
                      ✕ {isEn ? "Show All" : "Tampilkan Semua"} ({dateRangeBounds.label})
                    </button>
                  </span>
                ) : (
                  <strong>{dateRangeBounds.label}</strong>
                )}
              </div>
            </div>

            {/* Filter Status (Semua, Menunggu, Selesai) & Pencarian */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={{ position: "relative" }}>
                <Search size={14} style={{ position: "absolute", left: 10, top: 9, color: "#94A3B8" }} />
                <input
                  type="text"
                  placeholder={isEn ? "Search plan, buyer, location..." : "Cari plan, buyer, lokasi..."}
                  value={planSearchQuery}
                  onChange={(e) => setPlanSearchQuery(e.target.value)}
                  style={{
                    padding: "6px 12px 6px 30px",
                    fontSize: 12.5,
                    borderRadius: 6,
                    border: "1px solid #CBD5E1",
                    width: 200,
                  }}
                />
              </div>

              <div style={{ display: "flex", background: "#F1F5F9", borderRadius: 6, padding: 2 }}>
                {[
                  { key: "ALL" as const, label: isEn ? "All" : "Semua" },
                  { key: "planned" as const, label: isEn ? `Action Pending (${planStats.pending})` : `Harus Dijalankan (${planStats.pending})` },
                  { key: "completed" as const, label: isEn ? `Completed (${planStats.completed})` : `Selesai (${planStats.completed})` },
                ].map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setPlanStatusFilter(st.key)}
                    style={{
                      padding: "4px 10px",
                      fontSize: 12,
                      fontWeight: planStatusFilter === st.key ? 700 : 500,
                      borderRadius: 4,
                      border: "none",
                      background: planStatusFilter === st.key ? "#FFFFFF" : "transparent",
                      color: planStatusFilter === st.key ? "#0F172A" : "#64748B",
                      cursor: "pointer",
                      boxShadow: planStatusFilter === st.key ? "0 1px 2px rgba(0,0,0,0.05)" : "none",
                    }}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Quick KPI Stats Bar for the Selected Period */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: 12,
            }}
          >
            <div
              style={{
                background: "#FFFFFF",
                border: "1px solid #E2E8F0",
                borderRadius: 10,
                padding: "12px 16px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <div>
                <span style={{ fontSize: 12, fontWeight: 500, color: "#64748B", display: "block" }}>
                  {isEn ? "Total Plans This Period" : "Total Rencana Periode Ini"}
                </span>
                <strong
                  style={{
                    fontSize: 22,
                    fontWeight: 700,
                    color: "#0F172A",
                    fontVariantNumeric: "tabular-nums",
                    lineHeight: 1.3,
                  }}
                >
                  {planStats.total}
                </strong>
              </div>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  background: "#F1F5F9",
                  color: "#475569",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <CalendarIcon size={16} />
              </div>
            </div>

            <div
              style={{
                background: "#FFFFFF",
                border: "1px solid #E2E8F0",
                borderRadius: 10,
                padding: "12px 16px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <div>
                <span style={{ fontSize: 12, fontWeight: 500, color: "#64748B", display: "block" }}>
                  {isEn ? "Action Pending" : "Menunggu Tindakan"}
                </span>
                <strong
                  style={{
                    fontSize: 22,
                    fontWeight: 700,
                    color: "#D97706",
                    fontVariantNumeric: "tabular-nums",
                    lineHeight: 1.3,
                  }}
                >
                  {planStats.pending}
                </strong>
              </div>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  background: "#FFFBEB",
                  color: "#D97706",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Clock size={16} />
              </div>
            </div>

            <div
              style={{
                background: "#FFFFFF",
                border: "1px solid #E2E8F0",
                borderRadius: 10,
                padding: "12px 16px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <div>
                <span style={{ fontSize: 12, fontWeight: 500, color: "#64748B", display: "block" }}>
                  {isEn ? "Completed" : "Telah Dilaksanakan"}
                </span>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                  <strong
                    style={{
                      fontSize: 22,
                      fontWeight: 700,
                      color: "#059669",
                      fontVariantNumeric: "tabular-nums",
                      lineHeight: 1.3,
                    }}
                  >
                    {planStats.completed}
                  </strong>
                  {planStats.total > 0 && (
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: "#64748B" }}>
                      ({Math.round((planStats.completed / planStats.total) * 100)}%)
                    </span>
                  )}
                </div>
              </div>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  background: "#ECFDF5",
                  color: "#059669",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <CheckCircle2 size={16} />
              </div>
            </div>
          </div>

          {/* Plans List Cards */}
          {filteredPlans.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "36px 20px",
                border: "1px dashed #CBD5E1",
                borderRadius: 8,
                background: "#F8FAFC",
              }}
            >
              <CalendarIcon size={32} style={{ color: "#94A3B8", margin: "0 auto 8px" }} />
              <h5 style={{ margin: 0, fontSize: 14, color: "#334155" }}>
                {selectedDateFilter
                  ? (isEn ? `No Scheduled Plans for Date ${formatShortDateID(selectedDateFilter)}` : `Tidak Ada Jadwal Rencana untuk Tanggal ${formatShortDateID(selectedDateFilter)}`)
                  : (isEn ? "No Scheduled Plans for This Period" : `Tidak Ada Jadwal Rencana untuk Periode Ini`)}
              </h5>
              <p style={{ margin: "4px 0 14px 0", fontSize: 12.5, color: "#64748B" }}>
                {selectedDateFilter
                  ? (isEn ? "No activities scheduled for this date. Click below to add a new plan or view the full period." : "Belum ada rencana kegiatan pada tanggal ini. Klik tombol di bawah untuk membuat jadwal baru atau tampilkan seluruh periode.")
                  : (isEn ? `No plans scheduled for ${dateRangeBounds.label}.` : `Belum ada rencana yang dijadwalkan pada ${dateRangeBounds.label}.`)}
              </p>
              <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <SpaceButton
                  variant="primary"
                  size="sm"
                  icon={<Plus size={14} />}
                  onClick={() => handleOpenAddModalForDate(selectedDateFilter || dateRangeBounds.start)}
                >
                  {isEn ? "+ Schedule Plan" : "+ Buat Jadwal Plan"}
                </SpaceButton>
                {selectedDateFilter && (
                  <SpaceButton
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedDateFilter(null)}
                  >
                    {isEn ? "Show All" : "Tampilkan Semua"} ({dateRangeBounds.label})
                  </SpaceButton>
                )}
              </div>
            </div>
          ) : (
            <div
              className="space-card-table-container"
              style={{
                background: "#FFFFFF",
                border: "1px solid #E2E8F0",
                borderRadius: 10,
                overflow: "hidden",
              }}
            >
              <div className="space-table-wrap" style={{ overflowX: "auto" }}>
                <table
                  className="space-table calendar-agenda-table"
                  style={{ width: "100%", minWidth: 900, tableLayout: "fixed", borderCollapse: "collapse" }}
                >
                  <colgroup>
                    <col style={{ width: 46 }} />
                    <col style={{ width: 152 }} />
                    <col />
                    <col style={{ width: 154 }} />
                    <col style={{ width: 204 }} />
                    <col style={{ width: 130 }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th style={{ textAlign: "center" }} />
                      <th style={{ whiteSpace: "nowrap" }}>
                        {isEn ? "Date" : "Tanggal"}
                      </th>
                      <th style={{ whiteSpace: "nowrap" }}>
                        {isEn ? "Agenda" : "Agenda"}
                      </th>
                      <th style={{ whiteSpace: "nowrap" }}>
                        {isEn ? "Category" : "Kategori"}
                      </th>
                      <th style={{ whiteSpace: "nowrap" }}>
                        {isEn ? "Buyer / Ref" : "Buyer / Ref"}
                      </th>
                      <th style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        {isEn ? "Action" : "Aksi"}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPlans.map((plan) => {
                      const meta = CATEGORY_METAS[plan.category] || CATEGORY_METAS.stuffing;
                      const isCompleted = plan.status === "completed";
                      const isTodayPlan = plan.date === "2026-11-24";
                      const buyerParts = (plan.buyerOrPo || "").split(/\s*\/\s*/);
                      const buyerName = buyerParts[0] || "";
                      const buyerRef = buyerParts.slice(1).join(" / ");
                      const catLabel = isEn
                        ? plan.category === "stuffing"
                          ? "Stuffing & Loading"
                          : plan.category === "vessel"
                          ? "Vessel & Shipping"
                          : plan.category === "peb"
                          ? "Docs & Customs"
                          : plan.category === "finance"
                          ? "Finance & L/C"
                          : plan.category === "inspection"
                          ? "Inspection & Quality"
                          : "Meeting & Negotiation"
                        : meta.label;

                      return (
                        <tr
                          key={plan.id}
                          title={plan.notes || undefined}
                          style={{
                            background: isTodayPlan ? "rgba(37, 99, 235, 0.03)" : "#FFFFFF",
                          }}
                        >
                          {/* Col 1: Status Circle */}
                          <td style={{ textAlign: "center" }}>
                            <button
                              type="button"
                              onClick={() => handleTogglePlanStatus(plan.id)}
                              style={{
                                background: "none",
                                border: "none",
                                cursor: "pointer",
                                padding: 0,
                                color: isCompleted ? "#10B981" : "#CBD5E1",
                                display: "inline-flex",
                              }}
                              title={
                                isCompleted
                                  ? isEn
                                    ? "Mark as pending"
                                    : "Tandai belum selesai"
                                  : isEn
                                  ? "Mark as completed"
                                  : "Tandai telah selesai"
                              }
                            >
                              {isCompleted ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                            </button>
                          </td>

                          {/* Col 2: Date & Time */}
                          <td>
                            <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <strong
                                  style={{
                                    fontSize: 12.5,
                                    fontWeight: 600,
                                    color: "#0F172A",
                                    fontVariantNumeric: "tabular-nums",
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  {formatShortDateID(plan.date)}
                                </strong>
                                {isTodayPlan && (
                                  <span
                                    style={{
                                      fontSize: 10,
                                      fontWeight: 700,
                                      background: "#EFF6FF",
                                      color: "#1D4ED8",
                                      border: "1px solid #BFDBFE",
                                      padding: "0px 5px",
                                      borderRadius: 4,
                                      lineHeight: 1.5,
                                      whiteSpace: "nowrap",
                                      flexShrink: 0,
                                    }}
                                  >
                                    {isEn ? "Today" : "Hari Ini"}
                                  </span>
                                )}
                              </div>
                              {plan.time && (
                                <span
                                  style={{
                                    fontSize: 11.5,
                                    color: "#64748B",
                                    fontVariantNumeric: "tabular-nums",
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  {plan.time}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Col 3: Concise 2-line Agenda (Title + Location) */}
                          <td>
                            <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                              <span
                                title={plan.title}
                                style={{
                                  fontSize: 13,
                                  fontWeight: 600,
                                  color: isCompleted ? "#475569" : "#0F172A",
                                  whiteSpace: "nowrap",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                }}
                              >
                                {plan.title}
                              </span>
                              {plan.location && (
                                <span
                                  title={plan.notes ? `${plan.location} — ${plan.notes}` : plan.location}
                                  style={{
                                    fontSize: 11.5,
                                    color: "#64748B",
                                    whiteSpace: "nowrap",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                  }}
                                >
                                  {plan.location}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Col 4: Single Clean Category Pill */}
                          <td>
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 5,
                                fontSize: 11.5,
                                fontWeight: 500,
                                padding: "3px 9px",
                                borderRadius: 99,
                                background: "#F8FAFC",
                                color: "#334155",
                                border: "1px solid #E2E8F0",
                                whiteSpace: "nowrap",
                              }}
                            >
                              <span
                                style={{
                                  width: 6,
                                  height: 6,
                                  borderRadius: "50%",
                                  background: meta.color,
                                  flexShrink: 0,
                                }}
                              />
                              {catLabel}
                            </span>
                          </td>

                          {/* Col 5: Buyer & PO Ref cleanly split on 2 lines */}
                          <td>
                            <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                              {buyerName && (
                                <span
                                  title={buyerName}
                                  style={{
                                    fontSize: 12.5,
                                    fontWeight: 500,
                                    color: "#0F172A",
                                    whiteSpace: "nowrap",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                  }}
                                >
                                  {buyerName}
                                </span>
                              )}
                              {buyerRef && (
                                <span
                                  title={buyerRef}
                                  style={{
                                    fontSize: 11.5,
                                    color: "#64748B",
                                    fontVariantNumeric: "tabular-nums",
                                    whiteSpace: "nowrap",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                  }}
                                >
                                  {buyerRef}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Col 6: Compact Action Buttons */}
                          <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                            <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "flex-end", gap: 6 }}>
                              <button
                                type="button"
                                onClick={() => handleTogglePlanStatus(plan.id)}
                                style={{
                                  height: 28,
                                  padding: "0 10px",
                                  borderRadius: 6,
                                  fontSize: 11.5,
                                  fontWeight: 500,
                                  cursor: "pointer",
                                  whiteSpace: "nowrap",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                  border: isCompleted ? "1px solid #CBD5E1" : "1px solid #10B981",
                                  background: isCompleted ? "#FFFFFF" : "#ECFDF5",
                                  color: isCompleted ? "#475569" : "#047857",
                                }}
                              >
                                {isCompleted ? (
                                  isEn ? "Undo" : "Batal"
                                ) : (
                                  <>
                                    <Check size={12} />
                                    {isEn ? "Done" : "Selesai"}
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDeletePlan(plan.id, plan.title)}
                                style={{
                                  width: 28,
                                  height: 28,
                                  padding: 0,
                                  borderRadius: 6,
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  border: "1px solid #E2E8F0",
                                  background: "#FFFFFF",
                                  color: "#94A3B8",
                                }}
                                title={isEn ? "Delete this plan" : "Hapus jadwal ini"}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4. MODAL: BUAT JADWAL / TAMBAH PLAN EKSPOR */}
      {isPlanModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.6)",
            backdropFilter: "blur(4px)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
          onClick={() => setIsPlanModalOpen(false)}
        >
          <div
            style={{
              background: "#FFFFFF",
              borderRadius: 14,
              maxWidth: 580,
              width: "100%",
              maxHeight: "90vh",
              overflowY: "auto",
              boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
              border: "1px solid #E2E8F0",
              padding: "24px",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, borderBottom: "1px solid #E2E8F0", paddingBottom: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "#0F172A" }}>
                  + Buat Jadwal &amp; Rencana Plan Ekspor
                </h3>
                <small style={{ color: "#64748B" }}>
                  Tambahkan action plan operasional agar jadwal pengapalan terlaksana tepat waktu.
                </small>
              </div>
              <button
                type="button"
                onClick={() => setIsPlanModalOpen(false)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: "#94A3B8",
                  padding: 4,
                }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Quick Template Chips */}
            <div style={{ marginBottom: 16, padding: "10px 12px", background: "#F8FAFC", borderRadius: 8, border: "1px solid #E2E8F0" }}>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: "#475569", display: "block", marginBottom: 6 }}>
                Pilihan Cepat Rencana Ekspor:
              </span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {[
                  { title: "Stuffing Kontainer 40HC", category: "stuffing" as const, loc: "Gudang Belawan" },
                  { title: "Inspeksi Karantina & Fumigasi", category: "inspection" as const, loc: "Depo Kontainer" },
                  { title: "Closing PEB Bea Cukai", category: "peb" as const, loc: "Portal Ceisa 4.0" },
                  { title: "Pelunasan 70% L/C Buyer", category: "finance" as const, loc: "Bank Mandiri" },
                  { title: "ETD Kapal Kontainer", category: "vessel" as const, loc: "Pelabuhan Tanjung Priok" },
                  { title: "Rapat Koordinasi Buyer", category: "meeting" as const, loc: "Zoom Meeting" },
                ].map((tpl) => (
                  <button
                    key={tpl.title}
                    type="button"
                    onClick={() => handleApplyPlanTemplate(tpl.title, tpl.category, tpl.loc)}
                    style={{
                      padding: "3px 8px",
                      borderRadius: 4,
                      fontSize: 11,
                      border: "1px solid #CBD5E1",
                      background: "#FFFFFF",
                      color: "#334155",
                      cursor: "pointer",
                    }}
                  >
                    + {tpl.title}
                  </button>
                ))}
              </div>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSavePlan} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {/* Judul Rencana */}
              <div>
                <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: "#334155", marginBottom: 4 }}>
                  Judul Rencana / Kegiatan Plan <span style={{ color: "#E11D48" }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Misal: Stuffing 40HC Kopi Arabika, Uji Fumigasi, Closing PEB..."
                  value={newPlanTitle}
                  onChange={(e) => setNewPlanTitle(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 6,
                    border: "1px solid #CBD5E1",
                    fontSize: 13,
                  }}
                />
              </div>

              {/* Kategori Kegiatan */}
              <div>
                <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: "#334155", marginBottom: 4 }}>
                  Kategori Kegiatan <span style={{ color: "#E11D48" }}>*</span>
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                  {Object.entries(CATEGORY_METAS).map(([key, meta]) => {
                    const isSelected = newPlanCategory === key;
                    const IconComp = meta.icon;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setNewPlanCategory(key as ExportPlan["category"])}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "8px 10px",
                          borderRadius: 6,
                          border: isSelected ? `2px solid ${meta.color}` : "1px solid #E2E8F0",
                          background: isSelected ? meta.bgColor : "#FFFFFF",
                          color: isSelected ? meta.color : "#334155",
                          fontSize: 12,
                          fontWeight: isSelected ? 700 : 500,
                          cursor: "pointer",
                        }}
                      >
                        <IconComp size={14} />
                        <span>{meta.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tanggal & Waktu Pelaksanaan */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: "#334155", marginBottom: 4 }}>
                    Tanggal Pelaksanaan <span style={{ color: "#E11D48" }}>*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={newPlanDate}
                    onChange={(e) => setNewPlanDate(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 6,
                      border: "1px solid #CBD5E1",
                      fontSize: 13,
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: "#334155", marginBottom: 4 }}>
                    Jam / Waktu Pelaksanaan
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: 09:00 WIB"
                    value={newPlanTime}
                    onChange={(e) => setNewPlanTime(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 6,
                      border: "1px solid #CBD5E1",
                      fontSize: 13,
                    }}
                  />
                </div>
              </div>

              {/* Terkait Buyer / PO & Lokasi */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: "#334155", marginBottom: 4 }}>
                    Terkait Pesanan / Buyer
                  </label>
                  <input
                    type="text"
                    placeholder="Misal: Global Coffee LLC / PO-2026/US/089"
                    value={newPlanBuyer}
                    onChange={(e) => setNewPlanBuyer(e.target.value)}
                    list="buyers-list"
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 6,
                      border: "1px solid #CBD5E1",
                      fontSize: 13,
                    }}
                  />
                  <datalist id="buyers-list">
                    {allTransactions.map((t) => (
                      <option key={t.id} value={`${t.buyer || ""} (${t.reference || ""})`} />
                    ))}
                    <option value="Global Coffee LLC / Amerika Serikat" />
                    <option value="Hamburg Roasters B.V. / Belanda" />
                    <option value="Al-Barakah Global Trading / UEA" />
                    <option value="Marubeni Specialty / Jepang" />
                    <option value="Nordic Pantry AB / Swedia" />
                    <option value="Van Dijk Furniture BV / Belanda" />
                    <option value="Siam Bio Agro Co. / Thailand" />
                  </datalist>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: "#334155", marginBottom: 4 }}>
                    Lokasi / Fasilitas
                  </label>
                  <input
                    type="text"
                    placeholder="Misal: Gudang Belawan / Pelabuhan / Zoom"
                    value={newPlanLocation}
                    onChange={(e) => setNewPlanLocation(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 6,
                      border: "1px solid #CBD5E1",
                      fontSize: 13,
                    }}
                  />
                </div>
              </div>

              {/* Tingkat Prioritas */}
              <div>
                <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: "#334155", marginBottom: 4 }}>
                  Tingkat Prioritas
                </label>
                <div style={{ display: "flex", gap: 10 }}>
                  {[
                    { key: "high" as const, label: "Prioritas Tinggi (Ketat)", color: "#E11D48" },
                    { key: "medium" as const, label: "Prioritas Sedang (Normal)", color: "#D97706" },
                    { key: "low" as const, label: "Prioritas Rendah (Fleksibel)", color: "#475569" },
                  ].map((p) => (
                    <label
                      key={p.key}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: 12.5,
                        cursor: "pointer",
                        color: newPlanPriority === p.key ? p.color : "#475569",
                        fontWeight: newPlanPriority === p.key ? 700 : 500,
                      }}
                    >
                      <input
                        type="radio"
                        name="priority"
                        checked={newPlanPriority === p.key}
                        onChange={() => setNewPlanPriority(p.key)}
                      />
                      <span>{p.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Catatan / Instruksi SOP */}
              <div>
                <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: "#334155", marginBottom: 4 }}>
                  Catatan Khusus / SOP Ekspor
                </label>
                <textarea
                  rows={2}
                  placeholder="Catatan dokumen pendukung, nomor segel, person-in-charge (PIC), dsb..."
                  value={newPlanNotes}
                  onChange={(e) => setNewPlanNotes(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 6,
                    border: "1px solid #CBD5E1",
                    fontSize: 12.5,
                  }}
                />
              </div>

              {/* Actions Footer */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 10,
                  marginTop: 12,
                  paddingTop: 12,
                  borderTop: "1px solid #E2E8F0",
                }}
              >
                <button
                  type="button"
                  onClick={() => setIsPlanModalOpen(false)}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 6,
                    border: "1px solid #CBD5E1",
                    background: "#FFFFFF",
                    color: "#475569",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  style={{
                    padding: "8px 18px",
                    borderRadius: 6,
                    border: "none",
                    background: "#0F2942",
                    color: "#FFFFFF",
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Simpan &amp; Jadwalkan Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
