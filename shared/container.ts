import type { ContainerCalc, LineItem, Shipment } from "./shipment";

export const containerSpecs = {
  // Panduan Muatan Kontainer V5 (acuan Hapag-Lloyd, nilai tipikal; dimensi cm, berat kg).
  // effectiveHeightCm = innerH - 15 cm ruang bebas atas (reefer: sampai load line).
  "20GP": { name: "20' Dry", innerL: 590, innerW: 235.2, innerH: 239.5, doorWidthCm: 234, doorHeightCm: 229.2, maxDoorHeightCm: 229.2, effectiveHeightCm: 224.5, volume: 33.2, effectiveVolume: 28.0, tareKg: 2350, weight: 28130, grossKg: 30480, cogToleranceLCm: 29, cogToleranceWCm: 11 },
  "40GP": { name: "40' Dry", innerL: 1203.2, innerW: 235.2, innerH: 239.5, doorWidthCm: 234, doorHeightCm: 229.2, maxDoorHeightCm: 229.2, effectiveHeightCm: 224.5, volume: 67.7, effectiveVolume: 58.0, tareKg: 3750, weight: 28750, grossKg: 32500, cogToleranceLCm: 60, cogToleranceWCm: 11 },
  "40HC": { name: "40' High Cube", innerL: 1203.2, innerW: 235, innerH: 270, doorWidthCm: 234, doorHeightCm: 259.7, maxDoorHeightCm: 259.7, effectiveHeightCm: 255.0, tareKg: 3900, volume: 76.3, effectiveVolume: 68.0, weight: 28600, grossKg: 32500, cogToleranceLCm: 60, cogToleranceWCm: 11 },
  "45HC": { name: "45' High Cube", innerL: 1355.6, innerW: 235.2, innerH: 270, doorWidthCm: 234, doorHeightCm: 259.7, maxDoorHeightCm: 259.7, effectiveHeightCm: 255.0, tareKg: 4800, volume: 86.1, effectiveVolume: 76.0, weight: 27700, grossKg: 32500, cogToleranceLCm: 67, cogToleranceWCm: 11 },
  "20RF": { name: "20' Reefer", innerL: 545, innerW: 228, innerH: 215.9, doorWidthCm: 229, doorHeightCm: 226.4, maxDoorHeightCm: 226.4, effectiveHeightCm: 215.9, tareKg: 2860, volume: 26.8, effectiveVolume: 24.0, weight: 29140, grossKg: 32000, cogToleranceLCm: 27, cogToleranceWCm: 11 },
  "40RF": { name: "40' Reefer HC", innerL: 1159.9, innerW: 229, innerH: 242.5, doorWidthCm: 229, doorHeightCm: 255.7, maxDoorHeightCm: 255.7, effectiveHeightCm: 242.5, tareKg: 4420, volume: 64.4, effectiveVolume: 58.0, weight: 29580, grossKg: 34000, cogToleranceLCm: 57, cogToleranceWCm: 11 },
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
  {
    id: "pallet-drum-117x117",
    name: "Pallet Drum 4-Isi (117 x 117 cm)",
    uncefactCode: "PX",
    length: 117,
    width: 117,
    height: 15,
    tareWeight: 20,
    maxDynamicLoadKg: 1000,
    standard: "Custom",
    description: "Pallet khusus 4 drum 200L (Ø58,5 cm) sesuai Panduan V5 Bagian 7B (20 pallet = 80 drum di 20' Dry).",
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
        slots: standardFloorPallets(containerType, pL, pW),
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
    const slots = standardFloorPallets(containerType, pL, pW);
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
        ...palletizedItems.map((item) =>
          standardFloorPallets(input.containerType, item.palletLength, item.palletWidth),
        ),
      )
    : 0;
  const floorPalletsOccupied = palletizedItems.reduce((sum, item) => {
    const rule = getPackagingPalletRule(item.packagingType);
    return sum + (rule.middlePalletInterval > 0 ? Math.ceil(item.palletCount / 2) : item.palletCount);
  }, 0);
  const byPallet = palletSlotsPerUnit > 0
    ? Math.ceil(floorPalletsOccupied / palletSlotsPerUnit)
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
  // Panduan Muatan Kontainer V5 Bagian 4.2 & Bagian 5:
  // EUR (120x80): 20'=11, 40'=25, 45'HC=27, 20'RF=10, 40'RF=23
  // ISO (120x100): 20'=9, 40'=22, 45'HC=24, 20'RF=9, 40'RF=20
  // Asia/Aus (110x110): 20'=10, 40'=20, 45'HC=24, 20'RF=8, 40'RF=20
  const maxDim = Math.max(palletLength, palletWidth);
  const minDim = Math.min(palletLength, palletWidth);
  if (Math.abs(maxDim - 120) <= 2 && Math.abs(minDim - 80) <= 2) {
    const map: Record<ContainerType, number> = { "20GP": 11, "40GP": 25, "40HC": 25, "45HC": 27, "20RF": 10, "40RF": 23 };
    return map[containerType] ?? 11;
  }
  if (Math.abs(maxDim - 120) <= 3 && Math.abs(minDim - 100) <= 3) {
    const map: Record<ContainerType, number> = { "20GP": 9, "40GP": 22, "40HC": 22, "45HC": 24, "20RF": 9, "40RF": 20 };
    return map[containerType] ?? 9;
  }
  if (Math.abs(maxDim - 110) <= 2 && Math.abs(minDim - 110) <= 2) {
    const map: Record<ContainerType, number> = { "20GP": 10, "40GP": 20, "40HC": 20, "45HC": 24, "20RF": 8, "40RF": 20 };
    return map[containerType] ?? 10;
  }
  if (Math.abs(maxDim - 117) <= 2 && Math.abs(minDim - 117) <= 2) {
    const map: Record<ContainerType, number> = { "20GP": 10, "40GP": 20, "40HC": 20, "45HC": 22, "20RF": 8, "40RF": 18 };
    return map[containerType] ?? 10;
  }
  return Math.max(1, palletSlotsPerContainer(spec, palletLength, palletWidth));
}

