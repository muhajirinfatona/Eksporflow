import { describe, expect, it } from "vitest";
import {
  PACKAGING_PRESETS,
  PALLET_PRESETS,
  calculateContainer,
  calculateFullContainerCapacity,
  calculateStuffingOptimizationMatrix,
  containerSpecs,
  evaluateAllContainersV6,
  getPackagingPreset,
  getPackagingPalletRule,
  getPalletPreset,
  recommendPalletConfig,
  checkPalletCompliance,
  resolveUncefactCode,
  solveMixedStandardPalletFloor,
} from "./container";
import { initialShipment } from "./shipment";

describe("calculateContainer", () => {
  it("memisahkan volume produk dan pallet serta berat net/gross/pallet", () => {
    const calc = calculateContainer(initialShipment);
    // 40x30x25 cm = 0,03 m3 x 2.400 = 72 ; pallet 1,2x1x0,15 = 0,18 m3 x 60 = 10,8
    expect(calc.productVolume).toBeCloseTo(72, 6);
    expect(calc.palletVolume).toBeCloseTo(10.8, 6);
    expect(calc.totalVolume).toBeCloseTo(82.8, 6);
    expect(calc.palletCount).toBe(60);
    // 12 kg x 2.400 = 28.800 ; pallet 22 kg x 60 = 1.320
    expect(calc.palletWeight).toBe(1320);
    expect(calc.grossWeight).toBe(30120);
    expect(calc.totalWeight).toBe(30120);
  });

  it("memakai net weight eksplisit dan tidak mengurangi gross weight", () => {
    const calc = calculateContainer(initialShipment);
    expect(calc.shrinkageLoss).toBeCloseTo(3600, 6);
    expect(calc.netWeight).toBeCloseTo(25200, 6);
    expect(calc.grossWeight).toBe(30120);
  });

  it("jumlah kontainer mengikuti batas terbesar antara volume, berat, dan posisi pallet", () => {
    const calc = calculateContainer(initialShipment);
    expect(calc.byVolume).toBe(2); // 82,8 / 76,3
    expect(calc.byWeight).toBe(2); // 30.120 / 26.600
    // 40HC muat 22 pallet ISO 120x100 per lantai (susunan campur); 60 pallet perlu 3 unit.
    expect(calc.byPallet).toBe(3);
    expect(calc.palletSlotsPerContainer).toBe(22);
    expect(calc.packagesPerContainer).toBe(880); // 40 karton per pallet × 22 pallet
    expect(calc.packageCapacityByGeometry).toBe(2100);
    expect(calc.packageCapacityByWeight).toBe(2383);
    expect(calc.containers).toBe(3);
    expect(calc.volumeUtilization).toBeCloseTo((82.8 / (3 * 76.3)) * 100, 6);
    expect(calc.weightUtilization).toBeCloseTo((30120 / (3 * 28600)) * 100, 6);
  });

  it("pallet nonaktif tidak menambah volume maupun berat", () => {
    const item = { ...initialShipment.lineItems[0], palletEnabled: false };
    const calc = calculateContainer({ ...initialShipment, lineItems: [item] });
    expect(calc.palletVolume).toBe(0);
    expect(calc.palletWeight).toBe(0);
    expect(calc.palletCount).toBe(0);
    expect(calc.grossWeight).toBe(28800);
  });

  it("shrinkage tidak menjadi sumber net weight otomatis", () => {
    const { netWeightKg: _netWeightKg, grossWeightKg: _grossWeightKg, ...legacyItem } = initialShipment.lineItems[0];
    const item = { ...legacyItem, shrinkageRate: 250 };
    const calc = calculateContainer({ ...initialShipment, lineItems: [item] });
    expect(calc.shrinkageLoss).toBe(0);
    expect(calc.netWeight).toBe(28800);
    expect(calc.grossWeight).toBe(30120);
  });

  it("memakai data karton legacy jika line item kosong", () => {
    const calc = calculateContainer({ ...initialShipment, lineItems: [] });
    expect(calc.totalVolume).toBeCloseTo(72, 6);
    expect(calc.totalWeight).toBe(28800);
    expect(calc.byVolume).toBe(1);
    expect(calc.byWeight).toBe(2); // 28.800 kg > batas 26.600 kg per 40HC
    expect(calc.containers).toBe(2);
  });

  it("kontainer 20GP memerlukan lebih banyak unit dibanding 40HC", () => {
    const a = calculateContainer({ ...initialShipment, containerType: "20GP" });
    const b = calculateContainer({ ...initialShipment, containerType: "40HC" });
    expect(a.containers).toBeGreaterThan(b.containers);
  });

  it("menetapkan kode UN/CEFACT dan preset kemasan secara akurat", () => {
    const calc = calculateContainer(initialShipment);
    expect(calc.primaryPackagingType).toBe("Karton box");
    expect(calc.primaryUncefactCode).toBe("CT");
    expect(calc.isPayloadOverweight).toBe(false);
    expect(calc.maxPayloadRemainingKg).toBeGreaterThan(0);
  });
});

