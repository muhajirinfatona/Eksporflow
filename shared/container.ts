import type { ContainerCalc, LineItem, Shipment } from "./shipment";

export const containerSpecs = {
  // Baseline Hapag-Lloyd published dimensions (cm). Actual equipment varies by
  // manufacturer/owner; maxDoorHeightCm keeps 10 cm operational clearance.
  "20GP": { name: "20' General Purpose", innerL: 590, innerW: 235.2, innerH: 239.5, doorHeightCm: 229.2, maxDoorHeightCm: 219.2, volume: 33.2, effectiveVolume: 28.0, weight: 28200 },
  "40GP": { name: "40' General Purpose", innerL: 1203.2, innerW: 235.2, innerH: 239.5, doorHeightCm: 229.2, maxDoorHeightCm: 219.2, volume: 67.7, effectiveVolume: 58.0, weight: 26600 },
  "40HC": { name: "40' High Cube", innerL: 1203.2, innerW: 235, innerH: 270, doorHeightCm: 259.7, maxDoorHeightCm: 249.7, volume: 76.3, effectiveVolume: 68.0, weight: 26600 },
} as const;

export type ContainerType = keyof typeof containerSpecs;

function palletSlotsPerContainer(
  spec: (typeof containerSpecs)[ContainerType],
  palletLength: number,
  palletWidth: number,
): number {
  if (palletLength <= 0 || palletWidth <= 0) return 0;
  const standard = Math.floor(spec.innerL / palletLength) * Math.floor(spec.innerW / palletWidth);
  const rotated = Math.floor(spec.innerL / palletWidth) * Math.floor(spec.innerW / palletLength);
  return Math.max(standard, rotated);
}

export interface PackagingPreset {
  id: string;
  name: string;
  uncefactCode: string; // e.g. "CT", "SA", "DR", "11A", "CR", "PK"
  uncefactName: string;
  category: "box" | "sack" | "drum" | "ibc" | "crate" | "custom";
  length: number; // cm
  width: number; // cm
  height: number; // cm
  tareWeight: number; // kg
  recommendedMaxPayloadKg?: number;
  description: string;
}

export interface PalletPreset {
  id: string;
  name: string;
  uncefactCode: string; // "PX"
  length: number; // cm
  width: number; // cm
  height: number; // cm
  tareWeight: number; // kg
  maxDynamicLoadKg: number;
  standard: "ISO" | "EPAL" | "JIS/Asia" | "Custom";
  description: string;
}