function calcMixedFloorPerLayer(
  P: number,
  L: number,
  p: number,
  l: number,
): { perLayer: number; rotated: boolean; cols: number; rows: number } {
  const n1Cols = Math.floor(P / p);
  const n1Rows = Math.floor(L / l);
  const n1 = n1Cols * n1Rows;

  const n2Cols = Math.floor(P / l);
  const n2Rows = Math.floor(L / p);
  const n2 = n2Cols * n2Rows;

  let best = n2 > n1
    ? { perLayer: n2, rotated: true, cols: n2Cols, rows: n2Rows }
    : { perLayer: n1, rotated: false, cols: n1Cols, rows: n1Rows };

  // Panduan V5 4.1: Campuran per lapis MAX [a * FLOOR(P/p) + b * FLOOR(P/l)] dengan a*l + b*p <= L
  const maxA = Math.floor(L / l);
  for (let a = 0; a <= maxA; a += 1) {
    const b = Math.floor((L - a * l) / p);
    const total = a * n1Cols + b * n2Cols;
    if (total > best.perLayer) {
      best = { perLayer: total, rotated: b * n2Cols > a * n1Cols, cols: a > 0 ? n1Cols : n2Cols, rows: a + b };
    }
  }
  // Uji juga pemotongan sepanjang P: a*p + b*l <= P
  const maxAP = Math.floor(P / p);
  for (let a = 0; a <= maxAP; a += 1) {
    const b = Math.floor((P - a * p) / l);
    const total = a * n1Rows + b * n2Rows;
    if (total > best.perLayer) {
      best = { perLayer: total, rotated: b * n2Rows > a * n1Rows, cols: a + b, rows: a > 0 ? n1Rows : n2Rows };
    }
  }
  // Uji juga pemotongan 3-blok (L-cut): blok utama a×r + sisa panjang (P - a*u) + sisa lebar (L - r*v)
  const tryLCut = (u: number, v: number, isRot: boolean) => {
    const maxA = Math.floor(P / u);
    const maxR = Math.floor(L / v);
    for (let a = 1; a <= maxA; a += 1) {
      const remP = P - a * u;
      const tailCols = Math.floor(remP / v);
      const tailRows = Math.floor(L / u);
      const tailCount = tailCols * tailRows;
      for (let r = 1; r <= maxR; r += 1) {
        const remL = L - r * v;
        const sideCols = Math.floor((a * u) / v);
        const sideRows = Math.floor(remL / u);
        const total = a * r + tailCount + sideCols * sideRows;
        if (total > best.perLayer) {
          best = { perLayer: total, rotated: isRot, cols: a + tailCols, rows: r + sideRows };
        }
      }
    }
  };
  tryLCut(p, l, false);
  tryLCut(l, p, true);

  return best;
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
  return Math.max(
    1,
    evalOrientation(itemL, itemW),
    evalOrientation(itemW, itemL),
    calcMixedFloorPerLayer(palletL, palletW, itemL, itemW).perLayer,
  );
}

export interface FullContainerCapacity {
  rotated: boolean;
  layoutMode: "loose_box" | "sack_compressed" | "jumbo_bag" | "ibc_unit" | "palletized" | "cylinder_grid" | "cylinder_zigzag";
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
  dunnageKg: number;
  tareKg: number;
  vgmKg: number;
  effectiveHeightCm: number;
  cogToleranceLCm: number;
  cogToleranceWCm: number;
  grossCargoPlusPalletKg: number;
  usedVolumeCbm: number;
  palletCount: number;
  limitingFactor: "weight" | "space" | "balanced";
  statusLabel: string;
  isTheoreticalTight: boolean;
  tightClearanceNote?: string;
}

