import type { ContainerCalc, LineItem, Shipment } from "./shipment";

export const containerSpecs = {
  "20GP": { name: "20' General Purpose", innerL: 589, innerW: 235, innerH: 239, volume: 33.2, weight: 28200 },
  "40GP": { name: "40' General Purpose", innerL: 1203, innerW: 235, innerH: 239, volume: 67.7, weight: 26600 },
  "40HC": { name: "40' High Cube", innerL: 1203, innerW: 235, innerH: 269, volume: 76.4, weight: 26600 },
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
    name: "Pallet ISO Standar (120 x 100 cm)",
    uncefactCode: "PX",
    length: 120,
    width: 100,
    height: 15,
    tareWeight: 22,
    maxDynamicLoadKg: 1500,
    standard: "ISO",
    description: "Pallet standar internasional dominan untuk kontainer ekspor laut ke Amerika & Asia.",
  },
  {
    id: "pallet-epal-120x80",
    name: "Euro Pallet EPAL 1 (120 x 80 cm)",
    uncefactCode: "PX",
    length: 120,
    width: 80,
    height: 14.4,
    tareWeight: 20,
    maxDynamicLoadKg: 1500,
    standard: "EPAL",
    description: "Pallet resmi standar Eropa (EPAL), wajib untuk rantai pasok ritel Uni Eropa.",
  },
  {
    id: "pallet-asia-110x110",
    name: "Pallet Standar Asia / JIS (110 x 110 cm)",
    uncefactCode: "PX",
    length: 110,
    width: 110,
    height: 15,
    tareWeight: 19,
    maxDynamicLoadKg: 1400,
    standard: "JIS/Asia",
    description: "Pallet bujur sangkar optimal untuk rute Jepang, Korea Selatan, dan ASEAN.",
  },
];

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
  item: Pick<LineItem, "quantity" | "quantityUnit" | "weight" | "length" | "width" | "height" | "palletLength" | "palletWidth" | "palletHeight" | "palletWeight">,
  containerType: ContainerType,
  preferredPresetId?: string,
): RecommendedPalletConfig {
  const spec = containerSpecs[containerType] || containerSpecs["20GP"];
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
    const normal = Math.floor(pL / iL) * Math.floor(pW / iW);
    const rotated = Math.floor(pL / iW) * Math.floor(pW / iL);
    const packagesPerLayer = Math.max(1, normal, rotated);
    const layersByHeight = Math.max(1, Math.floor(Math.max(1, spec.innerH - pH) / iH));
    const maxByWeight = Math.max(1, Math.floor(maxLoadKg / iWeight));
    const packagesPerPallet = Math.max(1, Math.min(packagesPerLayer * layersByHeight, maxByWeight));
    const layersPerPallet = Math.max(1, Math.ceil(packagesPerPallet / packagesPerLayer));
    const palletCount = Math.max(1, Math.ceil(totalPackages / packagesPerPallet));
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

  // Jika kemasan lebih besar dari pallet standar (misal crate besar), sesuaikan agar pallet menopang kemasan
  const pL = Math.max(chosen.length, Math.min(spec.innerL, iL));
  const pW = Math.max(chosen.width, Math.min(spec.innerW, iW));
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

export type ContainerInput = Pick<Shipment, "containerType" | "cartonLength" | "cartonWidth" | "cartonHeight" | "cartonWeight" | "cartonQty"> & {
  lineItems: LineItem[];
};

/**
 * Estimasi muatan: volume produk/pallet, berat net/gross/pallet, dan jumlah kontainer.
 * Shrinkage hanya mengurangi net weight; gross weight tidak berkurang.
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
      const shrinkage = Math.min(100, Math.max(0, item.shrinkageRate || 0)) / 100;
      const packages = packageCount(item);
      const productWeight = quantityKg(item);
      const productVolume = ((item.length * item.width * item.height) / 1_000_000) * packages;
      const palletVolume = item.palletEnabled ? ((item.palletLength * item.palletWidth * item.palletHeight) / 1_000_000) * item.palletCount : 0;
      const palletWeight = item.palletEnabled ? item.palletWeight * item.palletCount : 0;
      return {
        volume: stats.volume + productVolume + palletVolume,
        weight: stats.weight + productWeight + palletWeight,
        netWeight: stats.netWeight + productWeight * (1 - shrinkage),
        grossWeight: stats.grossWeight + productWeight + palletWeight,
        productVolume: stats.productVolume + productVolume,
        palletVolume: stats.palletVolume + palletVolume,
        palletWeight: stats.palletWeight + palletWeight,
        palletCount: stats.palletCount + (item.palletEnabled ? item.palletCount : 0),
        shrinkageLoss: stats.shrinkageLoss + productWeight * shrinkage,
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