export const PACKAGING_PRESETS: PackagingPreset[] = [
  {
    id: "carton-small-10kg",
    name: "Karton Box Kecil 10kg (30x20x20 cm)",
    uncefactCode: "CT",
    uncefactName: "Carton",
    category: "box",
    length: 30,
    width: 20,
    height: 20,
    tareWeight: 0.35,
    recommendedMaxPayloadKg: 10,
    description: "Karton ekspor ukuran ringkas untuk teh, kopi sangrai, bumbu kemasan, dan produk ritel.",
  },
  {
    id: "carton-master-std",
    name: "Karton Box Standar 20kg (40x30x25 cm)",
    uncefactCode: "CT",
    uncefactName: "Carton",
    category: "box",
    length: 40,
    width: 30,
    height: 25,
    tareWeight: 0.5,
    recommendedMaxPayloadKg: 20,
    description: "Karton gelombang 5-ply standar ekspor pangan kering, rempah, dan manufaktur.",
  },
  {
    id: "carton-large-25kg",
    name: "Karton Box Besar 25kg (60x40x40 cm)",
    uncefactCode: "CT",
    uncefactName: "Carton",
    category: "box",
    length: 60,
    width: 40,
    height: 40,
    tareWeight: 0.9,
    recommendedMaxPayloadKg: 25,
    description: "Master carton besar untuk garmen, kerajinan, tekstil, dan barang konsumsi ringan.",
  },
  {
    id: "sack-woven-25kg",
    name: "Karung PP/Kraft 25kg (75x45x18 cm)",
    uncefactCode: "SA",
    uncefactName: "Sack",
    category: "sack",
    length: 75,
    width: 45,
    height: 18,
    tareWeight: 0.15,
    recommendedMaxPayloadKg: 25,
    description: "Karung PP woven / multiwall kraft paper standar 25kg untuk gula kelapa, tapioka, lada, dan rempah.",
  },
  {
    id: "sack-woven-50kg",
    name: "Karung PP 50kg (90x60x22 cm)",
    uncefactCode: "SA",
    uncefactName: "Sack",
    category: "sack",
    length: 90,
    width: 60,
    height: 22,
    tareWeight: 0.25,
    recommendedMaxPayloadKg: 50,
    description: "Karung PP anyaman standar 50kg untuk rempah curah, jagung, beras organik, arang, dan tepung agro.",
  },
  {
    id: "sack-jute-50kg",
    name: "Karung Goni 50kg (85x55x22 cm)",
    uncefactCode: "SA",
    uncefactName: "Sack",
    category: "sack",
    length: 85,
    width: 55,
    height: 22,
    tareWeight: 0.65,
    recommendedMaxPayloadKg: 50,
    description: "Karung goni 50kg yang umum dipakai eksportir gula aren, cengkeh, pala, dan hasil bumi.",
  },
  {
    id: "sack-jute-60kg",
    name: "Karung Goni 60kg ICO/ICCO (90x65x24 cm)",
    uncefactCode: "SA",
    uncefactName: "Sack",
    category: "sack",
    length: 90,
    width: 65,
    height: 24,
    tareWeight: 0.8,
    recommendedMaxPayloadKg: 60,
    description: "Karung goni (jute bag) standar internasional ICO & ICCO untuk biji kopi hijau, kakao, dan kacang mete.",
  },
  {
    id: "fibc-jumbo-1000kg",
    name: "Jumbo Bag / FIBC 1.000kg (90x90x110 cm)",
    uncefactCode: "SA",
    uncefactName: "Sack",
    category: "sack",
    length: 90,
    width: 90,
    height: 110,
    tareWeight: 2.2,
    recommendedMaxPayloadKg: 1000,
    description: "Karung jumbo (big bag) kapasitas 1 ton untuk tepung curah, resin, briket, dan mineral industri.",
  },
  {
    id: "drum-hdpe-120l",
    name: "Drum Plastik 120L (49x49x80 cm)",
    uncefactCode: "DR",
    uncefactName: "Drum, plastic",
    category: "drum",
    length: 49,
    width: 49,
    height: 80,
    tareWeight: 5.5,
    recommendedMaxPayloadKg: 120,
    description: "Drum HDPE open-head 120L untuk pasta, madu, saus, dan bahan pangan semi-cair.",
  },
  {
    id: "drum-steel-200l",
    name: "Drum Baja 200L (58.5x58.5x88 cm)",
    uncefactCode: "DR",
    uncefactName: "Drum, steel",
    category: "drum",
    length: 58.5,
    width: 58.5,
    height: 88,
    tareWeight: 17.5,
    recommendedMaxPayloadKg: 220,
    description: "Drum baja standar 55 gallon UN-certified untuk minyak atsiri, liquid chemical, & oleo.",
  },
  {
    id: "drum-hdpe-200l",
    name: "Drum Plastik HDPE 200L (59x59x93 cm)",
    uncefactCode: "DR",
    uncefactName: "Drum, plastic",
    category: "drum",
    length: 59,
    width: 59,
    height: 93,
    tareWeight: 9.0,
    recommendedMaxPayloadKg: 215,
    description: "Drum polietilena kerapatan tinggi anti-korosi untuk cairan pangan (madu, sari kelapa).",
  },
  {
    id: "ibc-tank-1000l",
    name: "IBC Tank 1.000L (120x100x116 cm)",
    uncefactCode: "11A",
    uncefactName: "Composite IBC for liquids",
    category: "ibc",
    length: 120,
    width: 100,
    height: 116,
    tareWeight: 58.0,
    recommendedMaxPayloadKg: 1200,
    description: "Tangki IBC kerangka baja terpadu untuk pengapalan cairan curah industri efisien.",
  },
  {
    id: "crate-wooden-ispm15",
    name: "Crate Kayu Sedang ISPM-15 (80x60x60 cm)",
    uncefactCode: "CR",
    uncefactName: "Crate, wooden",
    category: "crate",
    length: 80,
    width: 60,
    height: 60,
    tareWeight: 14.0,
    recommendedMaxPayloadKg: 150,
    description: "Peti kayu lapis tahan banting berstempel fumigasi IPPC/ISPM-15 untuk kerajinan & suku cadang.",
  },
  {
    id: "crate-wooden-large-ispm15",
    name: "Crate Kayu Besar ISPM-15 (120x100x100 cm)",
    uncefactCode: "CR",
    uncefactName: "Crate, wooden",
    category: "crate",
    length: 120,
    width: 100,
    height: 100,
    tareWeight: 32.0,
    recommendedMaxPayloadKg: 500,
    description: "Peti kayu ekspor berat berstempel ISPM-15 untuk mesin industri, furnitur, dan komponen besar.",
  },
  {
    id: "bale-standard-35kg",
    name: "Bale / Bal Kompresi 35kg (70x50x40 cm)",
    uncefactCode: "BL",
    uncefactName: "Bale, compressed",
    category: "sack",
    length: 70,
    width: 50,
    height: 40,
    tareWeight: 0.4,
    recommendedMaxPayloadKg: 35,
    description: "Kemasan bal terkompresi standar ekspor untuk karet alam (SIR), coco fiber, dan tekstil.",
  },
  {
    id: "jerrycan-25l",
    name: "Jerrycan / Pail 25L (30x25x42 cm)",
    uncefactCode: "JY",
    uncefactName: "Jerrican, plastic",
    category: "drum",
    length: 30,
    width: 25,
    height: 42,
    tareWeight: 1.2,
    recommendedMaxPayloadKg: 25,
    description: "Dirigen HDPE / ember kimia & pangan cair 25L (disusun dengan pallet tengah per 2–3 lapis + slip sheet).",
  },
  {
    id: "roll-industrial",
    name: "Roll / Gulungan Kertas & Tekstil (100x50x50 cm)",
    uncefactCode: "PK",
    uncefactName: "Roll",
    category: "custom",
    length: 100,
    width: 50,
    height: 50,
    tareWeight: 2.0,
    recommendedMaxPayloadKg: 80,
    description: "Gulungan kertas, tekstil, atau plastik industri dengan penahan wooden chock di atas pallet bawah.",
  },
  {
    id: "tray-bottle-can",
    name: "Botol Kaca / Kaleng dalam Tray Shrink (40x30x22 cm)",
    uncefactCode: "CT",
    uncefactName: "Tray / Shrink Pack",
    category: "box",
    length: 40,
    width: 30,
    height: 22,
    tareWeight: 0.6,
    recommendedMaxPayloadKg: 15,
    description: "Kemasan botol kaca atau kaleng dalam tray shrink dengan layer pad di setiap lapisan.",
  },
  {
    id: "custom-package",
    name: "Kemasan Kustom (Ukuran Bebas)",
    uncefactCode: "PK",
    uncefactName: "Package",
    category: "custom",
    length: 0,
    width: 0,
    height: 0,
    tareWeight: 0,
    recommendedMaxPayloadKg: 0,
    description: "Dimensi dan bobot disesuaikan manual dengan spesifikasi unik eksportir.",
  },
];

export const PALLET_PRESETS: PalletPreset[] = [
  {
    id: "pallet-iso-120x100",
    name: "Pallet UK / ISO Standar (120 x 100 cm)",
    uncefactCode: "PX",
    length: 120,
    width: 100,
    height: 15,
    tareWeight: 22,
    maxDynamicLoadKg: 1000,
    standard: "ISO",
    description: "Standar Britania Raya (UK) & ekspor laut internasional. Kapasitas beban aman (SWL): ±1.000 kg.",
  },
  {
    id: "pallet-epal-120x80",
    name: "Euro Pallet EUR / EPAL (120 x 80 cm)",
    uncefactCode: "PX",
    length: 120,
    width: 80,
    height: 14.4,
    tareWeight: 20,
    maxDynamicLoadKg: 1200,
    standard: "EPAL",
    description: "Standar Eropa (EUR / EPAL), wajib untuk rantai pasok Uni Eropa. Kapasitas beban aman (SWL): ±1.200 kg.",
  },
  {
    id: "pallet-gma-122x102",
    name: "Pallet Amerika Serikat GMA (121.7 x 101.7 cm)",
    uncefactCode: "PX",
    length: 121.7,
    width: 101.7,
    height: 15,
    tareWeight: 22,
    maxDynamicLoadKg: 1000,
    standard: "ISO",
    description: "Standar Amerika Serikat GMA (48 × 40 in). Kapasitas beban aman (SWL): ±1.000 kg.",
  },
  {
    id: "pallet-asia-110x110",
    name: "Pallet Australia & Regional Asia (110 x 110 cm)",
    uncefactCode: "PX",
    length: 110,
    width: 110,
    height: 15,
    tareWeight: 19,
    maxDynamicLoadKg: 1000,
    standard: "JIS/Asia",
    description: "Standar Australia, Jepang, Korea & ASEAN. Kapasitas beban aman (SWL): ±1.000 kg.",
  },
];