export interface FullContainerOptions {
  maxPayloadOverrideKg?: number;
  fieldCorrectionPct?: number; // 0..15% koreksi lapangan (default 5% di UI)
  cylinderMethod?: "auto" | "forklift_grid" | "manual_zigzag";
  dunnageKg?: number; // default 50 kg sesuai Panduan V6
  sackCompressionFactor?: number; // default 0.85 (1.0 jika sudah terkompresi)
  allowLayFlat?: boolean; // jika dus/karung boleh direbahkan (Panduan V6 11.2)
  allowIbcDoubleStack?: boolean; // IBC 2 tingkat bersyarat (Panduan V6 11.1)
}

/**
 * Menghitung kapasitas penuh maksimal (Muatan final = MIN(kapasitas ruang, kapasitas berat))
 * 100% mengikuti Panduan Susunan Muatan Kontainer & Rumus Perhitungan Ekspor V5:
 * - 4.1 Karton / peti (floor loading): N1, N2, campuran per lapis, dikali FLOOR(T_eff / t)
 * - 4.2 Muatan berpalet: Lapis = FLOOR((T_eff - tinggi palet) / t) × dus per lapis × jumlah palet
 * - 4.3 Drum / tong / roll berdiri: MAX(lurus, sarang lebah) × FLOOR(T_eff / H)
 * - 4.4 Karung (tinggi terkompresi = tinggi awal × k) & Jumbo bag (MIN slot × tingkat, payload - dunnage)
 * - 4.5 IBC 1.000L: slot lantai × FLOOR(T_eff / H)
 * - 3B Batas berat: FLOOR((Payload - palet - dunnage) / berat unit) & VGM (SOLAS Metode 2)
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
  const dunnageKg = Math.max(0, opts.dunnageKg ?? 50);
  const fieldCorrectionPct = Math.min(20, Math.max(0, opts.fieldCorrectionPct ?? 0));
  const cylinderMethod = opts.cylinderMethod ?? "auto";
  const tEff = spec.effectiveHeightCm;

  const isCylinder =
    pkgLower.includes("drum") ||
    pkgLower.includes("pail") ||
    pkgLower.includes("roll") ||
    pkgLower.includes("gulung");
  const isJumboBag = pkgLower.includes("jumbo") || pkgLower.includes("fibc");
  const isIbc = !isJumboBag && pkgLower.includes("ibc");
  const isFlexibleSack =
    !isJumboBag &&
    (pkgLower.includes("karung") ||
      pkgLower.includes("goni") ||
      pkgLower.includes("sack") ||
      pkgLower.includes("bale") ||
      pkgLower.includes("bal "));

  const usePallet = Boolean(item.palletEnabled && !rule.integratedPallet && !isJumboBag && !isIbc);

  // Orientasi terbaik untuk visualisasi grid 3D
  const floorBest = calcMixedFloorPerLayer(spec.innerL, spec.innerW, iL, iW);
  const useRotated = floorBest.rotated;
  const cols = Math.max(1, floorBest.cols);
  const rows = Math.max(1, floorBest.rows);
  const effL = useRotated ? iW : iL;
  const effW = useRotated ? iL : iW;

  let layoutMode: FullContainerCapacity["layoutMode"] = "loose_box";
  let formulaLabel = "Karton / Peti Floor Loading (Panduan V5 4.1)";
  let layers = Math.max(1, Math.floor(tEff / iH));
  let packagesPerLayer = Math.max(1, floorBest.perLayer);
  let maxPackagesBySpace = packagesPerLayer * layers;
  let palletCount = 0;
  let totalPalletWeightKg = 0;

  if (isIbc) {
    // 4.5 & V6 11.1 IBC 1.000 L: 1 tingkat default, atau 2 tingkat bersyarat jika allowIbcDoubleStack
    layoutMode = "ibc_unit";
    const slotLantai = standardFloorPallets(containerType, iL, iW);
    layers = opts.allowIbcDoubleStack ? Math.max(1, Math.floor(tEff / iH)) : 1;
    packagesPerLayer = slotLantai;
    maxPackagesBySpace = slotLantai * layers;
    formulaLabel = `IBC Tank (${slotLantai} slot lantai × ${layers} tingkat${opts.allowIbcDoubleStack ? ", 2 tingkat bersyarat" : ""})`;
  } else if (isJumboBag) {
    // 4.4 Jumbo Bag: MIN(slot lantai × tingkat, FLOOR((payload - dunnage) / berat per bag))
    layoutMode = "jumbo_bag";
    const slotLantai = standardFloorPallets(containerType, iL, iW);
    layers = Math.max(1, Math.floor(tEff / iH));
    packagesPerLayer = slotLantai;
    maxPackagesBySpace = slotLantai * layers;
    formulaLabel = `Jumbo Bag / FIBC (${slotLantai} slot lantai × ${layers} tingkat)`;
  } else if (usePallet) {
    // 4.2 Muatan Berpalet (Panduan V5 4.2 & 7)
    layoutMode = "palletized";
    const pL = Math.max(40, item.palletLength || 120);
    const pW = Math.max(40, item.palletWidth || 100);
    const pH = Math.max(5, item.palletHeight || 15);
    const pWeight = Math.max(0, item.palletWeight || 20);
    const floorPallets = standardFloorPallets(containerType, pL, pW);
    const interval = rule.middlePalletInterval;
    const perPalletLayer = rule.onePackagePerPallet ? 1 : calcPackagesPerPalletLayer(pL, pW, iL, iW);

    if (interval > 0) {
      const plywoodPemisahCm = 2;
      layers = Math.max(1, Math.floor((tEff - plywoodPemisahCm) / (iH + pH)));
      const tiers = layers > 1 ? Math.ceil(layers / interval) : 1;
      palletCount = floorPallets * tiers;
      maxPackagesBySpace = floorPallets * perPalletLayer * layers;
    } else {
      const hBarang = Math.max(1, Math.min(tEff, spec.doorHeightCm) - pH);
      layers = rule.onePackagePerPallet ? 1 : Math.max(1, Math.floor(hBarang / iH));
      palletCount = floorPallets;
      maxPackagesBySpace = floorPallets * perPalletLayer * layers;
    }
    packagesPerLayer = floorPallets * perPalletLayer;
    totalPalletWeightKg = palletCount * pWeight;
    formulaLabel = `Muatan Berpalet (${floorPallets} palet × ${perPalletLayer}/lapis × ${layers} lapis)`;
  } else if (isFlexibleSack) {
    // 4.4 Karung: Tinggi terkompresi = tinggi awal × k (asumsi awal 0.85, atau 1.0 jika sudah terkompresi)
    layoutMode = "sack_compressed";
    const isAlreadyCompressed = pkgLower.includes("terkompresi") || pkgLower.includes("pressed");
    const k = isAlreadyCompressed ? 1.0 : Math.min(1.0, Math.max(0.5, opts.sackCompressionFactor ?? 0.85));
    const tinggiTerkompresi = Math.max(1, iH * k);
    layers = Math.max(1, Math.floor(tEff / tinggiTerkompresi));
    packagesPerLayer = Math.max(1, floorBest.perLayer);
    maxPackagesBySpace = packagesPerLayer * layers;
    if (opts.allowLayFlat) {
      const alt1 = calcMixedFloorPerLayer(spec.innerL, spec.innerW, iL, tinggiTerkompresi).perLayer * Math.max(1, Math.floor(tEff / iW));
      const alt2 = calcMixedFloorPerLayer(spec.innerL, spec.innerW, iW, tinggiTerkompresi).perLayer * Math.max(1, Math.floor(tEff / iL));
      maxPackagesBySpace = Math.max(maxPackagesBySpace, alt1, alt2);
    }
    formulaLabel = `Karung (${packagesPerLayer}/lapis × ${layers} lapis, tinggi ${tinggiTerkompresi.toFixed(1)} cm)`;
  } else if (isCylinder) {
    // 4.3 & V6 Bab 12: Drum / tong berdiri — uji Lurus & Sarang Lebah DUA ARAH
    const d = Math.max(1, Math.min(iL, iW));
    const gridCols = Math.floor(spec.innerL / d);
    const gridRows = Math.floor(spec.innerW / d);
    const gridLayers = Math.max(1, Math.floor(tEff / iH));
    const nGrid = gridCols * gridRows * gridLayers;

    const n1 = Math.floor(spec.innerW / d);
    const b1 = Math.max(1, 1 + Math.floor((spec.innerL - d) / (0.866 * d)));
    const zig1 = spec.innerW >= (n1 + 0.5) * d ? b1 * n1 : b1 * n1 - Math.floor(b1 / 2);

    const n2 = Math.floor(spec.innerL / d);
    const b2 = Math.max(1, 1 + Math.floor((spec.innerW - d) / (0.866 * d)));
    const zig2 = spec.innerL >= (n2 + 0.5) * d ? b2 * n2 : b2 * n2 - Math.floor(b2 / 2);

    const zigPerLayer = Math.max(zig1, zig2);
    const nZig = zigPerLayer * gridLayers;

    layers = gridLayers;
    const allowZigZag = cylinderMethod === "manual_zigzag" || (cylinderMethod === "auto" && nZig > nGrid);
    if (allowZigZag && nZig > nGrid) {
      layoutMode = "cylinder_zigzag";
      packagesPerLayer = zigPerLayer;
      maxPackagesBySpace = nZig;
      formulaLabel = `Silinder Sarang Lebah (${zigPerLayer}/lapis × ${gridLayers} lapis; Lurus=${nGrid})`;
    } else {
      layoutMode = "cylinder_grid";
      packagesPerLayer = gridCols * gridRows;
      maxPackagesBySpace = nGrid;
      formulaLabel = `Silinder Lurus (${gridCols}×${gridRows}×${gridLayers} lapis)`;
    }
  } else {
    // 4.1 Karton / peti (floor loading)
    layoutMode = "loose_box";
    layers = Math.max(1, Math.floor(tEff / iH));
    packagesPerLayer = Math.max(1, floorBest.perLayer);
    maxPackagesBySpace = Math.max(1, packagesPerLayer * layers);
    if (opts.allowLayFlat) {
      const orientations: Array<[number, number, number]> = [
        [iL, iW, iH],
        [iL, iH, iW],
        [iW, iH, iL],
      ];
      for (const [aL, aW, aH] of orientations) {
        const basePerLayer = calcMixedFloorPerLayer(spec.innerL, spec.innerW, aL, aW).perLayer;
        const maxBaseLayers = Math.floor(tEff / aH);
        if (maxBaseLayers <= 0 || basePerLayer <= 0) continue;
        maxPackagesBySpace = Math.max(maxPackagesBySpace, basePerLayer * maxBaseLayers);
        for (let k = 1; k <= maxBaseLayers; k += 1) {
          const remH = tEff - k * aH;
          for (const [bL, bW, bH] of orientations) {
            const topLayers = Math.floor(remH / bH);
            if (topLayers <= 0) continue;
            const topPerLayer = calcMixedFloorPerLayer(spec.innerL, spec.innerW, bL, bW).perLayer;
            maxPackagesBySpace = Math.max(
              maxPackagesBySpace,
              basePerLayer * k + topPerLayer * topLayers,
            );
          }
        }
      }
    }
    formulaLabel = `Karton Floor Loading (${packagesPerLayer}/lapis × ${layers} lapis${useRotated ? ", rotasi" : ""})`;
  }

  // 3B. Batas berat: FLOOR((Batas payload − berat palet − dunnage) / berat kotor per unit)
  const availableCargoWeightKg = Math.max(0, maxPayloadKg - totalPalletWeightKg - dunnageKg);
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
  const grossCargoPlusPalletKg = maxWeightKg + totalPalletWeightKg + dunnageKg;
  const vgmKg = grossCargoPlusPalletKg + spec.tareKg;
  const usedVolumeCbm = ((iL * iW * iH) / 1_000_000) * maxPackages;
  const safeFieldPackages =
    fieldCorrectionPct > 0 ? Math.max(1, Math.floor(maxPackages * (1 - fieldCorrectionPct / 100))) : maxPackages;
  const safeFieldWeightKg = safeFieldPackages * iWeight;

  const usedWidthEst = usePallet
    ? Math.min(spec.innerW, Math.floor(spec.innerW / Math.min(item.palletLength || 120, item.palletWidth || 100)) * Math.min(item.palletLength || 120, item.palletWidth || 100))
    : isCylinder
      ? Math.floor(spec.innerW / Math.max(1, Math.min(iL, iW))) * Math.max(1, Math.min(iL, iW))
      : Math.min(spec.innerW, rows * effW);
  const widthClearance = spec.innerW - usedWidthEst;
  const isTheoreticalTight =
    (widthClearance >= 0 && widthClearance < 2.0) ||
    (usePallet && Math.abs((item.palletLength || 0) - 117) <= 1 && Math.abs((item.palletWidth || 0) - 117) <= 1 && spec.innerW <= 236);
  const tightClearanceNote = isTheoreticalTight
    ? `Teoretis: celah lebar sangat sempit (±${widthClearance.toFixed(1)} cm), wajib ukur aktual sebelum stuffing`
    : undefined;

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
    dunnageKg,
    tareKg: spec.tareKg,
    vgmKg,
    effectiveHeightCm: tEff,
    cogToleranceLCm: spec.cogToleranceLCm,
    cogToleranceWCm: spec.cogToleranceWCm,
    grossCargoPlusPalletKg,
    usedVolumeCbm,
    palletCount,
    limitingFactor,
    statusLabel,
    isTheoreticalTight,
    tightClearanceNote,
  };
}

export interface ContainerV6SummaryRow {
  containerType: ContainerType;
  containerName: string;
  looseMax: number;
  looseLimiting: "weight" | "space" | "balanced";
  looseVgmKg: number;
  palletMax: number;
  palletLabel: string;
  palletCount: number;
  palletLimiting: "weight" | "space" | "balanced";
  palletVgmKg: number;
  bestMax: number;
  bestMethod: string;
  bestLimiting: "weight" | "space" | "balanced";
  bestVgmKg: number;
  isTheoreticalTight: boolean;
}

const MIXED_DRUM_PALLET_PLANS: Record<ContainerType, { p120x120: number; p120x80: number }> = {
  "20GP": { p120x120: 4, p120x80: 5 },
  "40GP": { p120x120: 10, p120x80: 10 },
  "40HC": { p120x120: 10, p120x80: 10 },
  "45HC": { p120x120: 11, p120x80: 11 },
  "20RF": { p120x120: 4, p120x80: 4 },
  "40RF": { p120x120: 9, p120x80: 9 },
};

/**
 * Panduan Muatan Kontainer V6 Bab 11:
 * Hitung keenam kontainer sekaligus (20' Dry, 40' Dry, 40' HC, 45' HC, 20' RF, 40' RF)
 * dengan menguji tanpa palet, palet EUR/ISO/117×117, dan campuran palet standar.
 */
