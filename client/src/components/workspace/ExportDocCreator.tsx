import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ClipboardList,
  FileCheck2,
  FileSignature,
  FileText,
  Globe,
  Landmark,
  Package,
  Plus,
  Ship,
  UserRound,
  X,
} from "lucide-react";
import type { DocumentType, Incoterm, LineItem, PreviewLanguage, Shipment } from "@shared/shipment";
import { toast } from "sonner";

export interface ExportDocCreatorProps {
  shipment: Shipment;
  selectedDocument: DocumentType;
  initialMode?: "landing" | "wizard";
  isModal?: boolean;
  selectedDocsCount?: number;
  canCancel?: boolean;
  onCancel?: () => void;
  onComplete: (payload: {
    docType: DocumentType;
    previewLanguage: PreviewLanguage;
    fields: Partial<Shipment>;
    lineItem: LineItem;
  }) => void;
}

const DOC_TEMPLATES: {
  type: DocumentType;
  code: string;
  label: string;
  desc: string;
  icon: React.ReactNode;
}[] = [
  {
    type: "Proforma Invoice",
    code: "PI",
    label: "Proforma Invoice",
    desc: "Tagihan penawaran awal & rincian rekening sebelum produksi/DP.",
    icon: <FileText size={18} />,
  },
  {
    type: "Sales Contract",
    code: "SC",
    label: "Sales Contract",
    desc: "Kontrak jual-beli ekspor resmi dengan syarat penyerahan & pembayaran.",
    icon: <FileSignature size={18} />,
  },
  {
    type: "Commercial Invoice",
    code: "CI",
    label: "Commercial Invoice",
    desc: "Faktur komersial resmi untuk kepabeanan, PEB, dan penagihan buyer.",
    icon: <FileCheck2 size={18} />,
  },
  {
    type: "Packing List",
    code: "PL",
    label: "Packing List",
    desc: "Rincian koli, kemasan, berat bersih/kotor, dan volume muatan.",
    icon: <ClipboardList size={18} />,
  },
  {
    type: "Certificate of Origin",
    code: "COO",
    label: "Certificate of Origin",
    desc: "Surat Keterangan Asal barang (Format UN/CEFACT / e-SKA).",
    icon: <Globe size={18} />,
  },
  {
    type: "Shipping Instruction",
    code: "SI",
    label: "Shipping Instruction",
    desc: "Instruksi pengapalan resmi ke forwarder / pelayaran untuk B/L.",
    icon: <Ship size={18} />,
  },
];

const INCOTERM_OPTIONS: Incoterm[] = ["EXW", "FCA", "FOB", "CFR", "CIF", "DAP", "DDP"];
const CURRENCY_OPTIONS = ["USD", "EUR", "SGD", "JPY", "AUD", "GBP", "IDR"];
const UNIT_OPTIONS = [
  { value: "carton", label: "Carton / Box" },
  { value: "MT", label: "Metric Ton (MT)" },
  { value: "kg", label: "Kilogram (KG)" },
  { value: "karung", label: "Bag / Karung" },
  { value: "pallet", label: "Pallet (PLT)" },
  { value: "pcs", label: "Pieces (Pcs)" },
  { value: "drum", label: "Drum / Barrel" },
];