export type PalletPlacementMode = "bottom_only" | "bottom_and_middle" | "integrated" | "bottom_with_chock";

export interface PackagingPalletRule {
  categoryLabel: string;
  palletPlacement: PalletPlacementMode;
  placementLabel: string;
  allowMiddlePallet: boolean;
  requiresMiddlePallet: boolean;
  middlePalletInterval: number; // 0 = alas bawah saja, 1 = setiap tingkat (Drum), 2 = per 2 lapis (Jerrycan/Botol)
  integratedPallet: boolean;
  onePackagePerPallet: boolean;
  protector: string;
  stackingRule: string;
}

/**
 * Mengembalikan aturan resmi penggunaan pallet kayu ekspor berdasarkan jenis kemasan.
 */
export function getPackagingPalletRule(packagingType?: string): PackagingPalletRule {
  const lower = (packagingType || "").toLowerCase();

  if (lower.includes("jumbo") || lower.includes("fibc") || lower.includes("big bag")) {
    return {
      categoryLabel: "Jumbo Bag / FIBC (500 kg – 1 Ton)",
      palletPlacement: "bottom_only",
      placementLabel: "Alas bawah saja (1 jumbo bag = 1 pallet)",
      allowMiddlePallet: false,
      requiresMiddlePallet: false,
      middlePalletInterval: 0,
      integratedPallet: false,
      onePackagePerPallet: true,
      protector: "Lembaran plastik/karton pelindung bagian bawah",
      stackingRule: "Dimensi pallet wajib lebih lebar dari dasar jumbo bag; ikat tali loop ke pallet.",
    };
  }

  if (lower.includes("karung") || lower.includes("goni") || lower.includes("sack") || lower.includes("bale") || lower.includes("bal ")) {
    return {
      categoryLabel: "Karung (Goni, PP Woven, Kraft)",
      palletPlacement: "bottom_only",
      placementLabel: "Alas bawah saja (dilarang pallet tengah karena risiko robek)",
      allowMiddlePallet: false,
      requiresMiddlePallet: false,
      middlePalletInterval: 0,
      integratedPallet: false,
      onePackagePerPallet: false,
      protector: "Lembaran karton tebal (slip sheet) / plastik liner di atas pallet",
      stackingRule: "Wajib pola susun bata (interlocking); gunakan stretch film atau pallet netting.",
    };
  }

  if (lower.includes("ibc")) {
    return {
      categoryLabel: "IBC Tank 1.000L",
      palletPlacement: "integrated",
      placementLabel: "Terintegrasi (rangka & alas pallet menyatu pada tangki IBC)",
      allowMiddlePallet: false,
      requiresMiddlePallet: false,
      middlePalletInterval: 0,
      integratedPallet: true,
      onePackagePerPallet: true,
      protector: "Dunnage / airbag pengganjal celah antar-tangki",
      stackingRule: "Ikat strapping & pastikan kunci rangka IBC aman di lantai kontainer.",
    };
  }

  if (lower.includes("drum")) {
    return {
      categoryLabel: "Drum (Besi / Plastik HDPE)",
      palletPlacement: "bottom_and_middle",
      placementLabel: "Alas bawah + Pallet tengah (wajib jika ditumpuk 2 tingkat)",
      allowMiddlePallet: true,
      requiresMiddlePallet: true,
      middlePalletInterval: 1,
      integratedPallet: false,
      onePackagePerPallet: false,
      protector: "Dunnage / airbag pengganjal celah antar-pallet",
      stackingRule: "Susun 4 drum per pallet standar; ikat strapping baja/PET tiap tingkat; pakai pallet heavy-duty.",
    };
  }

  if (lower.includes("jerrycan") || lower.includes("jeriken") || lower.includes("derigen") || lower.includes("pail") || lower.includes("ember")) {
    return {
      categoryLabel: "Jerrycan & Pail",
      palletPlacement: "bottom_and_middle",
      placementLabel: "Alas bawah + Pallet tengah / tripleks tebal per 2–3 lapis",
      allowMiddlePallet: true,
      requiresMiddlePallet: true,
      middlePalletInterval: 2,
      integratedPallet: false,
      onePackagePerPallet: false,
      protector: "Slip sheet anti-selip antar-lapisan",
      stackingRule: "Susun rapat; gunakan strapping horizontal & vertikal agar tidak bergeser.",
    };
  }

  if (lower.includes("crate") || lower.includes("peti")) {
    return {
      categoryLabel: "Peti Kayu / Crate",
      palletPlacement: "integrated",
      placementLabel: "Terintegrasi (kaki pallet sudah menyatu di bawah peti)",
      allowMiddlePallet: false,
      requiresMiddlePallet: false,
      middlePalletInterval: 0,
      integratedPallet: true,
      onePackagePerPallet: false,
      protector: "Shockwatch / tiltwatch & desiccant (anti-lembap)",
      stackingRule: "Tinggi celah kaki minimal 9–10 cm untuk garpu forklift; seluruh kayu wajib berstempel ISPM 15.",
    };
  }

  if (lower.includes("roll") || lower.includes("gulung")) {
    return {
      categoryLabel: "Roll / Gulungan",
      palletPlacement: "bottom_with_chock",
      placementLabel: "Alas bawah + Penahan (Wooden Chock)",
      allowMiddlePallet: false,
      requiresMiddlePallet: false,
      middlePalletInterval: 0,
      integratedPallet: false,
      onePackagePerPallet: false,
      protector: "Wooden chock / balok ganjalan segitiga di sisi gulungan",
      stackingRule: "Posisi tidur wajib diganjal balok agar tidak menggelinding; posisi berdiri tutup ujungnya dengan papan/karton.",
    };
  }

  if (lower.includes("botol") || lower.includes("kaleng") || lower.includes("tray") || lower.includes("shrink")) {
    return {
      categoryLabel: "Botol Kaca / Kaleng (Tray / Shrink)",
      palletPlacement: "bottom_and_middle",
      placementLabel: "Alas bawah + Pallet tengah (untuk susunan 2 tumpuk)",
      allowMiddlePallet: true,
      requiresMiddlePallet: true,
      middlePalletInterval: 2,
      integratedPallet: false,
      onePackagePerPallet: false,
      protector: "Layer pad (sekat karton tebal di setiap lapisan)",
      stackingRule: "Wajib gunakan layer pad di tiap tumpukan agar beban merata dan kemasan bawah tidak pecah/penyok.",
    };
  }

  return {
    categoryLabel: "Karton Box (Corrugated Box)",
    palletPlacement: "bottom_only",
    placementLabel: "Alas bawah saja (kecuali barang sangat berat/rapuh: pakai pallet tengah)",
    allowMiddlePallet: false,
    requiresMiddlePallet: false,
    middlePalletInterval: 0,
    integratedPallet: false,
    onePackagePerPallet: false,
    protector: "Corner protector (siku pelindung karton tebal) di 4 sudut",
    stackingRule: "Susun lurus (kolom) atau pola bata; dilarang overhang (melewati tepi pallet); ikat stretch film / strapping.",
  };
}

