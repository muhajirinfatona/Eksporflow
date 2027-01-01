import type { ApprovalDecision, PartnerEntry } from "@/hooks/useWorkspaceFlow";
import { fetchLiveFxRates, getOfflineFallbackFx, type LiveFxSnapshot } from "@/lib/liveFx";
import { trpc } from "@/lib/trpc";
import {
  calculateEffectiveCostPerMt,
  calculateExportPricingModel,
  CostUnit,
  DynamicHppItem,
  ExportCalculatorResult,
  IncotermChainRow,
} from "@shared/exportCalculator";
import {
  convertCurrencyValue,
  formatCurrencyAmount,
  getBiRateForCurrency,
  getRecommendedCurrencyForCountry,
  OFFICIAL_BI_RATES,
  SUPPORTED_CURRENCIES,
} from "@shared/currencies";
import { INCOTERM_TEMPLATES } from "@shared/costFactors";
import { formatNumber } from "@shared/format";
import type { ScreenId } from "@shared/risk";
import type { Incoterm, LineItem, Shipment } from "@shared/shipment";
import {
  ArrowRightLeft,
  ArrowUpRight,
  Calculator,
  Check,
  ClipboardCheck,
  Layers,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Truck,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Field, SectionTitle, SelectField, SpaceTabs, StatusPill } from "./Primitives";

export type DynamicLogisticRow = {
  id: string;
  name: string;
  amount: number;
  unit: CostUnit;
  stage: "FCA" | "FOB" | "CFR" | "CIF" | "DAP" | "DPU" | "DDP";
};

