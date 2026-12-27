import { AIChatBox, type Message } from "@/components/AIChatBox";
import type { KnowledgeSource } from "@/hooks/useWorkspaceFlow";
import {
  loadCustomAiRules,
  matchRelevantCustomRules,
  RULE_CATEGORIES,
  RULE_TEMPLATES,
  saveCustomAiRules,
  type CustomAiRule,
  type CustomRuleCategory,
} from "@/lib/customAiRules";
import { trpc } from "@/lib/trpc";
import { formatMoney } from "@shared/format";
import type { Pricing } from "@shared/pricing";
import { computeRecommendations, type ScreenId } from "@shared/risk";
import type { ContainerCalc, Shipment } from "@shared/shipment";
import {
  BookOpen,
  Bot,
  ChevronRight,
  Compass,
  GraduationCap,
  Lock,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { recommendationIcon } from "./Primitives";
import { getCustomerSupportAnswer } from "./ScreenAIAdvisor";

export function AssistantModule({
  shipment,
  pricing,
  container,
  navigate,
  isAuthenticated,
  onLogin,
  publishedKnowledge,
}: {
  shipment: Shipment;
  pricing: Pricing;
  container: ContainerCalc;
  navigate: (screen: ScreenId) => void;
  isAuthenticated: boolean;
  onLogin: () => void;
  publishedKnowledge: KnowledgeSource[];
}) {
  const [mode, setMode] = useState<"transaction" | "learn" | "train">("transaction");
  const [customRules, setCustomRules] = useState<CustomAiRule[]>(() => loadCustomAiRules());
  const [ruleTitle, setRuleTitle] = useState("");
  const [ruleCategory, setRuleCategory] = useState<CustomRuleCategory>("Standar Perusahaan");
  const [ruleKeywords, setRuleKeywords] = useState("");
  const [ruleInstruction, setRuleInstruction] = useState("");

  const activeRules = customRules.filter((r) => r.active);
  const refLabel = shipment.reference?.trim() || "Transaksi Aktif";

  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: `Halo! Saya **AI Advisor EksporFlow** untuk **${refLabel}**${shipment.buyer ? ` (${shipment.buyer})` : ""}. Silakan pilih topik analisis atau ketik pertanyaan Anda.`,
    },
  ]);

  useEffect(() => {
    setMessages([
      {
        role: "assistant",
        content: `Konteks aktif: **${refLabel}** (${shipment.buyer || "Buyer belum diisi"} · ${shipment.incoterm}). Apa yang ingin Anda analisis?`,
      },
    ]);
  }, [refLabel, shipment.buyer, shipment.incoterm]);

  const updateRules = (next: CustomAiRule[]) => {
    setCustomRules(next);
    saveCustomAiRules(next);
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleTitle.trim() || !ruleInstruction.trim()) {
      toast.error("Lengkapi judul dan instruksi aturan terlebih dahulu.");
      return;
    }
    const newRule: CustomAiRule = {
      id: `rule_${Date.now()}`,
      title: ruleTitle.trim(),
      category: ruleCategory,
      keywords: ruleKeywords.trim(),
      instruction: ruleInstruction.trim(),
      active: true,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    updateRules([newRule, ...customRules]);
    setRuleTitle("");
    setRuleKeywords("");
    setRuleInstruction("");
    toast.success("Aturan AI Perusahaan Disimpan", {
      description: `"${newRule.title}" kini aktif dan akan dipakai AI Advisor saat menjawab.`,
    });
  };

  const handleApplyTemplate = (tpl: (typeof RULE_TEMPLATES)[number]) => {
    if (customRules.some((r) => r.title.toLowerCase() === tpl.title.toLowerCase())) {
      toast.info("Template aturan tersebut sudah ada di daftar Anda.");
      return;
    }
    const newRule: CustomAiRule = {
      id: `rule_${Date.now()}`,
      ...tpl,
      active: true,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    updateRules([newRule, ...customRules]);
    toast.success("Template Aturan Ditambahkan", {
      description: `"${newRule.title}" langsung aktif untuk AI Advisor.`,
    });
  };

  const handleToggleRule = (id: string) => {
    updateRules(customRules.map((r) => (r.id === id ? { ...r, active: !r.active } : r)));
  };

  const handleDeleteRule = (id: string) => {
    updateRules(customRules.filter((r) => r.id !== id));
    toast.info("Aturan AI dihapus.");
  };

  const assistant = trpc.assistant.ask.useMutation();

  const companyTrainingRules = activeRules.map((r) => ({
    title: r.title,
    category: r.category,
    instruction: r.instruction,
  }));

  const snapshot = JSON.stringify({
    mode,
    reference: shipment.reference,
    buyer: shipment.buyer,
    country: shipment.buyerCountry,
    destination: shipment.destination,
    incoterm: shipment.incoterm,
    namedPlace: shipment.namedPlace,
    currency: shipment.currency,
    product: shipment.product,
    hsCode: shipment.hsCode,
    quantity: shipment.quantity,
    offer: pricing.active.offer,
    profit: pricing.active.profit,
    margin: shipment.margin,
    containerType: shipment.containerType,
    totalVolume: container.totalVolume,
    totalWeight: container.totalWeight,
    volumeUtilization: container.volumeUtilization,
    weightUtilization: container.weightUtilization,
    status: shipment.shipmentStatus,
    documents: {
      po: shipment.poNumber,
      booking: shipment.bookingNumber,
      container: shipment.containerNumber,
      seal: shipment.sealNumber,
      attachments: shipment.attachments,
    },
    publishedSOPs: publishedKnowledge.map((item) => ({
      title: item.title,
      scope: item.scope,
      version: item.version,
    })),
    companyTrainingRules,
  }).slice(0, 8000);

  const buildLocalFallbackAnswer = (content: string) => {
    const baseAnswer = getCustomerSupportAnswer(content, {
      screen: "advisor",
      screenTitle: "AI Advisor Ekspor",
      shipment,
      pricing,
      container,
    });
    const matchedRules = matchRelevantCustomRules(content, customRules);
    if (matchedRules.length === 0) return baseAnswer;
    const ruleNotes = matchedRules
      .map((r) => `- **${r.title}** _(${r.category})_: ${r.instruction}`)
      .join("\n");
    return `${baseAnswer}\n\n---\n**Aturan Perusahaan Anda yang Diterapkan:**\n${ruleNotes}`;
  };

  const sendMessage = (content: string) => {
    if (mode === "train") {
      setMode("transaction");
    }
    setMessages((current) => [...current, { role: "user", content }]);
    if (!isAuthenticated) {
      const answer = buildLocalFallbackAnswer(content);
      const footnote =
        "\n\n---\n*Mode Demo (Offline): Masuk akun untuk konsultasi AI cloud, sementara aturan perusahaan Anda tetap diterapkan otomatis.*";
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: `${answer}${footnote}`,
        },
      ]);
      return;
    }

    assistant.mutate(
      {
        question: content,
        snapshot:
          mode === "learn"
            ? JSON.stringify({ mode: "learn", countryOfOrigin: "Indonesia", companyTrainingRules })
            : snapshot,
      },
      {
        onSuccess: (result) =>
          setMessages((current) => [...current, { role: "assistant", content: result.answer }]),
        onError: () => {
          const fallbackAns = buildLocalFallbackAnswer(content);
          setMessages((current) => [
            ...current,
            {
              role: "assistant",
              content: fallbackAns,
            },
          ]);
        },
      },
    );
  };

  const handleTestRuleInChat = (rule: CustomAiRule) => {
    setMode("transaction");
    sendMessage(`Evaluasi transaksi ini berdasarkan aturan "${rule.title}" (${rule.category}).`);
  };

  const recommendations = computeRecommendations(shipment, pricing, container);

  return (
    <div className="copilot-layout">
      <section className="panel panel-padding copilot-panel">
        <div className="panel-head mb-3">
          <div>
            <span className="eyebrow">KONSULTASI &amp; PELATIHAN AI</span>
            <h2 className="ops-title">AI Advisor EksporFlow</h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-blue-200 bg-blue-50 text-blue-700 text-[11px] font-semibold whitespace-nowrap">
              <Bot size={12} />
              {mode === "transaction"
                ? "Konteks Transaksi"
                : mode === "learn"
                  ? "Ekspor Umum"
                  : `Latih AI (${activeRules.length} Aktif)`}
            </span>
            <button
              type="button"
              className="text-[12px] font-semibold text-blue-600 hover:text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
              onClick={() => navigate("knowledge")}
            >
              Pengetahuan Tim →
            </button>
          </div>
        </div>

        {/* Segmented Tab Bar (Tanpa Scrollbar Horizontal) */}
        <div className="mb-3.5 inline-flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setMode("transaction")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold whitespace-nowrap cursor-pointer transition-all ${
              mode === "transaction"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Bot size={13} />
            <span>Konsultasi Transaksi</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("learn")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold whitespace-nowrap cursor-pointer transition-all ${
              mode === "learn"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <BookOpen size={13} />
            <span>Ekspor Umum</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("train")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold whitespace-nowrap cursor-pointer transition-all ${
              mode === "train"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-700 hover:bg-white/70 hover:text-blue-700"
            }`}
          >
            <GraduationCap size={13} />
            <span>Latih AI Perusahaan</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-bold ${
                mode === "train" ? "bg-blue-500 text-white" : "bg-slate-200 text-slate-700"
              }`}
            >
              {activeRules.length}
            </span>
          </button>
        </div>

        {mode !== "train" ? (
          <>
            {!isAuthenticated && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-amber-200 bg-amber-50/60">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Lock size={15} className="mt-0.5 text-amber-700 shrink-0" />
                  <div className="text-[12px] text-slate-700">
                    <b className="text-slate-900">Mode Demo Lokal Aktif</b> — Masuk akun untuk konsultasi AI cloud. Aturan perusahaan yang Anda latih tetap diterapkan otomatis.
                  </div>
                </div>
                <button type="button" className="save-button shrink-0" onClick={onLogin}>
                  Masuk sekarang
                </button>
              </div>
            )}

            <AIChatBox
              className="advisor-chat-box"
              messages={messages}
              onSendMessage={sendMessage}
              isLoading={assistant.isPending}
              height="clamp(340px, 56vh, 460px)"
              placeholder="Contoh: risiko terbesar sebelum saya kirim quotation ini apa?"
              emptyStateMessage="Mulai percakapan dengan AI Advisor EksporFlow"
              suggestedPrompts={[
                "Ringkas risiko utama transaksi ini sebelum quotation dikirim",
                "Bandingkan kewajiban saya jika memakai FOB vs CIF",
                "Dokumen dan bukti apa yang masih belum lengkap?",
              ]}
            />
          </>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200 text-[12.5px] text-slate-700 leading-relaxed">
              <div className="flex items-center gap-2 font-semibold text-slate-900 mb-1">
                <Sparkles size={14} className="text-blue-600" />
                <span>Ajarkan Standar &amp; Kondisi Lapangan Perusahaan Anda</span>
              </div>
              Tambahkan aturan internal (batas margin, syarat pembayaran buyer baru, atau SOP stuffing gudang). AI Advisor akan otomatis mematuhi seluruh aturan yang berstatus <b>Aktif</b>.
            </div>

            {/* Template Cepat 1-Klik */}
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Template Cepat (Klik untuk Tambahkan)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {RULE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.title}
                    type="button"
                    onClick={() => handleApplyTemplate(tpl)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 text-[11.5px] font-medium text-slate-700 cursor-pointer transition-colors"
                  >
                    <Plus size={12} /> {tpl.title}
                  </button>
                ))}
              </div>
            </div>

            {/* Form Tambah Aturan Perusahaan */}
            <form
              onSubmit={handleAddRule}
              className="ef-form p-4 rounded-xl border border-slate-200 bg-slate-50/70 grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <label className="text-[12px] text-slate-600">
                <span className="block font-semibold text-slate-700 mb-1">Judul Aturan / SOP</span>
                <input
                  type="text"
                  placeholder="Contoh: Toleransi Susut Gudang 1.5%"
                  value={ruleTitle}
                  onChange={(e) => setRuleTitle(e.target.value)}
                />
              </label>
              <label className="text-[12px] text-slate-600">
                <span className="block font-semibold text-slate-700 mb-1">Kategori</span>
                <select
                  value={ruleCategory}
                  onChange={(e) => setRuleCategory(e.target.value as CustomRuleCategory)}
                >
                  {RULE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sm:col-span-2 text-[12px] text-slate-600">
                <span className="block font-semibold text-slate-700 mb-1">
                  Instruksi / Kondisi Lapangan untuk AI
                </span>
                <textarea
                  rows={3}
                  placeholder="Contoh: Jika pengiriman ke pelabuhan Rotterdam saat musim hujan, wajibkan silica gel & plastik wrapping pada setiap pallet."
                  value={ruleInstruction}
                  onChange={(e) => setRuleInstruction(e.target.value)}
                />
              </label>
              <label className="text-[12px] text-slate-600">
                <span className="block font-semibold text-slate-700 mb-1">
                  Kata Kunci Pemicu <span className="font-normal text-slate-400">(opsional)</span>
                </span>
                <input
                  type="text"
                  placeholder="Contoh: rotterdam, pallet, hujan, wrapping"
                  value={ruleKeywords}
                  onChange={(e) => setRuleKeywords(e.target.value)}
                />
              </label>
              <div className="flex items-end justify-end">
                <button type="submit" className="save-button w-full sm:w-auto justify-center">
                  <Plus size={14} /> Simpan &amp; Latih AI
                </button>
              </div>
            </form>

            {/* Daftar Aturan Terlatih */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Aturan Perusahaan Terlatih ({customRules.length})
                </span>
                <span className="text-[11.5px] text-slate-500">
                  {activeRules.length} aktif digunakan AI
                </span>
              </div>
              {customRules.length === 0 ? (
                <div className="border border-dashed border-slate-200 rounded-xl p-5 text-center text-[12.5px] text-slate-500 bg-white">
                  Belum ada aturan perusahaan. Gunakan template cepat atau formulir di atas untuk melatih AI Advisor sesuai standar perusahaan Anda.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 bg-white">
                  {customRules.map((rule) => (
                    <div
                      key={rule.id}
                      className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        rule.active ? "bg-white" : "bg-slate-50/70 opacity-75"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <b className="text-[13px] font-semibold text-slate-900">{rule.title}</b>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10.5px] font-medium text-slate-700">
                            {rule.category}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${
                              rule.active
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-slate-100 text-slate-500 border-slate-200"
                            }`}
                          >
                            {rule.active ? "Aktif" : "Nonaktif"}
                          </span>
                        </div>
                        <p className="mt-1 mb-0 text-[12px] text-slate-600 leading-relaxed">
                          {rule.instruction}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleTestRuleInChat(rule)}
                          className="text-[11.5px] font-semibold text-blue-600 hover:text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Uji di Chat →
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleRule(rule.id)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11.5px] font-medium text-slate-700 cursor-pointer"
                        >
                          {rule.active ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRule(rule.id)}
                          className="p-1.5 rounded-lg border border-slate-200 text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Hapus aturan"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <aside className="copilot-aside">
        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <span className="eyebrow">REKOMENDASI AKTIF</span>
              <h3>Tindakan prioritas</h3>
            </div>
            <Compass size={17} className="panel-spark text-slate-500" />
          </div>
          <div className="copilot-recommendations">
            {recommendations.map((rec) => (
              <button type="button" key={rec.title} onClick={() => navigate(rec.screen)}>
                <span className={`copilot-rec-icon ${rec.tone}`}>{recommendationIcon(rec.kind)}</span>
                <span>
                  <b>{rec.title}</b>
                  <small>{rec.detail}</small>
                </span>
                <ChevronRight size={14} />
              </button>
            ))}
          </div>
        </section>

        <section className="panel panel-padding copilot-context">
          <div className="panel-head">
            <div>
              <span className="eyebrow">RINGKASAN KONTEKS TRANSAKSI</span>
              <h3>Data yang dibaca Advisor</h3>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Buyer
              </span>
              <b className="block mt-1 text-[12.5px] text-slate-900 break-words">
                {shipment.buyer || "Belum diisi"}
              </b>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Penawaran
              </span>
              <b className="block mt-1 text-[12.5px] text-slate-900">
                {formatMoney(pricing.active.offer, shipment.currency)}
              </b>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Muatan
              </span>
              <b className="block mt-1 text-[12.5px] text-slate-900">
                {container.containers} × {shipment.containerType} · {container.volumeUtilization.toFixed(0)}%
              </b>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Status
              </span>
              <b className="block mt-1 text-[12.5px] text-slate-900">{shipment.shipmentStatus}</b>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[12px]">
            <span className="text-slate-600">
              Aturan AI Perusahaan: <b className="text-slate-900">{activeRules.length} aktif</b>
            </span>
            <button
              type="button"
              onClick={() => setMode("train")}
              className="font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
            >
              Latih AI →
            </button>
          </div>

          {publishedKnowledge.length > 0 && (
            <div className="published-sop-list mt-2.5">
              {publishedKnowledge.map((sop) => (
                <button
                  type="button"
                  key={sop.id}
                  className="sop-mini-pill"
                  onClick={() => navigate("knowledge")}
                >
                  <BookOpen size={12} /> {sop.title}
                </button>
              ))}
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}