/**
 * Memetakan jenis kemasan (nama string bebas) ke kode resmi UN/CEFACT Recommendation 21.
 */
export function resolveUncefactCode(packagingType?: string): string {
  if (!packagingType) return "CT";
  const lower = packagingType.toLowerCase().trim();
  if (lower.includes("drum")) return "DR";
  if (lower.includes("sack") || lower.includes("karung") || lower.includes("goni") || lower.includes("bag")) return "SA";
  if (lower.includes("ibc") || lower.includes("tank")) return "11A";
  if (lower.includes("crate") || lower.includes("peti")) return "CR";
  if (lower.includes("pallet")) return "PX";
  if (lower.includes("carton") || lower.includes("karton") || lower.includes("box") || lower.includes("dus")) return "CT";
  if (lower.includes("can") || lower.includes("jerrican") || lower.includes("derigen") || lower.includes("jeriken")) return "JY";
  if (lower.includes("bale")) return "BL";
  return "PK";
}

export function getPackagingPreset(id: string): PackagingPreset | undefined {
  return PACKAGING_PRESETS.find((p) => p.id === id);
}

export function getPalletPreset(id: string): PalletPreset | undefined {
  return PALLET_PRESETS.find((p) => p.id === id);
}

export interface RecommendedPalletConfig {
  presetId: string;
  palletLength: number;
  palletWidth: number;
  palletHeight: number;
  palletWeight: number;
  palletCount: number;
  packagesPerLayer: number;
  layersPerPallet: number;
  packagesPerPallet: number;
}

/**
 * Menghitung ukuran pallet optimal (sesuai kontainer & kemasan) serta jumlah pallet
 * berdasarkan kapasitas tumpukan produk per pallet dan batas beban dinamis pallet.
 */
export function recommendPalletConfig(
  item: Pick<LineItem, "quantity" | "quantityUnit" | "weight" | "length" | "width" | "height" | "palletLength" | "palletWidth" | "palletHeight" | "palletWeight" | "packagingType">,
  containerType: ContainerType,
  preferredPresetId?: string,
): RecommendedPalletConfig {
  const spec = containerSpecs[containerType] || containerSpecs["20GP"];
  const rule = getPackagingPalletRule(item.packagingType);
  const iL = Math.max(1, item.length || 40);
  const iW = Math.max(1, item.width || 30);
  const iH = Math.max(1, item.height || 25);
  const iWeight = Math.max(0.1, item.weight || 1);

  const totalPackages = (() => {
    if (item.quantityUnit === "MT") return Math.max(1, Math.ceil((item.quantity * 1000) / iWeight));
    if (item.quantityUnit === "kg") return Math.max(1, Math.ceil(item.quantity / iWeight));
    return Math.max(1, Math.ceil(item.quantity));
  })();

  const calcForDims = (pL: number, pW: number, pH: number, maxLoadKg: number) => {
    if (rule.onePackagePerPallet) {
      return {
        packagesPerLayer: 1,
        layersPerPallet: 1,
        packagesPerPallet: 1,
        palletCount: totalPackages,
        slots: palletSlotsPerContainer(spec, pL, pW),
      };
    }
    const packagesPerLayer = calcPackagesPerPalletLayer(pL, pW, iL, iW);
    // Gunakan batas aman tinggi pintu kontainer (218 cm utk 20GP/40GP, 248 cm utk 40HC)
    const maxStackHeight = Math.min(spec.innerH, spec.doorHeightCm - 10);
    const interval = rule.middlePalletInterval;
    const unitLayerHeight = interval > 0 ? iH + pH / interval : iH;
    const layersByHeight = Math.max(
      1,
      Math.floor(Math.max(1, maxStackHeight - (interval === 1 ? 0 : pH)) / unitLayerHeight),
    );
    const maxByWeight = Math.max(1, Math.floor(maxLoadKg / iWeight));
    const packagesPerPallet = Math.max(1, Math.min(packagesPerLayer * layersByHeight, maxByWeight));
    const layersPerPallet = Math.max(1, Math.ceil(packagesPerPallet / packagesPerLayer));
    const baseStacks = Math.max(1, Math.ceil(totalPackages / packagesPerPallet));
    const palletsPerStack = rule.integratedPallet
      ? 0
      : interval > 0 && layersPerPallet > 1
        ? Math.ceil(layersPerPallet / interval)
        : 1;
    const palletCount = baseStacks * palletsPerStack;
    const slots = palletSlotsPerContainer(spec, pL, pW);
    return { packagesPerLayer, layersPerPallet, packagesPerPallet, palletCount, slots };
  };

  if (preferredPresetId === "custom") {
    const pL = Math.max(40, item.palletLength || 120);
    const pW = Math.max(40, item.palletWidth || 100);
    const pH = Math.max(5, item.palletHeight || 15);
    const pWeight = Math.max(1, item.palletWeight || 22);
    const calc = calcForDims(pL, pW, pH, 1500);
    return {
      presetId: "custom",
      palletLength: pL,
      palletWidth: pW,
      palletHeight: pH,
      palletWeight: pWeight,
      ...calc,
    };
  }

  let chosen = preferredPresetId ? getPalletPreset(preferredPresetId) : undefined;
  if (!chosen) {
    // Pilih preset pallet yang memaksimalkan jumlah kemasan per kontainer (slot * muatan per layer)
    let bestScore = -1;
    for (const preset of PALLET_PRESETS) {
      const calc = calcForDims(preset.length, preset.width, preset.height, preset.maxDynamicLoadKg);
      const fitsItemFootprint =
        (iL <= preset.length && iW <= preset.width) || (iW <= preset.length && iL <= preset.width);
      const score = calc.slots * calc.packagesPerLayer + (fitsItemFootprint ? 1000 : 0);
      if (score > bestScore) {
        bestScore = score;
        chosen = preset;
      }
    }
    chosen = chosen || PALLET_PRESETS[0];
  }

  // Dilarang overhang: jika kemasan lebih besar dari pallet standar, lebarkan agar menopang penuh
  const minMargin = rule.onePackagePerPallet ? 10 : 0;
  const pL = Math.max(chosen.length, Math.min(spec.innerL, iL + minMargin));
  const pW = Math.max(chosen.width, Math.min(spec.innerW, iW + minMargin));
  const calc = calcForDims(pL, pW, chosen.height, chosen.maxDynamicLoadKg);

  return {
    presetId: chosen.id,
    palletLength: pL,
    palletWidth: pW,
    palletHeight: chosen.height,
    palletWeight: chosen.tareWeight,
    ...calc,
  };
}

