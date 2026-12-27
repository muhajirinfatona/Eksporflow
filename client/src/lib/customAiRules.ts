export type CustomRuleCategory =
  | "Harga & Margin"
  | "Dokumen & Bea Cukai"
  | "Stuffing & Lapangan"
  | "Buyer & Pembayaran"
  | "Standar Perusahaan";

export interface CustomAiRule {
  id: string;
  title: string;
  category: CustomRuleCategory;
  instruction: string;
  keywords: string;
  active: boolean;
  createdAt: string;
}

const STORAGE_KEY = "eksporflow_custom_ai_rules_v1";

export const RULE_CATEGORIES: CustomRuleCategory[] = [
  "Harga & Margin",
  "Dokumen & Bea Cukai",
  "Stuffing & Lapangan",
  "Buyer & Pembayaran",
  "Standar Perusahaan",
];

export const RULE_TEMPLATES: Omit<CustomAiRule, "id" | "active" | "createdAt">[] = [
  {
    title: "Batas Margin Minimum 15%",
    category: "Harga & Margin",
    keywords: "margin, harga, quotation, profit, fob, cif",
    instruction:
      "Jika margin bersih transaksi di bawah 15%, ingatkan tim untuk meninjau ulang biaya kontainer/PPJK dan ajukan persetujuan manajemen sebelum mengirim quotation.",
  },
  {
    title: "SOP Stuffing & Foto Segel Lapangan",
    category: "Stuffing & Lapangan",
    keywords: "stuffing, muat, kontainer, pallet, segel, seal",
    instruction:
      "Di lapangan gudang, wajib ambil foto kontainer kosong, foto setengah muat, foto penuh sebelum pintu ditutup, dan foto nomor seal fisik sebelum gate-in pelabuhan.",
  },
  {
    title: "Syarat Pembayaran Buyer Baru",
    category: "Buyer & Pembayaran",
    keywords: "buyer, bayar, dp, tt, lc, risiko, kontrak",
    instruction:
      "Untuk buyer pesanan perdana, selalu rekomendasikan DP minimal 50% T/T di muka dan pelunasan terhadap scan B/L, atau gunakan Irrevocable L/C at Sight.",
  },
];

export function loadCustomAiRules(): CustomAiRule[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomAiRules(rules: CustomAiRule[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rules));
  } catch {
    // Abaikan jika storage penuh atau diblokir
  }
}

/**
 * Mencocokkan aturan perusahaan aktif yang relevan dengan pertanyaan pengguna
 * agar Mode Demo / Fallback juga menerapkan SOP yang sudah dilatih pelanggan.
 */
export function matchRelevantCustomRules(question: string, rules: CustomAiRule[]): CustomAiRule[] {
  const activeRules = rules.filter((r) => r.active);
  if (activeRules.length === 0) return [];

  const q = question.toLowerCase();
  const scored = activeRules.map((rule) => {
    const keywordTokens = `${rule.keywords} ${rule.title} ${rule.category}`
      .toLowerCase()
      .split(/[\s,;/]+/)
      .filter((t) => t.length >= 3);
    const hits = keywordTokens.filter((token) => q.includes(token)).length;
    return { rule, hits };
  });

  const matched = scored.filter((s) => s.hits > 0).sort((a, b) => b.hits - a.hits);
  if (matched.length > 0) {
    return matched.slice(0, 3).map((m) => m.rule);
  }
  return activeRules.slice(0, 2);
}