export interface MixedPalletSlot {
  x: number;
  z: number;
  pL: number;
  pW: number;
  perPalletLayer: number;
}

export interface MixedStandardPalletPlan {
  pallets: MixedPalletSlot[];
  totalPerLayer: number;
  palletCountPerFloor: number;
  countsBySize: { p120x120: number; p120x100: number; p120x80: number };
  label: string;
}

/**
 * Mencari susunan campuran palet standar ekspor (120×120, 120×100, 120×80)
 * dalam satu lantai kontainer untuk memaksimalkan total unit muatan.
 */
export function solveMixedStandardPalletFloor(
  innerL: number,
  innerW: number,
  itemL: number,
  itemW: number,
  includeExtraStandardPallets = false,
): MixedStandardPalletPlan {
  const safeL = Math.max(1, itemL);
  const safeW = Math.max(1, itemW);
  const L_int = Math.floor(innerL + 0.01);
  const tiles: Array<{ pL: number; pW: number; type: "120x120" | "120x100" | "120x80" | "110x110" | "80x60"; cap: number }> = [
    { pL: 120, pW: 120, type: "120x120", cap: calcPackagesPerPalletLayer(120, 120, safeL, safeW) },
    { pL: 120, pW: 100, type: "120x100", cap: calcPackagesPerPalletLayer(120, 100, safeL, safeW) },
    { pL: 100, pW: 120, type: "120x100", cap: calcPackagesPerPalletLayer(100, 120, safeL, safeW) },
    { pL: 120, pW: 80, type: "120x80", cap: calcPackagesPerPalletLayer(120, 80, safeL, safeW) },
    { pL: 80, pW: 120, type: "120x80", cap: calcPackagesPerPalletLayer(80, 120, safeL, safeW) },
  ];
  if (includeExtraStandardPallets) {
    tiles.push(
      { pL: 110, pW: 110, type: "110x110", cap: calcPackagesPerPalletLayer(110, 110, safeL, safeW) },
      { pL: 80, pW: 60, type: "80x60", cap: calcPackagesPerPalletLayer(80, 60, safeL, safeW) },
      { pL: 60, pW: 80, type: "80x60", cap: calcPackagesPerPalletLayer(60, 80, safeL, safeW) },
    );
  }

  const solveStrip = (wStrip: number) => {
    const allowed = tiles.filter((t) => t.pW <= wStrip + 0.01 && t.cap > 0);
    const items = new Int32Array(L_int + 1);
    const pals = new Int32Array(L_int + 1);
    const choice = new Int8Array(L_int + 1).fill(-1);
    for (let x = 1; x <= L_int; x += 1) {
      items[x] = items[x - 1];
      pals[x] = pals[x - 1];
      for (let ti = 0; ti < allowed.length; ti += 1) {
        const t = allowed[ti];
        if (x < t.pL) continue;
        const candItems = items[x - t.pL] + t.cap;
        const candPals = pals[x - t.pL] + 1;
        if (candItems > items[x] || (candItems === items[x] && candPals < pals[x])) {
          items[x] = candItems;
          pals[x] = candPals;
          choice[x] = ti;
        }
      }
    }
    const picked: Array<{ xStart: number; tile: (typeof tiles)[number] }> = [];
    let cur = L_int;
    while (cur > 0) {
      const ci = choice[cur];
      if (ci < 0) {
        cur -= 1;
      } else {
        const t = allowed[ci];
        picked.push({ xStart: cur - t.pL, tile: t });
        cur -= t.pL;
      }
    }
    picked.reverse();
    return { totalItems: items[L_int], picked };
  };

  const widthPairs: Array<[number, number]> = includeExtraStandardPallets
    ? [
        [120, Math.max(0, innerW - 120)],
        [110, Math.max(0, innerW - 110)],
        [100, Math.max(0, innerW - 100)],
        [120, 100],
        [120, 80],
        [100, 100],
        [100, 80],
        [80, 80],
        [120, 0],
        [100, 0],
        [80, 0],
      ]
    : [
        [120, 100],
        [120, 80],
        [100, 100],
        [100, 80],
        [80, 80],
        [120, 0],
        [100, 0],
        [80, 0],
      ];

  let best: MixedStandardPalletPlan = {
    pallets: [],
    totalPerLayer: 0,
    palletCountPerFloor: 0,
    countsBySize: { p120x120: 0, p120x100: 0, p120x80: 0 },
    label: "Campur palet standar",
  };

  for (const [wA, wB] of widthPairs) {
    if (wA + wB > innerW + 0.01) continue;
    const stripA = solveStrip(wA);
    const stripB = wB > 0 ? solveStrip(wB) : { totalItems: 0, picked: [] };
    const total = stripA.totalItems + stripB.totalItems;
    const totalPals = stripA.picked.length + stripB.picked.length;
    if (total > best.totalPerLayer || (total === best.totalPerLayer && totalPals < best.palletCountPerFloor)) {
      const pallets: MixedPalletSlot[] = [];
      const counts = { p120x120: 0, p120x100: 0, p120x80: 0, p110x110: 0, p80x60: 0 };
      const zA = -innerW / 2 + wA / 2;
      for (const p of stripA.picked) {
        pallets.push({
          x: -innerL / 2 + p.xStart + p.tile.pL / 2,
          z: zA,
          pL: p.tile.pL,
          pW: p.tile.pW,
          perPalletLayer: p.tile.cap,
        });
        if (p.tile.type === "120x120") counts.p120x120 += 1;
        else if (p.tile.type === "120x100") counts.p120x100 += 1;
        else if (p.tile.type === "120x80") counts.p120x80 += 1;
        else if (p.tile.type === "110x110") counts.p110x110 += 1;
        else counts.p80x60 += 1;
      }
      if (wB > 0) {
        const zB = -innerW / 2 + wA + Math.min(wB, 110) / 2;
        for (const p of stripB.picked) {
          pallets.push({
            x: -innerL / 2 + p.xStart + p.tile.pL / 2,
            z: zB,
            pL: p.tile.pL,
            pW: p.tile.pW,
            perPalletLayer: p.tile.cap,
          });
          if (p.tile.type === "120x120") counts.p120x120 += 1;
          else if (p.tile.type === "120x100") counts.p120x100 += 1;
          else if (p.tile.type === "120x80") counts.p120x80 += 1;
          else if (p.tile.type === "110x110") counts.p110x110 += 1;
          else counts.p80x60 += 1;
        }
      }
      const parts: string[] = [];
      if (counts.p120x120 > 0) parts.push(`${counts.p120x120}×(120×120)`);
      if (counts.p120x100 > 0) parts.push(`${counts.p120x100}×(120×100)`);
      if (counts.p120x80 > 0) parts.push(`${counts.p120x80}×(120×80)`);
      if (counts.p110x110 > 0) parts.push(`${counts.p110x110}×(110×110)`);
      if (counts.p80x60 > 0) parts.push(`${counts.p80x60}×(80×60)`);
      best = {
        pallets,
        totalPerLayer: total,
        palletCountPerFloor: pallets.length,
        countsBySize: { p120x120: counts.p120x120, p120x100: counts.p120x100, p120x80: counts.p120x80 },
        label: `Campur ${parts.join(" + ")}`,
      };
    }
  }
  return best;
}