export interface PalletComplianceCheck {
  hasOverhang: boolean;
  exceedsDoorHeight: boolean;
  stackTotalHeightCm: number;
  maxDoorHeightCm: number;
  rule: PackagingPalletRule;
}

export function checkPalletCompliance(
  item: Pick<LineItem, "packagingType" | "length" | "width" | "height" | "palletEnabled" | "palletLength" | "palletWidth" | "palletHeight">,
  containerType: ContainerType,
  layers = 1,
): PalletComplianceCheck {
  const spec = containerSpecs[containerType] || containerSpecs["20GP"];
  const rule = getPackagingPalletRule(item.packagingType);
  const pL = Math.max(1, item.palletLength || 120);
  const pW = Math.max(1, item.palletWidth || 100);
  const pH = item.palletEnabled ? Math.max(0, item.palletHeight || 15) : 0;
  const fitsNormal = item.length <= pL && item.width <= pW;
  const fitsRotated = item.width <= pL && item.length <= pW;
  const hasOverhang = Boolean(item.palletEnabled && !rule.integratedPallet && !(fitsNormal || fitsRotated));
  const stackTotalHeightCm = rule.requiresMiddlePallet && item.palletEnabled
    ? (item.height + pH) * Math.max(1, layers)
    : pH + item.height * Math.max(1, layers);
  const exceedsDoorHeight = stackTotalHeightCm > spec.maxDoorHeightCm;

  return {
    hasOverhang,
    exceedsDoorHeight,
    stackTotalHeightCm,
    maxDoorHeightCm: spec.maxDoorHeightCm,
    rule,
  };
}

export type ContainerInput = Pick<Shipment, "containerType" | "cartonLength" | "cartonWidth" | "cartonHeight" | "cartonWeight" | "cartonQty"> & {
  lineItems: LineItem[];
};

/**
 * Estimasi muatan: volume produk/pallet, berat net/gross/pallet, dan jumlah kontainer.
 * Net weight berasal dari input netWeightKg bila tersedia; shrinkage hanya menjadi metrik referensi.
 * Hasil adalah estimasi komersial berstandar industri maritim.
 */