export function PricingModule({
  shipment,
  update,
  updateNumber,
  updateLineItems,
  pricing: _pricing,
  navigate,
  partners,
  applyPartner,
  effectiveApprovalStatus,
}: {
  shipment: Shipment;
  update: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  updateNumber: (key: keyof Shipment, value: string) => void;
  updateLineItems: (items: LineItem[]) => void;
  pricing: any;
  navigate: (screen: ScreenId) => void;
  partners: PartnerEntry[];
  applyPartner: (partner: PartnerEntry) => void;
  effectiveApprovalStatus: ApprovalDecision;
}) {
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [targetConvertCurrency, setTargetConvertCurrency] = useState<string>("USD");
  const [pricingTab, setPricingTab] = useState<"params" | "hpp" | "logistics" | "incoterms">("params");

  // Satuan aktif transaksi (kg atau ton/MT)
  const isKg = shipment.unit?.toLowerCase() === "kg";
  const [displayUnit, setDisplayUnit] = useState<"kg" | "MT">(isKg ? "kg" : "MT");

  // Jika satuan shipment diubah di form atas, sinkronkan opsi tampilan
  useEffect(() => {
    setDisplayUnit(isKg ? "kg" : "MT");
  }, [isKg]);

  // Kuantitas dalam satuan MT (Metric Ton) untuk perhitungan resmi
  const quantityInMt = Math.max(
    0.01,
    isKg ? (shipment.quantity || 1) / 1000 : (shipment.quantity || 1)
  );

  // Target persentase keuntungan eksportir (%)
  const markupPercent = shipment.margin > 0 ? shipment.margin : 15;

  // Persentase Hasil Jadi (Yield) bahan baku
  const [yieldPercent, setYieldPercent] = useState<number>(90);

  // Penawaran dari pembeli per MT
  const [buyerOfferPerMt, setBuyerOfferPerMt] = useState<number>(
    shipment.unitPrice
      ? (isKg ? shipment.unitPrice * 1000 : shipment.unitPrice)
      : 1850
  );

  // State Bagian A: Daftar Komponen Biaya Modal (HPP) Fleksibel & Dinamis
  const [hppItems, setHppItems] = useState<DynamicHppItem[]>(() => {
    const isIdr = shipment.currency === "IDR";
    if (isIdr) {
      return [
        {
          id: "hpp-raw",
          name: "Bahan baku mentah (dari pemasok / petani)",
          amount: 18000,
          unit: "kg",
          applyYield: true,
        },
        {
          id: "hpp-freight",
          name: "Ongkos angkut bahan ke gudang olah",
          amount: 350,
          unit: "kg",
          applyYield: false,
        },
        {
          id: "hpp-process",
          name: "Biaya olah, sortir & perapian mutu",
          amount: 650,
          unit: "kg",
          applyYield: false,
        },
        {
          id: "hpp-labor",
          name: "Upah pekerja olah & packing",
          amount: 450,
          unit: "kg",
          applyYield: false,
        },
        {
          id: "hpp-overhead",
          name: "Sewa gudang, listrik & operasional",
          amount: 300,
          unit: "kg",
          applyYield: false,
        },
        {
          id: "hpp-pack",
          name: "Kemasan ekspor (karung/karton food-grade)",
          amount: 400,
          unit: "kg",
          applyYield: false,
        },
        {
          id: "hpp-label",
          name: "Label kemasan, stiker & barcode",
          amount: 150,
          unit: "kg",
          applyYield: false,
        },
        {
          id: "hpp-qc",
          name: "Uji laboratorium mutu (COA)",
          amount: 2500000,
          unit: "dokumen",
          applyYield: false,
        },
        {
          id: "hpp-prep",
          name: "Biaya persiapan pesanan (tetap)",
          amount: 1500000,
          unit: "order",
          applyYield: false,
        },
      ];
    }
    return [
      {
        id: "hpp-raw",
        name: "Bahan baku mentah (Sourcing / Supplier)",
        amount: 1.2,
        unit: "kg",
        applyYield: true,
      },
      {
        id: "hpp-freight",
        name: "Ongkos angkut bahan ke gudang",
        amount: 35,
        unit: "MT",
        applyYield: false,
      },
      {
        id: "hpp-process",
        name: "Biaya pengolahan & standarisasi mutu",
        amount: 65,
        unit: "MT",
        applyYield: false,
      },
      {
        id: "hpp-labor",
        name: "Upah pekerja olah & packing",
        amount: 45,
        unit: "MT",
        applyYield: false,
      },
      {
        id: "hpp-overhead",
        name: "Sewa tempat & utilitas gudang",
        amount: 30,
        unit: "MT",
        applyYield: false,
      },
      {
        id: "hpp-pack",
        name: "Kemasan ekspor",
        amount: 40,
        unit: "MT",
        applyYield: false,
      },
      {
        id: "hpp-label",
        name: "Label & stiker barcode",
        amount: 15,
        unit: "MT",
        applyYield: false,
      },
      {
        id: "hpp-qc",
        name: "Uji lab sertifikasi mutu (COA)",
        amount: 200,
        unit: "dokumen",
        applyYield: false,
      },
      {
        id: "hpp-prep",
        name: "Biaya persiapan pesanan (tetap)",
        amount: 200,
        unit: "order",
        applyYield: false,
      },
    ];
  });

  // State Bagian B: Biaya Pengiriman & Dokumen Fleksibel & Dinamis
  const [logisticItems, setLogisticItems] = useState<DynamicLogisticRow[]>(() => {
    const isIdr = shipment.currency === "IDR";
    if (isIdr) {
      return [
        {
          id: "fca-trucking",
          name: "Truk dari gudang ke pelabuhan muat (Inland POL)",
          amount: 350000,
          unit: "MT",
          stage: "FCA",
        },
        {
          id: "fca-customs",
          name: "Izin ekspor Bea Cukai (PEB)",
          amount: 1750000,
          unit: "dokumen",
          stage: "FCA",
        },
        {
          id: "fca-docs",
          name: "Sertifikat ekspor (Karantina, SKA/COO, Fumigasi)",
          amount: 2200000,
          unit: "dokumen",
          stage: "FCA",
        },
        {
          id: "fob-terminal",
          name: "Biaya bongkar muat pelabuhan asal (THC POL)",
          amount: 120000,
          unit: "MT",
          stage: "FOB",
        },
        {
          id: "cfr-freight",
          name: "Ongkos kapal kontainer internasional (Ocean Freight)",
          amount: 1250000,
          unit: "MT",
          stage: "CFR",
        },
        {
          id: "cif-insurance",
          name: "Asuransi pengiriman laut (Marine Cargo)",
          amount: 150000,
          unit: "MT",
          stage: "CIF",
        },
        {
          id: "dap-lastmile",
          name: "Truk antar ke gudang pembeli (Last-Mile)",
          amount: 350000,
          unit: "MT",
          stage: "DAP",
        },
        {
          id: "ddp-duty",
          name: "Pajak & bea masuk negara tujuan (khusus DDP)",
          amount: 650000,
          unit: "MT",
          stage: "DDP",
        },
      ];
    }
    return [
      {
        id: "fca-trucking",
        name: "Truk ke pelabuhan muat (Inland POL)",
        amount: 25,
        unit: "MT",
        stage: "FCA",
      },
      {
        id: "fca-customs",
        name: "Izin ekspor Bea Cukai (PEB)",
        amount: 150,
        unit: "dokumen",
        stage: "FCA",
      },
      {
        id: "fca-docs",
        name: "Sertifikat ekspor (COO, Fumigasi)",
        amount: 180,
        unit: "dokumen",
        stage: "FCA",
      },
      {
        id: "fob-terminal",
        name: "Biaya bongkar muat pelabuhan muat (THC POL)",
        amount: 20,
        unit: "MT",
        stage: "FOB",
      },
      {
        id: "cfr-freight",
        name: "Ocean freight kapal kontainer",
        amount: 110,
        unit: "MT",
        stage: "CFR",
      },
      {
        id: "cif-insurance",
        name: "Asuransi pengiriman laut",
        amount: 12,
        unit: "MT",
        stage: "CIF",
      },
      {
        id: "dap-lastmile",
        name: "Truk antar ke gudang pembeli",
        amount: 25,
        unit: "MT",
        stage: "DAP",
      },
      {
        id: "ddp-duty",
        name: "Pajak & bea masuk (DDP)",
        amount: 45,
        unit: "MT",
        stage: "DDP",
      },
    ];
  });

  // Konversi logisticItems ke format AdditionalCostItem untuk kalkulator resmi
  const normalizedAdditionalCosts = useMemo(() => {
    return logisticItems.map((item) => {
      const isFixed = item.unit === "order" || item.unit === "dokumen";
      const isPerContainer = item.unit === "kontainer";
      const isPerKg = item.unit === "kg";

      if (isFixed) {
        return {
          id: item.id,
          name: item.name,
          perMt: 0,
          fixedOrder: item.amount,
          stage: item.stage,
          description: "",
        };
      }
      if (isPerContainer) {
        const numContainers = Math.max(1, Math.ceil(quantityInMt / 20));
        return {
          id: item.id,
          name: item.name,
          perMt: (item.amount * numContainers) / quantityInMt,
          fixedOrder: 0,
          stage: item.stage,
          description: "",
        };
      }
      if (isPerKg) {
        return {
          id: item.id,
          name: item.name,
          perMt: item.amount * 1000,
          fixedOrder: 0,
          stage: item.stage,
          description: "",
        };
      }
      return {
        id: item.id,
        name: item.name,
        perMt: item.amount,
        fixedOrder: 0,
        stage: item.stage,
        description: "",
      };
    });
  }, [logisticItems, quantityInMt]);

  // Perhitungan Rantai Harga & Profitabilitas
  const exportCalcResult: ExportCalculatorResult = useMemo(() => {
    return calculateExportPricingModel({
      currency: shipment.currency,
      quantityMt: quantityInMt,
      targetMarkup: markupPercent / 100,
      buyerPricePerMt: buyerOfferPerMt,
      dynamicHppItems: hppItems,
      yieldPercent: yieldPercent,
      additionalCosts: normalizedAdditionalCosts,
    });
  }, [hppItems, yieldPercent, normalizedAdditionalCosts, quantityInMt, markupPercent, buyerOfferPerMt, shipment.currency]);

  // Baris aktif Incoterm yang dipilih
  const activeChainRow = useMemo(() => {
    const term = shipment.incoterm || "CIF";
    return exportCalcResult.chain.find((r) => r.term === term) || exportCalcResult.chain[0];
  }, [exportCalcResult.chain, shipment.incoterm]);

  // Sinkronisasi otomatis nilai unitPrice ke data transaksi
  useEffect(() => {
    if (!activeChainRow) return;
    const unitPriceConverted = isKg
      ? Number((activeChainRow.targetPricePerMt / 1000).toFixed(4))
      : Number(activeChainRow.targetPricePerMt.toFixed(2));

    if (Math.abs((shipment.unitPrice || 0) - unitPriceConverted) > 0.01) {
      update("unitPrice", unitPriceConverted);
      if (shipment.lineItems && shipment.lineItems.length > 0) {
        const updated = shipment.lineItems.map((item, idx) =>
          idx === 0 ? { ...item, unitPrice: unitPriceConverted } : item
        );
        updateLineItems(updated);
      }
    }
  }, [activeChainRow, isKg, shipment.unitPrice, update, updateLineItems, shipment.lineItems]);

  // Kurs Valas Live & Konversi
  const recommendedCurrency = getRecommendedCurrencyForCountry(shipment.buyerCountry);
  const initialBiCur =
    shipment.currency !== "IDR"
      ? shipment.currency
      : recommendedCurrency?.code && recommendedCurrency.code !== "IDR"
      ? recommendedCurrency.code
      : "USD";
  const [selectedBiCurrency, setSelectedBiCurrency] = useState<string>(initialBiCur);
  const [liveFx, setLiveFx] = useState<LiveFxSnapshot>(() => getOfflineFallbackFx());
  const [isFetchingFx, setIsFetchingFx] = useState<boolean>(false);

  const syncLiveFx = async (forceRefresh = false, showToast = false) => {
    setIsFetchingFx(true);
    try {
      const snap = await fetchLiveFxRates(forceRefresh);
      setLiveFx(snap);
      if (showToast) {
        const activeRow = getBiRateForCurrency(selectedBiCurrency, snap.crossRates);
        if (snap.isLive) {
          toast.success(
            `Kurs live diperbarui · 1 ${activeRow.currency} = Rp ${formatNumber(activeRow.middleRate, 2)}`
          );
        } else {
          toast.info("Menggunakan kurs acuan offline sementara.");
        }
      }
    } finally {
      setIsFetchingFx(false);
    }
  };

  useEffect(() => {
    let active = true;
    const run = async () => {
      setIsFetchingFx(true);
      try {
        const snap = await fetchLiveFxRates(false);
        if (active) setLiveFx(snap);
      } finally {
        if (active) setIsFetchingFx(false);
      }
    };
    void run();
    const timer = window.setInterval(() => {
      void fetchLiveFxRates(true).then((snap) => {
        if (active) setLiveFx(snap);
      });
    }, 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const {
    data: serverRates,
    isFetching: isFetchingServerRates,
    refetch: refetchServerRates,
  } = trpc.rates.getLatest.useQuery(undefined, {
    refetchOnWindowFocus: false,
    staleTime: 60 * 1000,
  });

  const isFetchingRates = isFetchingFx || isFetchingServerRates;
  const activeRatesList = liveFx.crossRates;
  const activeBiRate = getBiRateForCurrency(selectedBiCurrency, activeRatesList);
  const biSellRate = activeBiRate.sellRate;
  const biBuyRate = activeBiRate.buyRate;
  const biMiddleRate = activeBiRate.middleRate;
  const currentFxRate = shipment.exchangeRate > 0 ? shipment.exchangeRate : biSellRate;
  const liveUpdatedTimeLabel = useMemo(() => {
    const d = new Date(liveFx.fetchedAt);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  }, [liveFx.fetchedAt]);

  // Konversi Mata Uang Acuan
  const defaultDualTarget =
    shipment.currency === "IDR"
      ? recommendedCurrency?.code && recommendedCurrency.code !== "IDR"
        ? recommendedCurrency.code
        : "USD"
      : "IDR";
  const [buyerDualCurrency, setBuyerDualCurrency] = useState<string>(defaultDualTarget);
  const activeDualCurrency = shipment.currency === "IDR" ? buyerDualCurrency : "IDR";

  const convertedTotalOffer = convertCurrencyValue(
    activeChainRow.totalTargetOrder,
    shipment.currency,
    activeDualCurrency,
    currentFxRate,
    liveFx.isLive ? liveFx.rates : serverRates?.rates
  );

  // Helper HPP Handlers
  const handleUpdateHppItem = (
    id: string,
    field: "name" | "amount" | "unit" | "applyYield",
    val: any
  ) => {
    setHppItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, [field]: val } : it))
    );
  };

  const handleDeleteHppItem = (id: string) => {
    setHppItems((prev) => prev.filter((it) => it.id !== id));
    toast.success("Baris biaya modal dihapus");
  };

  const handleAddHppItem = () => {
    const newItem: DynamicHppItem = {
      id: "hpp-" + Date.now(),
      name: "Biaya Modal Baru",
      amount: 0,
      unit: isKg ? "kg" : "MT",
      applyYield: false,
    };
    setHppItems((prev) => [...prev, newItem]);
    toast.success("Baris biaya modal baru ditambahkan");
  };

  // Helper Logistic Handlers
  const handleUpdateLogisticItem = (
    id: string,
    field: "name" | "amount" | "unit" | "stage",
    val: any
  ) => {
    setLogisticItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, [field]: val } : it))
    );
  };

  const handleDeleteLogisticItem = (id: string) => {
    setLogisticItems((prev) => prev.filter((it) => it.id !== id));
    toast.success("Baris biaya pengiriman dihapus");
  };

  const handleAddLogisticItem = () => {
    const newItem: DynamicLogisticRow = {
      id: "log-" + Date.now(),
      name: "Biaya Pengiriman Baru",
      amount: 0,
      unit: "dokumen",
      stage: (shipment.incoterm as any) || "FOB",
    };
    setLogisticItems((prev) => [...prev, newItem]);
    toast.success("Baris biaya pengiriman baru ditambahkan");
  };

  // Muat contoh simulasi data
  const handleLoadSampleData = () => {
    if (!shipment.product || shipment.product === "Produk Ekspor") {
      update("product", "Komoditas Ekspor Siap Kirim");
    }
    update("quantity", 20);
    update("unit", "ton");
    update("incoterm", "CIF");
    update("margin", 15);
    setYieldPercent(90);

    if (shipment.currency === "USD") {
      setBuyerOfferPerMt(1900);
    } else {
      setBuyerOfferPerMt(29500000);
    }
    toast.success("Contoh simulasi angka diterapkan");
  };

  const handleApplyBiRate = (type: "sell" | "middle" | "buy") => {
    const rateVal = type === "sell" ? biSellRate : type === "middle" ? biMiddleRate : biBuyRate;
    const label =
      type === "sell"
        ? `Kurs Jual BI ${activeBiRate.currency}`
        : type === "middle"
        ? `Kurs Tengah BI ${activeBiRate.currency}`
        : `Kurs Beli BI ${activeBiRate.currency}`;
    update("exchangeRate", Number(rateVal.toFixed(2)));
    update("exchangeRateDate", new Date().toISOString().slice(0, 10));
    update("exchangeRateSource", `Bank Indonesia (${label})`);
    toast.success(`${label} diterapkan: Rp ${formatNumber(rateVal, 2)}`);
  };

  return (
    <div className="tab-pane active pricing-screen" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* 4 Kartu KPI Minimalis (Standar Dashboard) */}
      <div className="space-crm-stats-row" style={{ marginBottom: 0 }}>
        <div className="space-stat-card-simple">
          <div className="space-stat-simple-head">
            <span className="space-stat-simple-title">Total HPP Produk</span>
            <span className="space-stat-simple-icon blue"><Package size={16} /></span>
          </div>
          <div className="space-stat-simple-value">
            {formatCurrencyAmount(exportCalcResult.totalHppOrder, shipment.currency)}
          </div>
          <span className="space-stat-simple-meta">
            {formatCurrencyAmount(exportCalcResult.totalHppPerMt, shipment.currency)} / MT
          </span>
        </div>

        <div className="space-stat-card-simple">
          <div className="space-stat-simple-head">
            <span className="space-stat-simple-title">Biaya Kirim &amp; Dok.</span>
            <span className="space-stat-simple-icon amber"><Truck size={16} /></span>
          </div>
          <div className="space-stat-simple-value">
            {formatCurrencyAmount(activeChainRow.cumulativeCostPerMt * quantityInMt, shipment.currency)}
          </div>
          <span className="space-stat-simple-meta">
            Incoterm {shipment.incoterm || "CIF"}
          </span>
        </div>

        <div className="space-stat-card-simple">
          <div className="space-stat-simple-head">
            <span className="space-stat-simple-title">Total Penawaran</span>
            <span className="space-stat-simple-icon blue"><Calculator size={16} /></span>
          </div>
          <div className="space-stat-simple-value">
            {formatCurrencyAmount(activeChainRow.totalTargetOrder, shipment.currency)}
          </div>
          <span className="space-stat-simple-meta">
            {formatCurrencyAmount(
              isKg ? activeChainRow.targetPricePerMt / 1000 : activeChainRow.targetPricePerMt,
              shipment.currency
            )} / {shipment.unit || "ton"}
          </span>
        </div>

        <div className="space-stat-card-simple">
          <div className="space-stat-simple-head">
            <span className="space-stat-simple-title">Estimasi Margin</span>
            <span className="space-stat-simple-icon green"><Check size={16} /></span>
          </div>
          <div className="space-stat-simple-value">
            +{formatCurrencyAmount(activeChainRow.totalTargetProfitOrder, shipment.currency)}
          </div>
          <span className="space-stat-simple-meta positive">
            Target {markupPercent}% · {effectiveApprovalStatus}
          </span>
        </div>
      </div>

      <div className="pricing-layout">
        <section className="pricing-main" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <SpaceTabs
            variant="pills"
            activeTab={pricingTab}
            onChange={(t) => setPricingTab(t as "params" | "hpp" | "logistics" | "incoterms")}
            tabs={[
              { id: "params", label: "Parameter & Kurs", icon: <Calculator size={14} /> },
              { id: "hpp", label: "Modal Produk (HPP)", icon: <Package size={14} />, count: hppItems.length },
              { id: "logistics", label: "Biaya Kirim & Dok.", icon: <Truck size={14} />, count: logisticItems.length },
              { id: "incoterms", label: "Incoterms", icon: <Layers size={14} />, count: exportCalcResult.chain.length },
            ]}
          />

          {/* TAB 1: PARAMETER PESANAN & KURS BI */}
          {pricingTab === "params" && (
          <div className="calc-sheet-card pricing-params-card">
            <div className="calc-sheet-header">
              <div className="calc-sheet-title-group">
                <div className="calc-sheet-titles">
                  <h3>Parameter Pesanan</h3>
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                {partners.length > 0 && (
                  <select
                    className="clean-select"
                    style={{ height: 32, padding: "0 10px", fontSize: 12 }}
                    value=""
                    aria-label="Isi cepat dari direktori mitra"
                    onChange={(event) => {
                      const found = partners.find((p) => p.id === event.target.value);
                      if (found) {
                        applyPartner(found);
                        toast.success(`Pembeli ${found.name} diterapkan`);
                      }
                    }}
                  >
                    <option value="">Pilih buyer...</option>
                    {partners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.country})
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  className="section-factor-btn"
                  onClick={handleLoadSampleData}
                  title="Muat contoh simulasi angka ekspor"
                >
                  <RotateCcw size={12} /> Muat Simulasi
                </button>
              </div>
            </div>

            <div className="form-grid four">
              <Field
                label="Produk"
                value={shipment.product}
                placeholder="Nama komoditas"
                onChange={(value) => update("product", value)}
              />

              <Field
                label="Jumlah"
                value={shipment.quantity}
                type="number"
                onChange={(value) => updateNumber("quantity", value)}
              />

              <SelectField
                label="Satuan"
                value={shipment.unit}
                onChange={(val) => {
                  update("unit", val);
                  if (shipment.lineItems.length > 0) {
                    const updated = shipment.lineItems.map((item, idx) =>
                      idx === 0 ? { ...item, unit: val } : item
                    );
                    updateLineItems(updated);
                  }
                }}
              >
                <option value="ton">MT (Ton)</option>
                <option value="kg">Kilogram (kg)</option>
                <option value="carton">Karton</option>
                <option value="bag">Karung</option>
              </SelectField>

              <SelectField
                label="Incoterm"
                value={shipment.incoterm}
                onChange={(value) => update("incoterm", value as Incoterm)}
              >
                {["EXW", "FCA", "FAS", "FOB", "CFR", "CIF", "CPT", "CIP", "DAP", "DPU", "DDP"].map(
                  (term) => (
                    <option key={term} value={term}>
                      {term}
                    </option>
                  )
                )}
              </SelectField>

              <Field
                label="Pelabuhan Tujuan"
                value={shipment.namedPlace}
                placeholder="Contoh: Rotterdam"
                onChange={(value) => update("namedPlace", value)}
              />

              <div className="field">
                <span>Mata Uang</span>
                <div className="input-shell select-shell">
                  <select
                    value={shipment.currency}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value !== shipment.currency) {
                        setTargetConvertCurrency(value);
                        setShowConvertModal(true);
                      }
                    }}
                  >
                    {SUPPORTED_CURRENCIES.map((cur) => (
                      <option key={cur.code} value={cur.code}>
                        {cur.code} · {cur.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <Field
                label="Target Margin"
                value={shipment.margin}
                type="number"
                suffix="%"
                step="0.5"
                onChange={(value) => updateNumber("margin", value)}
              />

              <Field
                label={`Tawaran Buyer (${displayUnit === "kg" ? "/kg" : "/MT"})`}
                value={
                  displayUnit === "kg"
                    ? Number((buyerOfferPerMt / 1000).toFixed(2))
                    : buyerOfferPerMt
                }
                type="number"
                prefix={shipment.currency}
                onChange={(value) => {
                  const val = parseFloat(value) || 0;
                  setBuyerOfferPerMt(displayUnit === "kg" ? val * 1000 : val);
                }}
              />
            </div>

            {/* KURS VALAS LIVE RINGKAS (AUTO-UPDATE + KLIK LANGSUNG TERAPKAN) */}
            <div className="fx-clean-bar fx-compact-bar">
              <div className="fx-clean-head">
                <div className="fx-clean-title">
                  <span className="fx-pulse-dot" />
                  <b>{liveFx.isLive ? "Kurs Live" : "Kurs Acuan"}</b>
                  <span style={{ fontSize: 11.5, color: "#64748b", fontWeight: 400 }}>
                    · {liveFx.isLive && liveUpdatedTimeLabel ? `Update ${liveUpdatedTimeLabel}` : "Klik untuk menerapkan"}
                  </span>
                </div>

                <div className="fx-clean-picker">
                  <select
                    className="fx-select-sm"
                    aria-label="Mata uang kurs"
                    value={selectedBiCurrency}
                    onChange={(e) => setSelectedBiCurrency(e.target.value)}
                  >
                    {activeRatesList.map((r) => (
                      <option key={r.currency} value={r.currency}>
                        {r.currency} · {r.currencyName}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    className="fx-refresh-icon-btn"
                    onClick={() => {
                      void syncLiveFx(true, true);
                      void refetchServerRates();
                    }}
                    disabled={isFetchingRates}
                    title="Segarkan kurs valas live"
                  >
                    <RefreshCw size={13} className={isFetchingRates ? "spin" : ""} />
                  </button>
                </div>
              </div>

              <div className="fx-clean-rates-grid">
                {[
                  { key: "sell" as const, label: "Kurs Jual", rate: biSellRate },
                  { key: "middle" as const, label: "Kurs Tengah", rate: biMiddleRate },
                  { key: "buy" as const, label: "Kurs Beli", rate: biBuyRate },
                ].map((opt) => {
                  const isSelected = Math.abs(shipment.exchangeRate - opt.rate) < 1;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      className={`fx-rate-cell fx-rate-pickable ${isSelected ? "active" : ""}`}
                      onClick={() => handleApplyBiRate(opt.key)}
                    >
                      <div className="cell-top-row">
                        <span className="cell-label">
                          {opt.label} ({activeBiRate.currency})
                        </span>
                        {isSelected ? (
                          <span className="cell-active-tag">Aktif</span>
                        ) : (
                          <span className="fx-apply-hint">Pakai</span>
                        )}
                      </div>
                      <strong className="cell-value">Rp {formatNumber(opt.rate, 2)}</strong>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          )}

          {/* TAB 2: MODAL PRODUK (HPP) */}
          {pricingTab === "hpp" && (
          <div className="calc-sheet-card">
            <div className="calc-sheet-header">
              <div className="calc-sheet-title-group">
                <div className="calc-sheet-titles">
                  <h3>Modal Produk (HPP)</h3>
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <div className="calc-unit-display-toggle">
                  <button
                    type="button"
                    className={`calc-unit-toggle-btn ${displayUnit === "kg" ? "active" : ""}`}
                    onClick={() => setDisplayUnit("kg")}
                  >
                    /kg
                  </button>
                  <button
                    type="button"
                    className={`calc-unit-toggle-btn ${displayUnit === "MT" ? "active" : ""}`}
                    onClick={() => setDisplayUnit("MT")}
                  >
                    /MT
                  </button>
                </div>

                <button
                  type="button"
                  className="section-factor-btn"
                  onClick={handleAddHppItem}
                >
                  <Plus size={13} /> Tambah
                </button>
              </div>
            </div>

            <div className="calc-sheet-table-wrapper">
              <table className="calc-table">
                <thead>
                  <tr>
                    <th style={{ width: 34, textAlign: "center" }}>#</th>
                    <th>Komponen</th>
                    <th style={{ width: 190 }}>Biaya</th>
                    <th style={{ width: 145, textAlign: "right" }}>
                      Modal ({displayUnit === "kg" ? "/kg" : "/MT"})
                    </th>
                    <th style={{ width: 72, textAlign: "right" }}>Porsi</th>
                    <th style={{ width: 42, textAlign: "center" }} />
                  </tr>
                </thead>
                <tbody>
                  {hppItems.map((item, idx) => {
                    const eff = calculateEffectiveCostPerMt(
                      item.amount,
                      item.unit,
                      quantityInMt,
                      item.applyYield,
                      yieldPercent
                    );
                    const formattedUnitVal =
                      displayUnit === "kg"
                        ? formatCurrencyAmount(eff.perKg, shipment.currency)
                        : formatCurrencyAmount(eff.perMt, shipment.currency);

                    const porsiPercent =
                      exportCalcResult.totalHppPerMt > 0
                        ? ((eff.perMt / exportCalcResult.totalHppPerMt) * 100).toFixed(1)
                        : "0.0";

                    return (
                      <tr key={item.id}>
                        <td style={{ textAlign: "center", color: "#94a3b8", fontWeight: 600 }}>
                          {idx + 1}
                        </td>
                        <td>
                          <input
                            type="text"
                            className="calc-input-compact"
                            style={{ fontWeight: 600, border: "none", background: "transparent", padding: 0 }}
                            value={item.name}
                            onChange={(e) => handleUpdateHppItem(item.id, "name", e.target.value)}
                          />

                          {item.applyYield && (
                            <div className="calc-yield-inline-pill">
                              <span>Yield:</span>
                              <input
                                type="number"
                                value={yieldPercent}
                                onChange={(e) => setYieldPercent(parseFloat(e.target.value) || 0)}
                              />
                              <span>% ({(1 / (Math.max(1, yieldPercent) / 100)).toFixed(2)}x)</span>
                            </div>
                          )}
                        </td>
                        <td>
                          <div className="calc-input-group">
                            <input
                              type="number"
                              value={item.amount || ""}
                              placeholder="0"
                              onChange={(e) =>
                                handleUpdateHppItem(item.id, "amount", parseFloat(e.target.value) || 0)
                              }
                            />
                            <select
                              value={item.unit}
                              onChange={(e) =>
                                handleUpdateHppItem(item.id, "unit", e.target.value as CostUnit)
                              }
                              title="Pilih satuan biaya"
                            >
                              <option value="kg">/kg</option>
                              <option value="MT">/MT</option>
                              <option value="dokumen">/dokumen</option>
                              <option value="order">/order</option>
                              <option value="kontainer">/kontainer</option>
                              <option value="pcs">/pcs</option>
                            </select>
                          </div>
                        </td>
                        <td style={{ textAlign: "right", fontWeight: 700 }}>
                          {formattedUnitVal}
                        </td>
                        <td style={{ textAlign: "right", color: "#64748b" }}>
                          {porsiPercent}%
                        </td>
                        <td style={{ textAlign: "center" }}>
                          <button
                            type="button"
                            className="calc-row-del-btn"
                            onClick={() => handleDeleteHppItem(item.id)}
                            title="Hapus baris biaya ini"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}

                  {/* Total Modal HPP */}
                  <tr className="calc-row-total">
                    <td colSpan={3} style={{ textAlign: "right", paddingRight: 16 }}>
                      Total HPP{" "}
                      <span style={{ fontSize: 12, color: "#0f766e", fontWeight: 700, marginLeft: 6 }}>
                        ({formatCurrencyAmount(exportCalcResult.totalHppOrder, shipment.currency)})
                      </span>
                    </td>
                    <td style={{ textAlign: "right", fontSize: 13.5, whiteSpace: "nowrap" }}>
                      {displayUnit === "kg"
                        ? `${formatCurrencyAmount(exportCalcResult.totalHppPerMt / 1000, shipment.currency)} / kg`
                        : `${formatCurrencyAmount(exportCalcResult.totalHppPerMt, shipment.currency)} / MT`}
                    </td>
                    <td style={{ textAlign: "right" }}>100%</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          )}

          {/* TAB 3: BIAYA PENGIRIMAN & DOKUMEN */}
          {pricingTab === "logistics" && (
          <div className="calc-sheet-card">
            <div className="calc-sheet-header">
              <div className="calc-sheet-title-group">
                <div className="calc-sheet-titles">
                  <h3>Biaya Kirim &amp; Dokumen</h3>
                </div>
              </div>

              <button
                type="button"
                className="section-factor-btn"
                onClick={handleAddLogisticItem}
              >
                <Plus size={13} /> Tambah
              </button>
            </div>

            <div className="calc-sheet-table-wrapper">
              <table className="calc-table">
                <thead>
                  <tr>
                    <th style={{ width: 34, textAlign: "center" }}>#</th>
                    <th>Komponen</th>
                    <th style={{ width: 190 }}>Biaya</th>
                    <th style={{ width: 92 }}>Incoterm</th>
                    <th style={{ width: 145, textAlign: "right" }}>
                      Riil ({displayUnit === "kg" ? "/kg" : "/MT"})
                    </th>
                    <th style={{ width: 42, textAlign: "center" }} />
                  </tr>
                </thead>
                <tbody>
                  {logisticItems.map((item, idx) => {
                    const eff = calculateEffectiveCostPerMt(
                      item.amount,
                      item.unit,
                      quantityInMt,
                      false,
                      100
                    );
                    const formattedUnitVal =
                      displayUnit === "kg"
                        ? formatCurrencyAmount(eff.perKg, shipment.currency)
                        : formatCurrencyAmount(eff.perMt, shipment.currency);

                    return (
                      <tr key={item.id}>
                        <td style={{ textAlign: "center", color: "#94a3b8", fontWeight: 600 }}>
                          {idx + 1}
                        </td>
                        <td>
                          <input
                            type="text"
                            className="calc-input-compact"
                            style={{ fontWeight: 600, border: "none", background: "transparent", padding: 0 }}
                            value={item.name}
                            onChange={(e) =>
                              handleUpdateLogisticItem(item.id, "name", e.target.value)
                            }
                          />
                        </td>
                        <td>
                          <div className="calc-input-group">
                            <input
                              type="number"
                              value={item.amount || ""}
                              placeholder="0"
                              onChange={(e) =>
                                handleUpdateLogisticItem(
                                  item.id,
                                  "amount",
                                  parseFloat(e.target.value) || 0
                                )
                              }
                            />
                            <select
                              value={item.unit}
                              onChange={(e) =>
                                handleUpdateLogisticItem(
                                  item.id,
                                  "unit",
                                  e.target.value as CostUnit
                                )
                              }
                            >
                              <option value="MT">/MT</option>
                              <option value="kg">/kg</option>
                              <option value="dokumen">/dokumen</option>
                              <option value="order">/order</option>
                              <option value="kontainer">/kontainer</option>
                            </select>
                          </div>
                        </td>
                        <td>
                          <select
                            className="calc-input-compact"
                            style={{ padding: "4px 6px" }}
                            value={item.stage}
                            onChange={(e) =>
                              handleUpdateLogisticItem(item.id, "stage", e.target.value as any)
                            }
                          >
                            <option value="FCA">FCA</option>
                            <option value="FOB">FOB</option>
                            <option value="CFR">CFR</option>
                            <option value="CIF">CIF</option>
                            <option value="DAP">DAP</option>
                            <option value="DPU">DPU</option>
                            <option value="DDP">DDP</option>
                          </select>
                        </td>
                        <td style={{ textAlign: "right", fontWeight: 700 }}>
                          {formattedUnitVal}
                        </td>
                        <td style={{ textAlign: "center" }}>
                          <button
                            type="button"
                            className="calc-row-del-btn"
                            onClick={() => handleDeleteLogisticItem(item.id)}
                            title="Hapus baris biaya ini"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          )}

          {/* TAB 4: PERBANDINGAN INCOTERMS */}
          {pricingTab === "incoterms" && (
          <div className="calc-sheet-card">
            <div className="calc-sheet-header">
              <div className="calc-sheet-title-group">
                <div className="calc-sheet-titles">
                  <h3>Perbandingan Incoterms</h3>
                </div>
              </div>

              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <StatusPill tone="amber">{shipment.incoterm || "CIF"}</StatusPill>
              </div>
            </div>

            <div className="calc-sheet-table-wrapper">
              <table className="calc-table">
                <thead>
                  <tr>
                    <th style={{ width: 84 }}>Incoterm</th>
                    <th style={{ width: 100 }}>Lokasi</th>
                    <th style={{ textAlign: "right" }}>Kirim</th>
                    <th style={{ textAlign: "right" }}>Impas</th>
                    <th style={{ textAlign: "right" }}>
                      Harga ({displayUnit === "kg" ? "/kg" : "/MT"})
                    </th>
                    <th style={{ textAlign: "right" }}>Total Order</th>
                    <th style={{ textAlign: "right" }}>Margin</th>
                    <th style={{ textAlign: "center", width: 112 }}>Status</th>
                    <th style={{ textAlign: "center", width: 68 }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {exportCalcResult.chain.map((row: IncotermChainRow) => {
                    const isActive = row.term === shipment.incoterm;

                    const cumCost =
                      displayUnit === "kg"
                        ? row.cumulativeCostPerMt / 1000
                        : row.cumulativeCostPerMt;

                    const breakEvenVal =
                      displayUnit === "kg"
                        ? row.breakEvenPricePerMt / 1000
                        : row.breakEvenPricePerMt;

                    const targetPriceVal =
                      displayUnit === "kg"
                        ? row.targetPricePerMt / 1000
                        : row.targetPricePerMt;

                    const profitVal =
                      displayUnit === "kg"
                        ? row.targetProfitPerMt / 1000
                        : row.targetProfitPerMt;

                    return (
                      <tr key={row.term} className={isActive ? "active-term-row" : ""}>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                            <strong style={{ fontSize: 13, color: isActive ? "#0f766e" : "var(--ink)" }}>
                              {row.term}
                            </strong>
                            {isActive && <span className="cell-active-tag">Aktif</span>}
                          </div>
                        </td>
                        <td style={{ fontSize: 11.5, color: "#64748b" }}>{row.group}</td>
                        <td style={{ textAlign: "right" }}>
                          {formatCurrencyAmount(cumCost, shipment.currency)}
                        </td>
                        <td style={{ textAlign: "right", fontWeight: 600 }}>
                          {formatCurrencyAmount(breakEvenVal, shipment.currency)}
                        </td>
                        <td style={{ textAlign: "right", fontWeight: 700, color: "#0f172a" }}>
                          {formatCurrencyAmount(targetPriceVal, shipment.currency)}
                        </td>
                        <td style={{ textAlign: "right", fontWeight: 700 }}>
                          {formatCurrencyAmount(row.totalTargetOrder, shipment.currency)}
                        </td>
                        <td style={{ textAlign: "right", color: "#059669", fontWeight: 600 }}>
                          +{formatCurrencyAmount(profitVal, shipment.currency)}
                        </td>
                        <td style={{ textAlign: "center" }}>
                          {row.targetStatus === "TARGET TERCAPAI" ? (
                            <span className="badge-profit target-ok">Target Tercapai</span>
                          ) : row.targetStatus === "DI BAWAH TARGET" ? (
                            <span className="badge-profit impas">Di Bawah Target</span>
                          ) : (
                            <span className="badge-profit rugi">Rugi</span>
                          )}
                        </td>
                        <td style={{ textAlign: "center" }}>
                          {isActive ? (
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 3,
                                color: "#0f766e",
                                fontSize: 11.5,
                                fontWeight: 600,
                                cursor: "default",
                              }}
                            >
                              <Check size={13} /> Aktif
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="ladder-select-btn"
                              style={{ padding: "3px 9px", fontSize: 11 }}
                              onClick={() => {
                                update("incoterm", row.term as Incoterm);
                                toast.success(`Incoterm diubah ke ${row.term}`);
                              }}
                            >
                              Pilih
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          )}
        </section>

        {/* ASIDE OFFER PREVIEW */}
        <aside className="pricing-aside">
          <div className="quote-card">
            <div className="quote-top">
              <span className="eyebrow light">RINGKASAN PENAWARAN</span>
              <StatusPill tone="amber">{shipment.incoterm || "CIF"}</StatusPill>
            </div>

            <span className="quote-label">TOTAL HARGA PENAWARAN ({shipment.incoterm})</span>
            <strong>{formatCurrencyAmount(activeChainRow.totalTargetOrder, shipment.currency)}</strong>

            {/* DUAL CURRENCY CONVERSION */}
            <div className="quote-dual-box">
              <div className="quote-dual-header">
                <span className="quote-dual-title">Konversi Mata Uang:</span>
                <select
                  className="quote-dual-select"
                  value={activeDualCurrency}
                  onChange={(e) => setBuyerDualCurrency(e.target.value)}
                  title="Pilih mata uang untuk melihat konversi"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol})
                    </option>
                  ))}
                </select>
              </div>
              <div className="quote-dual-amount">
                ≈ {formatCurrencyAmount(convertedTotalOffer, activeDualCurrency)}
              </div>
              <div className="quote-dual-rate-info">
                <span>
                  Kurs BI: 1 {activeBiRate.currency} = Rp {formatNumber(currentFxRate, 2)}
                </span>
              </div>
            </div>

            {/* RINCIAN KOMPONEN NILAI */}
            <div className="quote-factor-summary-box">
              <div className="quote-factor-header">
                <span className="quote-factor-title">
                  <Layers size={13} /> Rincian Biaya Penawaran ({shipment.incoterm})
                </span>
              </div>

              <div className="quote-factor-breakdown">
                <div className="factor-row">
                  <span>HPP Produk</span>
                  <b>{formatCurrencyAmount(exportCalcResult.totalHppOrder, shipment.currency)}</b>
                </div>

                <div className="factor-row">
                  <span>Target Margin</span>
                  <b className="mint-text">
                    +{formatCurrencyAmount(activeChainRow.totalTargetProfitOrder, shipment.currency)}
                  </b>
                </div>

                {activeChainRow.cumulativeCostPerMt > 0 && (
                  <div className="factor-row">
                    <span>Logistik &amp; Dok.</span>
                    <b>
                      +{formatCurrencyAmount(
                        activeChainRow.cumulativeCostPerMt * quantityInMt,
                        shipment.currency
                      )}
                    </b>
                  </div>
                )}

                <div className="factor-row status-row">
                  <span>Persetujuan</span>
                  <b>{effectiveApprovalStatus}</b>
                </div>
              </div>

              <div className="quote-unit-footer">
                <span>Harga per {shipment.unit || "ton"}:</span>
                <b>
                  {formatCurrencyAmount(
                    isKg ? activeChainRow.targetPricePerMt / 1000 : activeChainRow.targetPricePerMt,
                    shipment.currency
                  )}
                </b>
              </div>
            </div>

            <div className="module-stack" style={{ gap: 8 }}>
              <button
                type="button"
                className="full-button"
                onClick={() => {
                  toast.success("Harga siap dipakai di dokumen", {
                    description: `Nilai penawaran ${shipment.incoterm} disinkronkan ke dokumen ekspor.`,
                  });
                  navigate("documents");
                }}
              >
                Lanjut ke Dokumen Ekspor <ArrowUpRight size={15} />
              </button>
              <button
                type="button"
                className="quote-secondary-btn"
                onClick={() => navigate("approvals")}
              >
                <ClipboardCheck size={14} /> Review Persetujuan ({effectiveApprovalStatus})
              </button>
            </div>
          </div>

          <div className="quote-metadata">
            <span>Standar: Incoterms® 2020</span>
            <span>
              Kurs: {shipment.exchangeRateSource || "Bank Indonesia"} · {shipment.exchangeRateDate || "Realtime"}
            </span>
          </div>
        </aside>
      </div>

      {/* MODAL KONFIRMASI KONVERSI MATA UANG */}
      {showConvertModal && (
        <div className="fx-modal-backdrop" onClick={() => setShowConvertModal(false)}>
          <div className="fx-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="fx-modal-header">
              <div className="fx-modal-icon">
                <ArrowRightLeft size={20} />
              </div>
              <div>
                <h4>Konfirmasi Konversi Mata Uang</h4>
                <p>
                  Ubah mata uang transaksi dari <b>{shipment.currency}</b> ke <b>{targetConvertCurrency}</b>
                </p>
              </div>
            </div>

            <div className="fx-modal-body">
              <div className="fx-modal-target-picker">
                <label className="fx-picker-label">Pilih Mata Uang Tujuan:</label>
                <div className="input-shell select-shell">
                  <select
                    value={targetConvertCurrency}
                    onChange={(e) => setTargetConvertCurrency(e.target.value)}
                  >
                    {SUPPORTED_CURRENCIES.filter((c) => c.code !== shipment.currency).map((cur) => (
                      <option key={cur.code} value={cur.code}>
                        {cur.code} · {cur.name} ({cur.country})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="fx-modal-summary">
                <div className="fx-modal-row">
                  <span>Kurs Acuan Bank Indonesia:</span>
                  <b>
                    {targetConvertCurrency === "IDR"
                      ? `1 USD = Rp ${formatNumber(currentFxRate, 2)}`
                      : `1 ${targetConvertCurrency} = Rp ${formatNumber(
                          getBiRateForCurrency(targetConvertCurrency, activeRatesList).sellRate,
                          2
                        )}`}
                  </b>
                </div>
                <div className="fx-modal-row">
                  <span>Total Penawaran Saat Ini ({shipment.currency}):</span>
                  <b>{formatCurrencyAmount(activeChainRow.totalTargetOrder, shipment.currency)}</b>
                </div>
              </div>
            </div>

            <div className="fx-modal-footer">
              <button
                type="button"
                className="ghost-button"
                onClick={() => setShowConvertModal(false)}
              >
                Batal
              </button>
              <button
                type="button"
                className="save-button"
                onClick={() => {
                  update("currency", targetConvertCurrency);
                  setShowConvertModal(false);
                  toast.success(`Mata uang transaksi diubah ke ${targetConvertCurrency}`);
                }}
              >
                Terapkan {targetConvertCurrency}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