export function ExportDocCreator({
  shipment,
  selectedDocument,
  initialMode = "landing",
  isModal = false,
  selectedDocsCount,
  canCancel = false,
  onCancel,
  onComplete,
}: ExportDocCreatorProps) {
  const [mode, setMode] = useState<"landing" | "wizard">(initialMode);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Selected target document & language
  const [docType, setDocType] = useState<DocumentType>(selectedDocument || "Commercial Invoice");
  const [previewLanguage, setPreviewLanguage] = useState<PreviewLanguage>(
    shipment.previewLanguage || "English"
  );

  // Step 1: Data Perusahaan (Eksportir / Seller)
  const [exporter, setExporter] = useState(shipment.exporter || "");
  const [letterheadText, setLetterheadText] = useState(
    shipment.letterheadText && shipment.letterheadText !== shipment.exporter
      ? shipment.letterheadText
      : ""
  );
  const [exporterContact, setExporterContact] = useState(shipment.exporterContact || "");
  const [signatoryName, setSignatoryName] = useState(shipment.signatoryName || "");
  const [signatoryRole, setSignatoryRole] = useState(shipment.signatoryRole || "Export Director");
  const [bankName, setBankName] = useState(shipment.bankName || "");
  const [bankAccountNo, setBankAccountNo] = useState(shipment.bankAccountNo || "");
  const [bankSwift, setBankSwift] = useState(shipment.bankSwift || "");
  const [bankAddress, setBankAddress] = useState(shipment.bankAddress || "");

  // Step 2: Data Buyer (Pembeli / Consignee)
  const [buyer, setBuyer] = useState(shipment.buyer || "");
  const [buyerCountry, setBuyerCountry] = useState(shipment.buyerCountry || "");
  const [buyerAddress, setBuyerAddress] = useState(shipment.buyerAddress || "");
  const [buyerPicName, setBuyerPicName] = useState(shipment.buyerPicName || "");
  const [buyerPicRole, setBuyerPicRole] = useState(shipment.buyerPicRole || "");
  const [buyerEmail, setBuyerEmail] = useState(shipment.buyerEmail || "");
  const [buyerPhone, setBuyerPhone] = useState(shipment.buyerPhone || "");

  // Step 3: Detail Barang & Pengiriman
  const existingItem = shipment.lineItems?.[0];
  const [reference, setReference] = useState(
    shipment.reference || `EXP-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 900))}`
  );
  const [poNumber, setPoNumber] = useState(shipment.poNumber || "");
  const [product, setProduct] = useState(shipment.product || existingItem?.description || "");
  const [hsCode, setHsCode] = useState(shipment.hsCode || existingItem?.hsCode || "");
  const [quantity, setQuantity] = useState(
    String(shipment.quantity > 0 ? shipment.quantity : existingItem?.quantity || "")
  );
  const [unit, setUnit] = useState(shipment.unit || existingItem?.unit || "carton");
  const [unitPrice, setUnitPrice] = useState(
    String(shipment.unitPrice > 0 ? shipment.unitPrice : existingItem?.unitPrice || "")
  );
  const [currency, setCurrency] = useState(shipment.currency || "USD");
  const [incoterm, setIncoterm] = useState<Incoterm>(shipment.incoterm || "FOB");
  const [namedPlace, setNamedPlace] = useState(shipment.namedPlace || "");
  const [destination, setDestination] = useState(shipment.destination || "");
  const [paymentTerms, setPaymentTerms] = useState(
    shipment.paymentTerms || "T/T 30% Advance Payment, 70% against Copy of B/L"
  );

  const openWizardForDoc = (chosenType?: DocumentType) => {
    if (chosenType) setDocType(chosenType);
    setStep(1);
    setMode("wizard");
  };

  const handleNextStep = () => {
    if (step === 1) {
      if (!exporter.trim()) {
        toast.error("Nama perusahaan eksportir wajib diisi.");
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!buyer.trim()) {
        toast.error("Nama perusahaan buyer wajib diisi.");
        return;
      }
      setStep(3);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!exporter.trim()) {
      toast.error("Nama perusahaan eksportir wajib diisi.");
      setStep(1);
      return;
    }
    if (!buyer.trim()) {
      toast.error("Nama perusahaan buyer wajib diisi.");
      setStep(2);
      return;
    }
    if (!product.trim()) {
      toast.error("Nama produk / komoditas wajib diisi.");
      setStep(3);
      return;
    }

    const parsedQty = Math.max(0, Number(quantity) || 0);
    const parsedPrice = Math.max(0, Number(unitPrice) || 0);

    const lineItem: LineItem = {
      id: existingItem?.id || `item-${Date.now()}`,
      description: product.trim(),
      hsCode: hsCode.trim(),
      quantity: parsedQty > 0 ? parsedQty : 1,
      unit: unit || "carton",
      unitPrice: parsedPrice,
      weight: existingItem?.weight && existingItem.weight > 0 ? existingItem.weight : 20,
      length: existingItem?.length && existingItem.length > 0 ? existingItem.length : 40,
      width: existingItem?.width && existingItem.width > 0 ? existingItem.width : 30,
      height: existingItem?.height && existingItem.height > 0 ? existingItem.height : 25,
      packagingType: shipment.packageType || "Karton box",
      shrinkageRate: existingItem?.shrinkageRate || 0,
      palletEnabled: existingItem?.palletEnabled || false,
      palletCount: existingItem?.palletCount || 0,
      palletLength: existingItem?.palletLength || 120,
      palletWidth: existingItem?.palletWidth || 100,
      palletHeight: existingItem?.palletHeight || 15,
      palletWeight: existingItem?.palletWeight || 20,
    };

    onComplete({
      docType,
      previewLanguage,
      lineItem,
      fields: {
        reference: reference.trim() || `EXP-${new Date().getFullYear()}-001`,
        poNumber: poNumber.trim(),
        exporter: exporter.trim(),
        letterheadText: letterheadText.trim() || exporter.trim(),
        exporterContact: exporterContact.trim(),
        signatoryName: signatoryName.trim(),
        signatoryRole: signatoryRole.trim() || "Export Director",
        bankName: bankName.trim(),
        bankAccountNo: bankAccountNo.trim(),
        bankSwift: bankSwift.trim(),
        bankAddress: bankAddress.trim(),
        buyer: buyer.trim(),
        buyerCountry: buyerCountry.trim(),
        buyerAddress: buyerAddress.trim(),
        buyerPicName: buyerPicName.trim(),
        buyerPicRole: buyerPicRole.trim(),
        buyerEmail: buyerEmail.trim(),
        buyerPhone: buyerPhone.trim(),
        product: product.trim(),
        hsCode: hsCode.trim(),
        quantity: parsedQty > 0 ? parsedQty : 1,
        cartonQty: parsedQty > 0 ? parsedQty : 1,
        unit: unit || "carton",
        unitPrice: parsedPrice,
        currency,
        incoterm,
        namedPlace: namedPlace.trim(),
        destination: destination.trim() || buyerCountry.trim(),
        paymentTerms: paymentTerms.trim(),
        previewLanguage,
      },
    });
  };

  // =========================================================================
  // VIEW 1: INCO-DOCS STYLE LANDING / EMPTY STATE ("Buat Dokumen Ekspor")
  // =========================================================================
  if (mode === "landing") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {/* Hero Card: Langsung Buat Dokumen Ekspor */}
        <section
          className="panel"
          style={{
            padding: "28px 30px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 20,
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 12,
          }}
        >
          <div style={{ maxWidth: 620 }}>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "3px 10px",
                borderRadius: 99,
                background: "#EFF6FF",
                color: "#1D4ED8",
                fontSize: 11.5,
                fontWeight: 600,
                marginBottom: 10,
              }}
            >
              <FileCheck2 size={13} />
              Standar UN/CEFACT · Input Sekali untuk 6 Dokumen
            </div>
            <h2
              style={{
                margin: "0 0 8px",
                fontSize: 22,
                fontWeight: 700,
                color: "#0F172A",
                letterSpacing: "-0.02em",
              }}
            >
              Belum Ada Dokumen Ekspor Aktif
            </h2>
            <p
              style={{
                margin: 0,
                fontSize: 13.5,
                color: "#475569",
                lineHeight: 1.55,
              }}
            >
              Buat dokumen ekspor resmi secara langsung tanpa harus memulai dari PO atau penawaran.
              Masukkan data perusahaan, buyer, dan komoditas sekali — otomatis terisi ke seluruh 6
              dokumen ekspor dan siap ekspor PDF/Word/Excel.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              className="space-btn-primary"
              onClick={() => openWizardForDoc("Commercial Invoice")}
              style={{
                padding: "11px 20px",
                fontSize: 13.5,
                fontWeight: 600,
                borderRadius: 8,
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <Plus size={16} />
              <span>Buat Dokumen Ekspor</span>
            </button>
            {canCancel && onCancel && (
              <button
                type="button"
                className="space-btn-secondary"
                onClick={onCancel}
                style={{ padding: "10px 14px", fontSize: 13 }}
              >
                Kembali ke Editor
              </button>
            )}
          </div>
        </section>

        {/* Grid 6 Template Dokumen Ekspor (Klik Langsung untuk Mulai) */}
        <section
          className="panel"
          style={{
            padding: "20px 22px",
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 14,
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#0F172A" }}>
                Pilih Jenis Dokumen untuk Memulai
              </h3>
              <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "#64748B" }}>
                Data yang Anda masukkan otomatis tersinkronisasi ke kelima dokumen lainnya.
              </p>
            </div>
            <span style={{ fontSize: 12, color: "#64748B", fontWeight: 500 }}>
              6 Format Resmi Tersedia
            </span>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(270px, 1fr))",
              gap: 12,
            }}
          >
            {DOC_TEMPLATES.map((tpl) => (
              <button
                key={tpl.type}
                type="button"
                onClick={() => openWizardForDoc(tpl.type)}
                style={{
                  textAlign: "left",
                  background: "#F8FAFC",
                  border: "1px solid #E2E8F0",
                  borderRadius: 10,
                  padding: "16px",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  transition: "all 0.15s ease",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = "#2563EB";
                  e.currentTarget.style.background = "#FFFFFF";
                  e.currentTarget.style.boxShadow = "0 4px 12px rgba(37, 99, 235, 0.08)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = "#E2E8F0";
                  e.currentTarget.style.background = "#F8FAFC";
                  e.currentTarget.style.boxShadow = "none";
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    width: "100%",
                  }}
                >
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 8,
                      background: "#EFF6FF",
                      color: "#1D4ED8",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {tpl.icon}
                  </div>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: "#475569",
                      background: "#FFFFFF",
                      border: "1px solid #E2E8F0",
                      padding: "2px 8px",
                      borderRadius: 5,
                    }}
                  >
                    {tpl.code}
                  </span>
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#0F172A", marginBottom: 4 }}>
                    {tpl.label}
                  </div>
                  <div style={{ fontSize: 12, color: "#64748B", lineHeight: 1.45 }}>
                    {tpl.desc}
                  </div>
                </div>
                <div
                  style={{
                    marginTop: "auto",
                    fontSize: 12,
                    fontWeight: 600,
                    color: "#2563EB",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  Buat {tpl.code} <ArrowRight size={13} />
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: INCO-DOCS STYLE 3-STEP GUIDED CREATION WIZARD
  // =========================================================================
  const stepsMeta = [
    { num: 1 as const, label: "Data Perusahaan", icon: <Building2 size={14} /> },
    { num: 2 as const, label: "Data Buyer", icon: <UserRound size={14} /> },
    { num: 3 as const, label: "Komoditas & Pengiriman", icon: <Package size={14} /> },
  ];

  const inputStyle: React.CSSProperties = {
    width: "100%",
    minHeight: 38,
    padding: "8px 11px",
    border: "1px solid #CBD5E1",
    borderRadius: 8,
    background: "#FFFFFF",
    color: "#0F172A",
    fontSize: 13,
    boxSizing: "border-box",
  };

  const labelStyle: React.CSSProperties = {
    display: "flex",
    flexDirection: "column",
    gap: 5,
    fontSize: 12,
    fontWeight: 600,
    color: "#334155",
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="panel"
      style={{
        padding: "22px 24px",
        background: "#FFFFFF",
        border: "1px solid #E2E8F0",
        borderRadius: 12,
        display: "flex",
        flexDirection: "column",
        gap: 18,
      }}
    >
      {/* Top Bar: Back + Title + Stepper */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          paddingBottom: 14,
          borderBottom: "1px solid #E2E8F0",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {!isModal && (
            <button
              type="button"
              className="ghost-button"
              onClick={() => {
                if (canCancel && onCancel) onCancel();
                else setMode("landing");
              }}
              style={{
                padding: "6px 10px",
                fontSize: 12,
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              <ArrowLeft size={13} /> Kembali
            </button>
          )}
          <div>
            <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 700, color: "#0F172A" }}>
              {isModal ? "Isi Data Master Dokumen Ekspor" : `Buat Dokumen Ekspor — ${docType}`}
            </h2>
            <p style={{ margin: "2px 0 0", fontSize: 12, color: "#64748B" }}>
              {isModal
                ? "Isi data perusahaan eksportir, buyer, dan komoditas sekali — otomatis tersinkron ke seluruh dokumen terpilih."
                : "Isi informasi utama sesuai kebutuhan dokumen; semua field otomatis masuk ke template resmi."}
            </p>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {/* Stepper Pills */}
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          {stepsMeta.map((s) => {
            const isActive = step === s.num;
            const isDone = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "6px 12px",
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                  border: isActive
                    ? "1px solid #1D4ED8"
                    : isDone
                    ? "1px solid #BBF7D0"
                    : "1px solid #DCE6F2",
                  background: isActive ? "#1D4ED8" : isDone ? "#F0FDF4" : "#F5F8FD",
                  color: isActive ? "#FFFFFF" : isDone ? "#15803D" : "#475569",
                }}
              >
                {isDone ? <Check size={13} /> : s.icon}
                <span>
                  {s.num}. {s.label}
                </span>
              </button>
            );
          })}
          </div>
          {isModal && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Tutup"
              style={{
                width: 30,
                height: 30,
                borderRadius: 7,
                border: "1px solid #e2e8f0",
                background: "#ffffff",
                color: "#64748b",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* STEP 1: DATA PERUSAHAAN (EKSPORTIR / SELLER) */}
      {step === 1 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14 }}>
            <label style={labelStyle}>
              <span>Nama Perusahaan Eksportir *</span>
              <input
                type="text"
                required
                placeholder="Contoh: PT. Nusantara Agro Ekspor"
                value={exporter}
                onChange={(e) => setExporter(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              <span>Kontak Perusahaan (Telp & Email)</span>
              <input
                type="text"
                placeholder="Contoh: +62 812-3456-7890 · export@perusahaan.co.id"
                value={exporterContact}
                onChange={(e) => setExporterContact(e.target.value)}
                style={inputStyle}
              />
            </label>
          </div>

          <label style={labelStyle}>
            <span>Alamat Perusahaan / Kop Surat</span>
            <textarea
              rows={2}
              placeholder="Contoh: Jl. Industri Raya No. 12, Jakarta Utara 14350, Indonesia"
              value={letterheadText}
              onChange={(e) => setLetterheadText(e.target.value)}
              style={{ ...inputStyle, minHeight: 62, resize: "vertical", fontFamily: "inherit" }}
            />
          </label>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14 }}>
            <label style={labelStyle}>
              <span>Nama Penandatangan (Signatory)</span>
              <input
                type="text"
                placeholder="Contoh: Budi Santoso"
                value={signatoryName}
                onChange={(e) => setSignatoryName(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              <span>Jabatan Penandatangan</span>
              <input
                type="text"
                placeholder="Contoh: Export Director / Direktur"
                value={signatoryRole}
                onChange={(e) => setSignatoryRole(e.target.value)}
                style={inputStyle}
              />
            </label>
          </div>

          {/* Informasi Bank untuk Invoice & Kontrak */}
          <div
            style={{
              background: "#F8FAFC",
              border: "1px solid #E2E8F0",
              borderRadius: 10,
              padding: "14px 16px",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700, color: "#0F172A" }}>
              <Landmark size={14} style={{ color: "#2563EB" }} />
              <span>Rekening Bank Penerima (Opsional — muncul di Proforma / Commercial Invoice)</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
              <label style={labelStyle}>
                <span>Nama Bank</span>
                <input
                  type="text"
                  placeholder="Contoh: Bank Mandiri / BCA / BNI"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  style={inputStyle}
                />
              </label>
              <label style={labelStyle}>
                <span>Nomor Rekening</span>
                <input
                  type="text"
                  placeholder="Contoh: 123-00-4567890-1"
                  value={bankAccountNo}
                  onChange={(e) => setBankAccountNo(e.target.value)}
                  style={inputStyle}
                />
              </label>
              <label style={labelStyle}>
                <span>Kode SWIFT / BIC</span>
                <input
                  type="text"
                  placeholder="Contoh: BMRIIDJA"
                  value={bankSwift}
                  onChange={(e) => setBankSwift(e.target.value)}
                  style={inputStyle}
                />
              </label>
              <label style={labelStyle}>
                <span>Cabang / Alamat Bank</span>
                <input
                  type="text"
                  placeholder="Contoh: KC Tanjung Priok, Jakarta"
                  value={bankAddress}
                  onChange={(e) => setBankAddress(e.target.value)}
                  style={inputStyle}
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: DATA BUYER (PEMBELI / CONSIGNEE) */}
      {step === 2 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14 }}>
            <label style={labelStyle}>
              <span>Nama Perusahaan Buyer / Consignee *</span>
              <input
                type="text"
                required
                placeholder="Contoh: Nordic Foods Trading AB"
                value={buyer}
                onChange={(e) => setBuyer(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              <span>Negara Tujuan *</span>
              <input
                type="text"
                placeholder="Contoh: Germany / Japan / UAE / USA"
                value={buyerCountry}
                onChange={(e) => setBuyerCountry(e.target.value)}
                style={inputStyle}
              />
            </label>
          </div>

          <label style={labelStyle}>
            <span>Alamat Lengkap Buyer</span>
            <textarea
              rows={2}
              placeholder="Contoh: Hafenstrasse 42, 20457 Hamburg, Germany"
              value={buyerAddress}
              onChange={(e) => setBuyerAddress(e.target.value)}
              style={{ ...inputStyle, minHeight: 62, resize: "vertical", fontFamily: "inherit" }}
            />
          </label>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14 }}>
            <label style={labelStyle}>
              <span>Nama PIC Buyer</span>
              <input
                type="text"
                placeholder="Contoh: Mr. Lukas Weber"
                value={buyerPicName}
                onChange={(e) => setBuyerPicName(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              <span>Jabatan PIC</span>
              <input
                type="text"
                placeholder="Contoh: Procurement Manager"
                value={buyerPicRole}
                onChange={(e) => setBuyerPicRole(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              <span>Email Buyer</span>
              <input
                type="email"
                placeholder="procurement@buyer.com"
                value={buyerEmail}
                onChange={(e) => setBuyerEmail(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              <span>Telepon Buyer</span>
              <input
                type="text"
                placeholder="Contoh: +49 40 1234 5678"
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
                style={inputStyle}
              />
            </label>
          </div>
        </div>
      )}

      {/* STEP 3: DETAIL DOKUMEN, KOMODITAS & PENGIRIMAN */}
      {step === 3 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
            <label style={labelStyle}>
              <span>Jenis Dokumen Pertama</span>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as DocumentType)}
                style={inputStyle}
              >
                {DOC_TEMPLATES.map((t) => (
                  <option key={t.type} value={t.type}>
                    {t.label} ({t.code})
                  </option>
                ))}
              </select>
            </label>
            <label style={labelStyle}>
              <span>Bahasa Dokumen</span>
              <select
                value={previewLanguage}
                onChange={(e) => setPreviewLanguage(e.target.value as PreviewLanguage)}
                style={inputStyle}
              >
                <option value="English">English (Standar Ekspor)</option>
                <option value="Bahasa Indonesia">Bahasa Indonesia</option>
              </select>
            </label>
            <label style={labelStyle}>
              <span>No. Referensi Dokumen</span>
              <input
                type="text"
                placeholder="EXP-2026-001"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              <span>No. PO Buyer (Opsional)</span>
              <input
                type="text"
                placeholder="Contoh: PO-2026-884"
                value={poNumber}
                onChange={(e) => setPoNumber(e.target.value)}
                style={inputStyle}
              />
            </label>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 14 }}>
            <label style={labelStyle}>
              <span>Nama Komoditas / Uraian Barang *</span>
              <input
                type="text"
                required
                placeholder="Contoh: Indonesian Arabica Coffee Green Beans Grade 1"
                value={product}
                onChange={(e) => setProduct(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              <span>HS Code</span>
              <input
                type="text"
                placeholder="Contoh: 0901.11.10"
                value={hsCode}
                onChange={(e) => setHsCode(e.target.value)}
                style={inputStyle}
              />
            </label>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 14 }}>
            <label style={labelStyle}>
              <span>Kuantitas</span>
              <input
                type="number"
                min="0"
                step="any"
                placeholder="Contoh: 500"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              <span>Satuan</span>
              <select value={unit} onChange={(e) => setUnit(e.target.value)} style={inputStyle}>
                {UNIT_OPTIONS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </label>
            <label style={labelStyle}>
              <span>Harga Satuan</span>
              <input
                type="number"
                min="0"
                step="any"
                placeholder="Contoh: 45"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              <span>Mata Uang</span>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                style={inputStyle}
              >
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label style={labelStyle}>
              <span>Incoterm</span>
              <select
                value={incoterm}
                onChange={(e) => setIncoterm(e.target.value as Incoterm)}
                style={inputStyle}
              >
                {INCOTERM_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
            <label style={labelStyle}>
              <span>Pelabuhan Muat (POL)</span>
              <input
                type="text"
                placeholder="Contoh: Tanjung Priok, Jakarta, Indonesia"
                value={namedPlace}
                onChange={(e) => setNamedPlace(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              <span>Pelabuhan Tujuan (POD)</span>
              <input
                type="text"
                placeholder="Contoh: Port of Hamburg, Germany"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              <span>Syarat Pembayaran (Payment Terms)</span>
              <input
                type="text"
                placeholder="Contoh: T/T 30% DP, 70% against B/L"
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                style={inputStyle}
              />
            </label>
          </div>
        </div>
      )}

      {/* Footer Navigation */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingTop: 14,
          borderTop: "1px solid #E2E8F0",
          gap: 10,
        }}
      >
        <button
          type="button"
          className="space-btn-secondary"
          onClick={() => {
            if (step > 1) setStep((step - 1) as 1 | 2 | 3);
            else if (canCancel && onCancel) onCancel();
            else setMode("landing");
          }}
          style={{ padding: "8px 14px", fontSize: 13 }}
        >
          <ArrowLeft size={14} /> {step > 1 ? "Sebelumnya" : "Batal"}
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {step < 3 ? (
            <button
              type="button"
              className="space-btn-primary"
              onClick={handleNextStep}
              style={{ padding: "9px 18px", fontSize: 13 }}
            >
              <span>Lanjut ke Langkah {step + 1}</span>
              <ArrowRight size={14} />
            </button>
          ) : (
            <button
              type="submit"
              className="space-btn-primary"
              style={{ padding: "9px 20px", fontSize: 13 }}
            >
              <FileCheck2 size={15} />
              <span>
                {isModal
                  ? selectedDocsCount && selectedDocsCount > 0
                    ? `Simpan & Terbitkan ${selectedDocsCount} Dokumen`
                    : "Simpan Data Master"
                  : "Buat & Buka Dokumen Ekspor"}
              </span>
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