export function calculateContainer(input: ContainerInput): ContainerCalc {
  const spec = containerSpecs[input.containerType];
  const quantityKg = (item: LineItem) => {
    if (item.quantityUnit === "MT") return item.quantity * 1000;
    if (item.quantityUnit === "kg") return item.quantity;
    return item.weight * item.quantity;
  };
  const packageCount = (item: LineItem) => {
    if (!item.quantityUnit) return item.quantity;
    return item.weight > 0 && item.quantity > 0 ? Math.ceil(quantityKg(item) / item.weight) : 0;
  };
  const itemStats = input.lineItems.reduce(
    (stats, item) => {
      const packages = packageCount(item);
      const productWeight = quantityKg(item);
      const explicitNetWeight = typeof item.netWeightKg === "number" && item.netWeightKg >= 0
        ? item.netWeightKg
        : productWeight;
      const shrinkageLoss = Math.max(0, productWeight - explicitNetWeight);
      const productVolume = ((item.length * item.width * item.height) / 1_000_000) * packages;
      const palletVolume = item.palletEnabled ? ((item.palletLength * item.palletWidth * item.palletHeight) / 1_000_000) * item.palletCount : 0;
      const palletWeight = item.palletEnabled ? item.palletWeight * item.palletCount : 0;
      return {
        volume: stats.volume + productVolume + palletVolume,
        weight: stats.weight + productWeight + palletWeight,
        netWeight: stats.netWeight + explicitNetWeight,
        grossWeight: stats.grossWeight + productWeight + palletWeight,
        productVolume: stats.productVolume + productVolume,
        palletVolume: stats.palletVolume + palletVolume,
        palletWeight: stats.palletWeight + palletWeight,
        palletCount: stats.palletCount + (item.palletEnabled ? item.palletCount : 0),
        shrinkageLoss: stats.shrinkageLoss + shrinkageLoss,
      };
    },
    { volume: 0, weight: 0, netWeight: 0, grossWeight: 0, productVolume: 0, palletVolume: 0, palletWeight: 0, palletCount: 0, shrinkageLoss: 0 },
  );

  const legacyVolume = ((input.cartonLength * input.cartonWidth * input.cartonHeight) / 1_000_000) * input.cartonQty;
  const totalVolume = itemStats.volume || legacyVolume;
  const totalWeight = itemStats.grossWeight || input.cartonWeight * input.cartonQty;
  const cartonVolume = input.lineItems.length
    ? totalVolume / Math.max(1, input.lineItems.reduce((sum, item) => sum + packageCount(item), 0))
    : totalVolume / Math.max(1, input.cartonQty);
  const byVolume = spec.volume ? Math.ceil(totalVolume / spec.volume) : 0;
  const byWeight = spec.weight ? Math.ceil(totalWeight / spec.weight) : 0;
  const palletizedItems = input.lineItems.filter(
    (item) => item.palletEnabled && item.palletCount > 0 && item.palletLength > 0 && item.palletWidth > 0,
  );
  const palletSlotsPerUnit = palletizedItems.length
    ? Math.min(
        ...palletizedItems.map((item) => palletSlotsPerContainer(spec, item.palletLength, item.palletWidth)),
      )
    : 0;
  const byPallet = palletSlotsPerUnit > 0
    ? Math.ceil(itemStats.palletCount / palletSlotsPerUnit)
    : 0;
  const containers = Math.max(1, byVolume, byWeight, byPallet);
  const primaryItem = input.lineItems.find((item) => item.quantity > 0) ?? input.lineItems[0];
  const primaryLength = primaryItem?.length || input.cartonLength;
  const primaryWidth = primaryItem?.width || input.cartonWidth;
  const primaryHeight = primaryItem?.height || input.cartonHeight;
  const primaryWeight = primaryItem?.weight || input.cartonWeight;
  const packageCapacityByGeometry = primaryLength > 0 && primaryWidth > 0 && primaryHeight > 0
    ? Math.floor(spec.innerL / primaryLength) *
      Math.floor(spec.innerW / primaryWidth) *
      Math.floor(spec.innerH / primaryHeight)
    : 0;
  const packageCapacityByWeight = primaryWeight > 0 ? Math.floor(spec.weight / primaryWeight) : 0;
  const primaryPalletCapacity = primaryItem?.palletEnabled && primaryItem.palletCount > 0 && palletSlotsPerUnit > 0
    ? Math.floor(packageCount(primaryItem) / primaryItem.palletCount) * palletSlotsPerUnit
    : 0;
  const packageCapacities = [packageCapacityByGeometry, packageCapacityByWeight, primaryPalletCapacity].filter(
    (capacity) => capacity > 0,
  );
  const packagesPerContainer = packageCapacities.length
    ? Math.min(...packageCapacities)
    : 0;
  const volumeUtilization = (totalVolume / (containers * spec.volume)) * 100;
  const weightUtilization = (totalWeight / (containers * spec.weight)) * 100;

  const firstItem = input.lineItems[0];
  const primaryPackagingType = firstItem?.packagingType || "Karton box";
  const primaryUncefactCode = resolveUncefactCode(primaryPackagingType);
  const maxAllowedWeight = containers * spec.weight;
  const isPayloadOverweight = totalWeight > maxAllowedWeight;
  const maxPayloadRemainingKg = Math.max(0, maxAllowedWeight - totalWeight);
  const palletStandard = firstItem?.palletEnabled ? (firstItem.palletLength === 120 && firstItem.palletWidth === 80 ? "EPAL" : "ISO") : undefined;

  return {
    ...spec,
    cartonVolume,
    totalVolume,
    totalWeight,
    netWeight: input.lineItems.length ? itemStats.netWeight : totalWeight,
    grossWeight: totalWeight,
    productVolume: itemStats.productVolume || totalVolume,
    palletVolume: itemStats.palletVolume,
    palletWeight: itemStats.palletWeight,
    byVolume,
    byWeight,
    byPallet,
    palletSlotsPerContainer: palletSlotsPerUnit,
    packagesPerContainer,
    packageCapacityByGeometry,
    packageCapacityByWeight,
    containers,
    volumeUtilization,
    weightUtilization,
    packagingVolume: itemStats.palletVolume,
    palletCount: itemStats.palletCount,
    shrinkageLoss: itemStats.shrinkageLoss,
    primaryPackagingType,
    primaryUncefactCode,
    palletStandard,
    isPayloadOverweight,
    maxPayloadRemainingKg,
  };
}

/**
 * Menghitung efisiensi stuffing volumetrik & kapasitas maksimal teoritis kontainer
 * untuk satu jenis kemasan.
 */
export function calculateStuffingOptimizationMatrix(
  containerType: ContainerType,
  item: { length: number; width: number; height: number; weight: number },
) {
  const spec = containerSpecs[containerType];
  if (!item.length || !item.width || !item.height) {
    return {
      maxPiecesByVolume: 0,
      maxPiecesByWeight: 0,
      recommendedPieces: 0,
      limitingFactor: "volume" as const,
      piecesPerRow: 0,
      piecesPerCol: 0,
      layersCount: 0,
    };
  }

  const piecesPerCol = Math.floor(spec.innerL / item.length);
  const piecesPerRow = Math.floor(spec.innerW / item.width);
  const layersCount = Math.floor(spec.innerH / item.height);
  const geometricMax = piecesPerCol * piecesPerRow * layersCount;

  const itemVolumeM3 = (item.length * item.width * item.height) / 1_000_000;
  const maxPiecesByVolume = itemVolumeM3 > 0 ? Math.floor(spec.volume / itemVolumeM3) : 0;
  const maxPiecesByWeight = item.weight > 0 ? Math.floor(spec.weight / item.weight) : Infinity;

  const recommendedPieces = Math.min(geometricMax, maxPiecesByWeight);
  const limitingFactor = maxPiecesByWeight < geometricMax ? ("weight" as const) : ("volume" as const);

  return {
    maxPiecesByVolume,
    maxPiecesByWeight: maxPiecesByWeight === Infinity ? 0 : maxPiecesByWeight,
    recommendedPieces,
    limitingFactor,
    piecesPerRow,
    piecesPerCol,
    layersCount,
  };
}

export function standardFloorPallets(
  containerType: ContainerType,
  palletLength: number,
  palletWidth: number,
): number {
  const spec = containerSpecs[containerType] || containerSpecs["20GP"];
  const is20 = containerType === "20GP";
  // Referensi resmi jumlah pallet lantai kontainer (termasuk susunan campuran):
  // Euro (120x80): 20ft=11, 40ft=24; UK/ISO (120x100) & GMA: 20ft=10, 40ft=20; Asia/Aus (110x110): 20ft=10, 40ft=20
  const maxDim = Math.max(palletLength, palletWidth);
  const minDim = Math.min(palletLength, palletWidth);
  if (Math.abs(maxDim - 120) <= 2 && Math.abs(minDim - 80) <= 2) {
    return is20 ? 11 : 24;
  }
  if (Math.abs(maxDim - 120) <= 3 && Math.abs(minDim - 100) <= 3) {
    return is20 ? 10 : 20;
  }
  if (Math.abs(maxDim - 110) <= 2 && Math.abs(minDim - 110) <= 2) {
    return is20 ? 10 : 20;
  }
  return Math.max(1, palletSlotsPerContainer(spec, palletLength, palletWidth));
}