export function evaluateAllContainersV6(
  item: Pick<
    LineItem,
    "packagingType" | "length" | "width" | "height" | "weight" | "palletEnabled" | "palletLength" | "palletWidth" | "palletHeight" | "palletWeight"
  >,
  options: FullContainerOptions = {},
): ContainerV6SummaryRow[] {
  const types: ContainerType[] = ["20GP", "40GP", "40HC", "45HC", "20RF", "40RF"];
  const dunnageKg = Math.max(0, options.dunnageKg ?? 50);
  const pkgLower = (item.packagingType || "").toLowerCase();
  const isDrum = pkgLower.includes("drum");
  const isIbcOrJumbo = pkgLower.includes("ibc") || pkgLower.includes("jumbo") || pkgLower.includes("fibc");

  return types.map((ct) => {
    const spec = containerSpecs[ct];
    const loose = calculateFullContainerCapacity(ct, { ...item, palletEnabled: false }, options);

    let bestPallet = calculateFullContainerCapacity(
      ct,
      { ...item, palletEnabled: true, palletLength: 120, palletWidth: 80, palletHeight: 15, palletWeight: 20 },
      options,
    );
    let bestPalletLabel = `EUR 120×80 (${bestPallet.palletCount} palet)`;

    if (!isIbcOrJumbo) {
      const candidates: Array<{ pL: number; pW: number; label: string }> = [
        { pL: 120, pW: 100, label: "ISO 120×100" },
        { pL: 110, pW: 110, label: "Asia 110×110" },
        { pL: 117, pW: 117, label: "Palet 117×117" },
      ];
      for (const c of candidates) {
        const cap = calculateFullContainerCapacity(
          ct,
          { ...item, palletEnabled: true, palletLength: c.pL, palletWidth: c.pW, palletHeight: 15, palletWeight: 20 },
          options,
        );
        if (cap.maxPackages > bestPallet.maxPackages) {
          bestPallet = cap;
          bestPalletLabel = `${c.label} (${cap.palletCount} palet)`;
        }
      }

      // Uji campuran palet standar ekspor (120×120, 120×100, 120×80) sesuai Pelengkap Panduan V6
      const maxPayload = options.maxPayloadOverrideKg && options.maxPayloadOverrideKg > 0 ? options.maxPayloadOverrideKg : spec.weight;
      const itemOrientations: Array<[number, number, number]> =
        options.allowLayFlat && !isDrum
          ? [
              [item.length, item.width, item.height],
              [item.length, item.height, item.width],
              [item.width, item.height, item.length],
            ]
          : [[item.length, item.width, item.height]];

      for (const [oL, oW, oH] of itemOrientations) {
        const mixed = solveMixedStandardPalletFloor(spec.innerL, spec.innerW, oL, oW);
        if (mixed.pallets.length === 0) continue;
        const tiers = isDrum ? Math.max(1, Math.floor(spec.effectiveHeightCm / (oH + 15))) : 1;
        const layersPerTier = isDrum ? 1 : Math.max(1, Math.floor((spec.effectiveHeightCm - 15) / oH));
        const palletCaps: number[] = [];
        for (let t = 0; t < tiers; t += 1) {
          for (const p of mixed.pallets) {
            palletCaps.push(p.perPalletLayer * layersPerTier);
          }
        }
        palletCaps.sort((a, b) => b - a);
        const spaceMax = palletCaps.reduce((s, c) => s + c, 0);
        let bestWithMixed = 0;
        let usedPallets = palletCaps.length;
        let cumCap = 0;
        for (let p = 1; p <= palletCaps.length; p += 1) {
          cumCap += palletCaps[p - 1];
          const wMax = Math.floor(Math.max(0, maxPayload - p * 20 - dunnageKg) / Math.max(0.1, item.weight || 1));
          const fit = Math.min(cumCap, wMax);
          if (fit > bestWithMixed) {
            bestWithMixed = fit;
            usedPallets = p;
          }
        }
        if (bestWithMixed > bestPallet.maxPackages) {
          const mixWeight = bestWithMixed * (item.weight || 1);
          bestPallet = {
            ...bestPallet,
            maxPackagesBySpace: spaceMax,
            maxPackagesByWeight: Math.floor(Math.max(0, maxPayload - usedPallets * 20 - dunnageKg) / Math.max(0.1, item.weight || 1)),
            maxPackages: bestWithMixed,
            palletCount: usedPallets,
            limitingFactor: bestWithMixed < spaceMax ? "weight" : "space",
            vgmKg: mixWeight + usedPallets * 20 + dunnageKg + spec.tareKg,
            isTheoreticalTight: false,
          };
          bestPalletLabel = `${mixed.label} (${usedPallets} palet)`;
        }
      }
    }

    const useLoose = loose.maxPackages >= bestPallet.maxPackages;
    return {
      containerType: ct,
      containerName: spec.name,
      looseMax: loose.maxPackages,
      looseLimiting: loose.limitingFactor,
      looseVgmKg: loose.vgmKg,
      palletMax: isIbcOrJumbo ? loose.maxPackages : bestPallet.maxPackages,
      palletLabel: isIbcOrJumbo ? "Terpadu / Tanpa palet" : bestPalletLabel,
      palletCount: isIbcOrJumbo ? 0 : bestPallet.palletCount,
      palletLimiting: isIbcOrJumbo ? loose.limitingFactor : bestPallet.limitingFactor,
      palletVgmKg: isIbcOrJumbo ? loose.vgmKg : bestPallet.vgmKg,
      bestMax: useLoose ? loose.maxPackages : bestPallet.maxPackages,
      bestMethod: useLoose ? "Tanpa palet" : bestPalletLabel,
      bestLimiting: useLoose ? loose.limitingFactor : bestPallet.limitingFactor,
      bestVgmKg: useLoose ? loose.vgmKg : bestPallet.vgmKg,
      isTheoreticalTight: useLoose ? loose.isTheoreticalTight : bestPallet.isTheoreticalTight,
    };
  });
}