describe("resolveUncefactCode & Packaging Presets", () => {
  it("memetakan berbagai tipe kemasan komersial ke kode UN/CEFACT Rec 21", () => {
    expect(resolveUncefactCode("Karton box")).toBe("CT");
    expect(resolveUncefactCode("Corrugated Master Carton")).toBe("CT");
    expect(resolveUncefactCode("Drum Baja 200L")).toBe("DR");
    expect(resolveUncefactCode("Steel Drum")).toBe("DR");
    expect(resolveUncefactCode("Karung goni 50kg")).toBe("SA");
    expect(resolveUncefactCode("Woven Sack PP")).toBe("SA");
    expect(resolveUncefactCode("IBC Tank 1000L")).toBe("11A");
    expect(resolveUncefactCode("Crate Kayu ISPM-15")).toBe("CR");
    expect(resolveUncefactCode("Wooden Pallet")).toBe("PX");
    expect(resolveUncefactCode("Jerrycan 20L")).toBe("JY");
    expect(resolveUncefactCode("Unknown Custom")).toBe("PK");
  });

  it("memiliki preset standar industri yang valid", () => {
    expect(PACKAGING_PRESETS.length).toBeGreaterThanOrEqual(7);
    expect(PALLET_PRESETS.length).toBeGreaterThanOrEqual(3);

    const drum = getPackagingPreset("drum-steel-200l");
    expect(drum).toBeDefined();
    expect(drum?.uncefactCode).toBe("DR");
    expect(drum?.length).toBe(58.5);

    const pallet = getPalletPreset("pallet-iso-120x100");
    expect(pallet).toBeDefined();
    expect(pallet?.standard).toBe("ISO");
    expect(pallet?.tareWeight).toBe(22);
  });

  it("menghitung matriks stuffing optimization dengan benar", () => {
    // Drum 200L di 20GP: 590x235.2x239.5 cm (baseline carrier)
    const matrix = calculateStuffingOptimizationMatrix("20GP", {
      length: 58.5,
      width: 58.5,
      height: 88,
      weight: 220,
    });
    expect(matrix.piecesPerCol).toBe(10); // 589 / 58.5 = 10
    expect(matrix.piecesPerRow).toBe(4);  // 235 / 58.5 = 4
    expect(matrix.layersCount).toBe(2);   // 239 / 88 = 2
    expect(matrix.recommendedPieces).toBeLessThanOrEqual(80);
    expect(matrix.limitingFactor).toBeDefined();
  });

  it("merekomendasikan ukuran pallet dan jumlah pallet berdasarkan tumpukan produk", () => {
    const rec = recommendPalletConfig(
      {
        quantity: 18000,
        quantityUnit: "kg",
        weight: 50,
        length: 90,
        width: 60,
        height: 22,
        palletLength: 120,
        palletWidth: 100,
        palletHeight: 15,
        palletWeight: 22,
      },
      "20GP",
    );
    expect(rec.palletLength).toBeGreaterThanOrEqual(110);
    expect(rec.palletWidth).toBeGreaterThanOrEqual(80);
    expect(rec.packagesPerLayer).toBeGreaterThanOrEqual(2);
    expect(rec.packagesPerPallet).toBeGreaterThan(0);
    // 18.000 kg / 50 kg = 360 karung; jumlah pallet = ceil(360 / packagesPerPallet)
    expect(rec.palletCount).toBe(Math.ceil(360 / rec.packagesPerPallet));
  });

  it("menerapkan matriks aturan pallet per kemasan, batas pintu, dan cek overhang", () => {
    const karungRule = getPackagingPalletRule("Karung Goni 60kg");
    expect(karungRule.palletPlacement).toBe("bottom_only");
    expect(karungRule.allowMiddlePallet).toBe(false);

    const drumRule = getPackagingPalletRule("Drum Baja 200L");
    expect(drumRule.palletPlacement).toBe("bottom_and_middle");
    expect(drumRule.allowMiddlePallet).toBe(true);

    const crateRule = getPackagingPalletRule("Crate Kayu ISPM-15");
    expect(crateRule.integratedPallet).toBe(true);

    const jumboRule = getPackagingPalletRule("Jumbo Bag / FIBC 1.000kg");
    expect(jumboRule.onePackagePerPallet).toBe(true);

    const compliance = checkPalletCompliance(
      {
        packagingType: "Karton Box",
        length: 130,
        width: 110,
        height: 110,
        palletEnabled: true,
        palletLength: 120,
        palletWidth: 100,
        palletHeight: 15,
      },
      "20GP",
      2,
    );
    expect(compliance.hasOverhang).toBe(true);
    expect(compliance.exceedsDoorHeight).toBe(true);
    expect(compliance.maxDoorHeightCm).toBeCloseTo(229.2);
  });

  it("menghitung kapasitas FCL penuh 1 kontainer dengan orientasi paling optimal", () => {
    const fcl = calculateFullContainerCapacity("20GP", {
      packagingType: "Karung Goni 60kg ICO/ICCO (90x65x24 cm)",
      length: 90,
      width: 65,
      height: 24,
      weight: 60,
      palletEnabled: true,
      palletLength: 120,
      palletWidth: 100,
      palletHeight: 15,
      palletWeight: 22,
    });
    expect(fcl.maxPackages).toBeGreaterThan(0);
    expect(fcl.maxWeightKg).toBeLessThanOrEqual(28200);
    expect(fcl.palletCount).toBeGreaterThan(0);
  });

  it("sesuai Panduan Muatan Kontainer V5: Palletized, Karung Terkompresi 728, Drum 80, IBC 9, Jumbo Bag 28, dan VGM", () => {
    // 1. Karton 40x30x25 cm (15kg) di atas pallet 110x110x15 cm (20kg) di 20GP (24.000 kg)
    const cartonPallet = calculateFullContainerCapacity(
      "20GP",
      {
        packagingType: "Karton Box",
        length: 40,
        width: 30,
        height: 25,
        weight: 15,
        palletEnabled: true,
        palletLength: 110,
        palletWidth: 110,
        palletHeight: 15,
        palletWeight: 20,
      },
      24000,
    );
    expect(cartonPallet.palletCount).toBe(10);
    expect(cartonPallet.layers).toBe(8);
    expect(cartonPallet.maxPackagesBySpace).toBe(640);
    expect(cartonPallet.maxPackages).toBe(640);
    expect(cartonPallet.limitingFactor).toBe("space");

    // 2. Panduan V5 Bagian 4.1 & 4.4: Karung 60x40x15 (terkompresi), 25 kg di 20' Dry -> 51/lapis (9x1 + 14x3) × 14 lapis = 714 unit
    const karungV5 = calculateFullContainerCapacity("20GP", {
      packagingType: "Karung PP 25kg (terkompresi)",
      length: 60,
      width: 40,
      height: 15,
      weight: 25,
      palletEnabled: false,
      palletLength: 120,
      palletWidth: 100,
      palletHeight: 15,
      palletWeight: 20,
    });
    expect(karungV5.layoutMode).toBe("sack_compressed");
    expect(karungV5.maxPackagesBySpace).toBe(728);
    expect(karungV5.maxPackages).toBe(728);

    // 3. Panduan V5 Bagian 4.3 & 5: Drum 200L (D=58.5 cm, H=88 cm, 215 kg) di 20' Dry -> 80 drum (lurus 10x4x2)
    const drumLoose = calculateFullContainerCapacity("20GP", {
      packagingType: "Drum Baja 200L",
      length: 58.5,
      width: 58.5,
      height: 88,
      weight: 215,
      palletEnabled: false,
      palletLength: 120,
      palletWidth: 100,
      palletHeight: 15,
      palletWeight: 20,
    });
    expect(drumLoose.layoutMode).toBe("cylinder_grid");
    expect(drumLoose.maxPackages).toBe(80);

    // 4. Panduan V5 Bagian 4.5 & 5: IBC 120x100x116 (1.060 kg) di 20' Dry -> 9 unit (1 tingkat)
    const ibc20 = calculateFullContainerCapacity("20GP", {
      packagingType: "IBC Tank 1000L",
      length: 120,
      width: 100,
      height: 116,
      weight: 1060,
      palletEnabled: false,
      palletLength: 120,
      palletWidth: 100,
      palletHeight: 15,
      palletWeight: 20,
    });
    expect(ibc20.layoutMode).toBe("ibc_unit");
    expect(ibc20.maxPackages).toBe(9);

    // 5. Panduan V5 Bagian 4.4 & 10: Jumbo bag 100x100x110 (1.000 kg) di 40' HC -> maks. 28 bag (dibatasi berat)
    const jumbo40HC = calculateFullContainerCapacity("40HC", {
      packagingType: "Jumbo Bag / FIBC 1.000kg",
      length: 100,
      width: 100,
      height: 110,
      weight: 1000,
      palletEnabled: false,
      palletLength: 120,
      palletWidth: 100,
      palletHeight: 15,
      palletWeight: 20,
    });
    expect(jumbo40HC.layoutMode).toBe("jumbo_bag");
    expect(jumbo40HC.maxPackages).toBe(28);
    expect(jumbo40HC.limitingFactor).toBe("weight");

    // 6. VGM (SOLAS Metode 2): berat muatan + palet + dunnage (50 kg) + tara (2.350 kg)
    expect(drumLoose.dunnageKg).toBe(50);
    expect(drumLoose.tareKg).toBe(2350);
    expect(drumLoose.vgmKg).toBe(80 * 215 + 50 + 2350);

    // 7. Briket Arang Karton Loose 35x25x20 cm (10kg) di 40HC (26.500 kg, dunnage 0) -> Weight-Out 2.650
    const briket40HC = calculateFullContainerCapacity(
      "40HC",
      {
        packagingType: "Karton Box",
        length: 35,
        width: 25,
        height: 20,
        weight: 10,
        palletEnabled: false,
        palletLength: 120,
        palletWidth: 100,
        palletHeight: 15,
        palletWeight: 22,
      },
      { maxPayloadOverrideKg: 26500, dunnageKg: 0 },
    );
    expect(briket40HC.maxPackagesByWeight).toBe(2650);
    expect(briket40HC.maxPackages).toBe(2650);
    expect(briket40HC.limitingFactor).toBe("weight");
  });

  it("sesuai Panduan Muatan Kontainer V6 Bab 11 & 12: sarang lebah 2 arah Reefer (68/137), IBC 2 tingkat (26), dan 6 kontainer sekaligus", () => {
    const drum20RF = calculateFullContainerCapacity("20RF", {
      packagingType: "Drum Baja 200L",
      length: 58.5,
      width: 58.5,
      height: 88,
      weight: 215,
      palletEnabled: false,
      palletLength: 120,
      palletWidth: 100,
      palletHeight: 15,
      palletWeight: 20,
    });
    expect(drum20RF.layoutMode).toBe("cylinder_zigzag");
    expect(drum20RF.maxPackages).toBe(68);

    const drum40RF = calculateFullContainerCapacity("40RF", {
      packagingType: "Drum Baja 200L",
      length: 58.5,
      width: 58.5,
      height: 88,
      weight: 215,
      palletEnabled: false,
      palletLength: 120,
      palletWidth: 100,
      palletHeight: 15,
      palletWeight: 20,
    });
    expect(drum40RF.maxPackages).toBe(137);
    expect(drum40RF.limitingFactor).toBe("weight");

    const ibc40HCDouble = calculateFullContainerCapacity(
      "40HC",
      {
        packagingType: "IBC Tank 1000L",
        length: 120,
        width: 100,
        height: 116,
        weight: 1060,
        palletEnabled: false,
        palletLength: 120,
        palletWidth: 100,
        palletHeight: 15,
        palletWeight: 20,
      },
      { allowIbcDoubleStack: true },
    );
    expect(ibc40HCDouble.maxPackages).toBe(26);
    expect(ibc40HCDouble.limitingFactor).toBe("weight");

    const matrix = evaluateAllContainersV6({
      packagingType: "Drum Baja 200L",
      length: 58.5,
      width: 58.5,
      height: 88,
      weight: 215,
      palletEnabled: true,
      palletLength: 120,
      palletWidth: 100,
      palletHeight: 15,
      palletWeight: 20,
    });
    expect(matrix).toHaveLength(6);
    const gp20 = matrix.find((r) => r.containerType === "20GP");
    expect(gp20?.looseMax).toBe(80);
    expect(gp20?.palletMax).toBe(80);
  });

  it("memenuhi angka Pelengkap Panduan V6 (campur palet standar 120×120, 120×100, 120×80)", () => {
    // Karton 40×30×30 tegak (20 kg)
    const box40x30 = evaluateAllContainersV6({
      packagingType: "Karton Box",
      length: 40,
      width: 30,
      height: 30,
      weight: 20,
      palletEnabled: true,
      palletLength: 120,
      palletWidth: 100,
      palletHeight: 15,
      palletWeight: 20,
    });
    const byType = (ct: string) => box40x30.find((r) => r.containerType === ct)!;
    expect(byType("20GP").looseMax).toBe(777);
    expect(byType("20GP").palletMax).toBe(588);
    expect(byType("40GP").looseMax).toBe(1435);
    expect(byType("40GP").palletMax).toBe(1320);
    expect(byType("40HC").looseMax).toBe(1427);
    expect(byType("40HC").palletMax).toBe(1411);
    expect(byType("45HC").looseMax).toBe(1382);
    expect(byType("45HC").palletMax).toBe(1366);
    expect(byType("20RF").looseMax).toBe(686);
    expect(byType("20RF").palletMax).toBe(564);
    expect(byType("40RF").looseMax).toBe(1476);
    expect(byType("40RF").palletMax).toBe(1428);

    // Karton 40×30×30 boleh rebah (20 kg) -> 20GP: 620, 40GP: 1400, 20RF: 580
    const box40x30Rebah = evaluateAllContainersV6(
      {
        packagingType: "Karton Box",
        length: 40,
        width: 30,
        height: 30,
        weight: 20,
        palletEnabled: true,
        palletLength: 120,
        palletWidth: 100,
        palletHeight: 15,
        palletWeight: 20,
      },
      { allowLayFlat: true },
    );
    expect(box40x30Rebah.find((r) => r.containerType === "20GP")?.palletMax).toBe(620);
    expect(box40x30Rebah.find((r) => r.containerType === "40GP")?.palletMax).toBe(1400);
    expect(box40x30Rebah.find((r) => r.containerType === "20RF")?.palletMax).toBe(580);

    // Karung 60×40×15 (25 kg) berpalet -> 20GP: 637, 40GP: 1135 (16 palet), 40HC: 1131, 45HC: 1096, 20RF: 611, 40RF: 1170
    const sack = evaluateAllContainersV6({
      packagingType: "Karung Terkompresi",
      length: 60,
      width: 40,
      height: 15,
      weight: 25,
      palletEnabled: true,
      palletLength: 120,
      palletWidth: 100,
      palletHeight: 15,
      palletWeight: 20,
    });
    const sackByType = (ct: string) => sack.find((r) => r.containerType === ct)!;
    expect(sackByType("20GP").palletMax).toBe(637);
    expect(sackByType("40GP").palletMax).toBe(1135);
    expect(sackByType("40GP").palletCount).toBe(16);
    expect(sackByType("40HC").palletMax).toBe(1131);
    expect(sackByType("45HC").palletMax).toBe(1096);
    expect(sackByType("20RF").palletMax).toBe(611);
    expect(sackByType("40RF").palletMax).toBe(1170);
  });

  it("audit seluruh preset kemasan di ke-6 kontainer: bebas overlap, dalam batas dimensi, dan VGM valid", () => {
    const cts = ["20GP", "40GP", "40HC", "45HC", "20RF", "40RF"] as const;
    for (const p of PACKAGING_PRESETS) {
      if (p.id === "custom-package") continue;
      const weight = p.recommendedMaxPayloadKg || 20;
      const item = {
        packagingType: p.name,
        length: p.length,
        width: p.width,
        height: p.height,
        weight,
        palletEnabled: true,
        palletLength: 120,
        palletWidth: 100,
        palletHeight: 15,
        palletWeight: 20,
      };
      const v6 = evaluateAllContainersV6(item);
      expect(v6).toHaveLength(6);
      for (const ct of cts) {
        const spec = containerSpecs[ct];
        const row = v6.find((r) => r.containerType === ct)!;
        expect(row.looseMax).toBeGreaterThan(0);
        expect(row.palletMax).toBeGreaterThan(0);
        expect(row.bestMax).toBeGreaterThanOrEqual(Math.max(row.looseMax, row.palletMax));
        expect(row.looseVgmKg).toBeLessThanOrEqual(spec.grossKg);
        expect(row.palletVgmKg).toBeLessThanOrEqual(spec.grossKg);

        const mix = solveMixedStandardPalletFloor(spec.innerL, spec.innerW, p.length, p.width, true);
        for (let i = 0; i < mix.pallets.length; i += 1) {
          const a = mix.pallets[i];
          expect(Math.abs(a.x) + a.pL / 2).toBeLessThanOrEqual(spec.innerL / 2 + 0.05);
          expect(Math.abs(a.z) + a.pW / 2).toBeLessThanOrEqual(spec.innerW / 2 + 0.05);
          for (let j = i + 1; j < mix.pallets.length; j += 1) {
            const b = mix.pallets[j];
            const ox = Math.min(a.x + a.pL / 2, b.x + b.pL / 2) - Math.max(a.x - a.pL / 2, b.x - b.pL / 2);
            const oz = Math.min(a.z + a.pW / 2, b.z + b.pW / 2) - Math.max(a.z - a.pW / 2, b.z - b.pW / 2);
            expect(ox > 0.05 && oz > 0.05).toBe(false);
          }
        }
      }
    }
  });
});