/**
 * Menghitung jumlah kemasan maksimal per 1 lapis di atas pallet dengan mengecek
 * orientasi lurus, putar 90°, serta sisa ruang tepi (strip/mixed packing).
 */
export function calcPackagesPerPalletLayer(
  palletL: number,
  palletW: number,
  itemL: number,
  itemW: number,
): number {
  if (palletL <= 0 || palletW <= 0 || itemL <= 0 || itemW <= 0) return 1;
  const evalOrientation = (aL: number, aW: number) => {
    const c = Math.floor(palletL / aL);
    const r = Math.floor(palletW / aW);
    const main = c * r;
    const remL = palletL - c * aL;
    const remW = palletW - r * aW;
    const extraAlongL = remL >= aW ? Math.floor(remL / aW) * Math.floor(palletW / aL) : 0;
    const extraAlongW = remW >= aL ? Math.floor(palletL / aW) * Math.floor(remW / aL) : 0;
    return main + Math.max(extraAlongL, extraAlongW);
  };
  return Math.max(1, evalOrientation(itemL, itemW), evalOrientation(itemW, itemL));
}

export interface FullContainerCapacity {
  rotated: boolean;
  layoutMode: "loose_box" | "stowage_85" | "palletized" | "cylinder_grid" | "cylinder_zigzag";
  formulaLabel: string;
  effL: number;
  effW: number;
  cols: number;
  rows: number;
  layers: number;
  packagesPerLayer: number;
  maxPackagesBySpace: number;
  maxPackagesByWeight: number;
  maxPackages: number;
  safeFieldPackages: number;
  safeFieldWeightKg: number;
  safeFieldWeightMT: number;
  fieldCorrectionPct: number;
  maxWeightKg: number;
  maxWeightMT: number;
  totalPalletWeightKg: number;
  grossCargoPlusPalletKg: number;
  usedVolumeCbm: number;
  palletCount: number;
  limitingFactor: "weight" | "space" | "balanced";
  statusLabel: string;
}

export interface FullContainerOptions {
  maxPayloadOverrideKg?: number;
  fieldCorrectionPct?: number; // 0..15% koreksi lapangan (default 5% di UI)
  cylinderMethod?: "auto" | "forklift_grid" | "manual_zigzag";
}

/**
 * Menghitung kapasitas penuh maksimal (N_maks = min(N_dimensi, N_berat)) 1 kontainer
 * sesuai rumus resmi ekspor untuk 4 kategori kemasan:
 * A. Loose Karton/Crate (orientasi terbaik L/W)
 * B. Loose Karung Goni/PP (85% stowage factor dari volume efektif)
 * C. Palletized Cargo (P_lantai × Kemasan/lapis × floor((H_c - h_pallet - 0.10) / h_kemasan))
 * D. Silinder Drum/Pail/Roll (perbandingan Grid vs Zig-Zag sarang lebah)
 */
export function calculateFullContainerCapacity(
  containerType: ContainerType,
  item: Pick<
    LineItem,
    "packagingType" | "length" | "width" | "height" | "weight" | "palletEnabled" | "palletLength" | "palletWidth" | "palletHeight" | "palletWeight"
  >,
  maxPayloadOrOptions?: number | FullContainerOptions,
): FullContainerCapacity {
  const opts: FullContainerOptions =
    typeof maxPayloadOrOptions === "number"
      ? { maxPayloadOverrideKg: maxPayloadOrOptions }
      : maxPayloadOrOptions || {};
  const spec = containerSpecs[containerType] || containerSpecs["20GP"];
  const rule = getPackagingPalletRule(item.packagingType);
  const pkgLower = (item.packagingType || "").toLowerCase();
  const iL = Math.max(1, item.length || 40);
  const iW = Math.max(1, item.width || 30);
  const iH = Math.max(1, item.height || 25);
  const iWeight = Math.max(0.1, item.weight || 1);
  const maxPayloadKg =
    opts.maxPayloadOverrideKg && opts.maxPayloadOverrideKg > 0 ? opts.maxPayloadOverrideKg : spec.weight;
  const fieldCorrectionPct = Math.min(20, Math.max(0, opts.fieldCorrectionPct ?? 0));
  const cylinderMethod = opts.cylinderMethod ?? "auto";

  const isCylinder =
    pkgLower.includes("drum") ||
    pkgLower.includes("pail") ||
    pkgLower.includes("roll") ||
    pkgLower.includes("gulung");
  const isFlexibleSack =
    pkgLower.includes("karung") ||
    pkgLower.includes("goni") ||
    pkgLower.includes("sack") ||
    pkgLower.includes("bale") ||
    pkgLower.includes("bal ");

  const usePallet = Boolean(item.palletEnabled && !rule.integratedPallet);

  // Orientasi terbaik untuk visualisasi grid 3D
  const normalCols = Math.max(1, Math.floor(spec.innerL / iL));
  const normalRows = Math.max(1, Math.floor(spec.innerW / iW));
  const rotCols = Math.max(1, Math.floor(spec.innerL / iW));
  const rotRows = Math.max(1, Math.floor(spec.innerW / iL));
  const useRotated = rotCols * rotRows > normalCols * normalRows;
  const cols = useRotated ? rotCols : normalCols;
  const rows = useRotated ? rotRows : normalRows;
  const effL = useRotated ? iW : iL;
  const effW = useRotated ? iL : iW;

  let layoutMode: FullContainerCapacity["layoutMode"] = "loose_box";
  let formulaLabel = "Loose Karton / Peti (Orientasi Optimal)";
  let layers = Math.max(1, Math.floor(spec.doorHeightCm / iH));
  let packagesPerLayer = cols * rows;
  let maxPackagesBySpace = packagesPerLayer * layers;
  let palletCount = 0;
  let totalPalletWeightKg = 0;

  if (usePallet) {
    // C. Kemasan Menggunakan Pallet (Palletized Cargo)
    layoutMode = "palletized";
    const pL = Math.max(40, item.palletLength || 120);
    const pW = Math.max(40, item.palletWidth || 100);
    const pH = Math.max(5, item.palletHeight || 15);
    const pWeight = Math.max(0, item.palletWeight || 22);
    const floorPallets = standardFloorPallets(containerType, pL, pW);
    const interval = rule.middlePalletInterval;
    const perPalletLayer = rule.onePackagePerPallet ? 1 : calcPackagesPerPalletLayer(pL, pW, iL, iW);

    if (interval > 0) {
      // Double-stack dengan pallet pemisah tengah (mis. Drum 2 tingkat)
      const safeH = spec.doorHeightCm - 10; // Toleransi pintu 0.10 m
      layers = Math.max(1, Math.floor(safeH / (iH + pH)));
      const tiers = layers > 1 ? Math.ceil(layers / interval) : 1;
      palletCount = floorPallets * tiers;
      maxPackagesBySpace = floorPallets * perPalletLayer * layers;
    } else {
      // Pallet bawah saja: H_barang = H_c - Tinggi Pallet - Toleransi Pintu (10 cm)
      const hBarang = Math.max(1, spec.doorHeightCm - pH - 10);
      layers = rule.onePackagePerPallet ? 1 : Math.max(1, Math.floor(hBarang / iH));
      palletCount = floorPallets;
      maxPackagesBySpace = floorPallets * perPalletLayer * layers;
    }
    packagesPerLayer = floorPallets * perPalletLayer;
    totalPalletWeightKg = palletCount * pWeight;
    formulaLabel = `Pakai Pallet (${floorPallets} pallet di lantai × ${perPalletLayer} kemasan/lapis × ${layers} lapis tinggi)`;
  } else if (isFlexibleSack) {
    // B. Kemasan Lentur Tanpa Pallet (Loose Karung Goni / PP Woven — 85% Stowage Factor)
    layoutMode = "stowage_85";
    const itemVolumeM3 = (iL * iW * iH) / 1_000_000;
    maxPackagesBySpace = itemVolumeM3 > 0 ? Math.max(1, Math.floor((spec.effectiveVolume * 0.85) / itemVolumeM3)) : 1;
    layers = Math.max(1, Math.floor(spec.doorHeightCm / iH));
    packagesPerLayer = Math.max(1, Math.ceil(maxPackagesBySpace / layers));
    formulaLabel = `Karung Loose 85% Stowage (${spec.effectiveVolume} m³ × 0,85)`;
  } else if (isCylinder) {
    // D. Kemasan Silinder (Drum / Pail Bulat / Roll) — Grid vs Zig-Zag Sarang Lebah
    const d = Math.max(1, Math.min(iL, iW));
    const gridCols = Math.floor(spec.innerL / d);
    const gridRows = Math.floor(spec.innerW / d);
    const gridLayers = Math.max(1, Math.floor(spec.doorHeightCm / iH));
    const nGrid = gridCols * gridRows * gridLayers;

    const zigRows = Math.max(1, 1 + Math.floor((spec.innerW - d) / (0.866 * d)));
    const oddCols = Math.floor(spec.innerL / d);
    const evenCols = Math.floor((spec.innerL - 0.5 * d) / d);
    const zigPerLayer = Math.ceil(zigRows / 2) * oddCols + Math.floor(zigRows / 2) * evenCols;
    const nZig = zigPerLayer * gridLayers;

    layers = gridLayers;
    const allowZigZag = cylinderMethod === "manual_zigzag" || (cylinderMethod === "auto" && nZig > nGrid);
    if (allowZigZag && nZig > nGrid) {
      layoutMode = "cylinder_zigzag";
      packagesPerLayer = zigPerLayer;
      maxPackagesBySpace = nZig;
      formulaLabel = `Silinder Zig-Zag Manual/Clamp (${zigPerLayer}/lapis × ${gridLayers} lapis; Grid=${nGrid})`;
    } else {
      layoutMode = "cylinder_grid";
      packagesPerLayer = gridCols * gridRows;
      maxPackagesBySpace = nGrid;
      formulaLabel = `Silinder Grid Forklift (${gridCols}×${gridRows}×${gridLayers} lapis)`;
    }
  } else {
    // A. Kemasan Kaku Tanpa Pallet (Loose Karton Box & Crate)
    layoutMode = "loose_box";
    const n1 = Math.floor(spec.innerL / iL) * Math.floor(spec.innerW / iW) * Math.floor(spec.doorHeightCm / iH);
    const n2 = Math.floor(spec.innerL / iW) * Math.floor(spec.innerW / iL) * Math.floor(spec.doorHeightCm / iH);
    maxPackagesBySpace = Math.max(1, n1, n2);
    layers = Math.max(1, Math.floor(spec.doorHeightCm / iH));
    packagesPerLayer = cols * rows;
    formulaLabel = `Loose Karton/Peti (${cols}×${rows}×${layers} lapis${useRotated ? ", rotasi 90°" : ""})`;
  }

  const availableCargoWeightKg = Math.max(0, maxPayloadKg - totalPalletWeightKg);
  const maxPackagesByWeight = Math.floor(availableCargoWeightKg / iWeight);
  const maxPackages = Math.max(1, Math.min(maxPackagesBySpace, maxPackagesByWeight));

  const limitingFactor: FullContainerCapacity["limitingFactor"] =
    maxPackagesBySpace < maxPackagesByWeight
      ? "space"
      : maxPackagesByWeight < maxPackagesBySpace
        ? "weight"
        : "balanced";
  const statusLabel =
    limitingFactor === "space"
      ? "Penuh Ruang Lebih Dulu"
      : limitingFactor === "weight"
        ? "Penuh Berat Lebih Dulu"
        : "Ruang & Berat Seimbang";

  const maxWeightKg = maxPackages * iWeight;
  const grossCargoPlusPalletKg = maxWeightKg + totalPalletWeightKg;
  const usedVolumeCbm = ((iL * iW * iH) / 1_000_000) * maxPackages;
  const safeFieldPackages =
    fieldCorrectionPct > 0 ? Math.max(1, Math.floor(maxPackages * (1 - fieldCorrectionPct / 100))) : maxPackages;
  const safeFieldWeightKg = safeFieldPackages * iWeight;

  return {
    rotated: useRotated,
    layoutMode,
    formulaLabel,
    effL,
    effW,
    cols,
    rows,
    layers,
    packagesPerLayer,
    maxPackagesBySpace,
    maxPackagesByWeight,
    maxPackages,
    safeFieldPackages,
    safeFieldWeightKg,
    safeFieldWeightMT: safeFieldWeightKg / 1000,
    fieldCorrectionPct,
    maxWeightKg,
    maxWeightMT: maxWeightKg / 1000,
    totalPalletWeightKg,
    grossCargoPlusPalletKg,
    usedVolumeCbm,
    palletCount,
    limitingFactor,
    statusLabel,
  };
}
