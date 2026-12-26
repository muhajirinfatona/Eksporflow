import { calculateFullContainerCapacity, containerSpecs, evaluateAllContainersV6, getPackagingPalletRule, PALLET_PRESETS, recommendPalletConfig, solveMixedStandardPalletFloor, standardFloorPallets } from "@shared/container";
import { formatNumber } from "@shared/format";
import type { ScreenId } from "@shared/risk";
import { emptyLineItem, type ContainerCalc, type LineItem, type Shipment } from "@shared/shipment";
import { ArrowDownRight, ArrowUpRight, Check, FileText, Package, PenLine, RotateCcw, Truck } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { LineItemsEditor, SectionTitle, SelectField, StatusPill, UsageBar } from "./Primitives";

type ThreeEngine = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  cargoGroup: THREE.Group;
};

function createJuteSackGeometry(length: number, height: number, depth: number): THREE.BufferGeometry {
  const geom = new THREE.BoxGeometry(length, height, depth, 14, 6, 12);
  const pos = geom.attributes.position;
  const halfL = length / 2 || 1;
  const halfH = height / 2 || 1;
  const halfD = depth / 2 || 1;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = x / halfL;
    const ny = y / halfH;
    const nz = z / halfD;

    // Pinch all four stitched edges & corners while keeping a plump convex pillow center
    const edgeFactor = Math.max(0.02, (1 - nx * nx * 0.88) * (1 - nz * nz * 0.88));
    const pinchedY = y * (0.14 + 0.86 * Math.pow(edgeFactor, 0.52));
    const cornerFlare = 1 + 0.06 * (nx * nx) * (nz * nz);
    const waistBulge = 1 + 0.04 * (1 - ny * ny);

    pos.setXYZ(i, x * cornerFlare * waistBulge, pinchedY, z * cornerFlare * waistBulge);
  }

  geom.computeVertexNormals();
  return geom;
}

function createJuteWeaveTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#c89958";
  ctx.fillRect(0, 0, 64, 64);

  for (let i = 0; i < 64; i += 4) {
    ctx.fillStyle = i % 8 === 0 ? "rgba(120, 78, 34, 0.28)" : "rgba(235, 205, 155, 0.22)";
    ctx.fillRect(i, 0, 2, 64);
    ctx.fillRect(0, i, 64, 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  return texture;
}

type PalletSlotOffset = { x: number; z: number; rotated: boolean };

type PocketBox = {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
};

type StandingSlot3D = {
  x: number;
  y: number;
  z: number;
  orient: "LWH" | "WLH" | "HLW" | "HWL";
};

type ContainerLayerResult = {
  slots: PalletSlotOffset[];
  label: string;
  usedL: number;
  usedW: number;
  pockets: PocketBox[];
};

type MixedPalletSlot = {
  x: number;
  z: number;
  pL: number;
  pW: number;
  rotated: boolean;
};

function computeMixedDrumFloorPlan(
  cL: number,
  cW: number,
  containerType: Shipment["containerType"],
  itemL: number,
  itemW: number,
): { pallets: MixedPalletSlot[]; itemSlots: PalletSlotOffset[]; label: string } {
  const counts: Record<Shipment["containerType"], { p120: number; eurFront: number; eurEndRot: number }> = {
    "20GP": { p120: 4, eurFront: 4, eurEndRot: 1 },
    "40GP": { p120: 10, eurFront: 10, eurEndRot: 0 },
    "40HC": { p120: 10, eurFront: 10, eurEndRot: 0 },
    "45HC": { p120: 11, eurFront: 11, eurEndRot: 0 },
    "20RF": { p120: 4, eurFront: 4, eurEndRot: 0 },
    "40RF": { p120: 9, eurFront: 9, eurEndRot: 0 },
  };
  const cfg = counts[containerType] ?? counts["20GP"];
  const startX = -cL / 2;
  const startZ = -cW / 2;
  const pallets: MixedPalletSlot[] = [];
  const itemSlots: PalletSlotOffset[] = [];
  const slots120 = computePalletLayerSlots(120, 120, itemL, itemW);
  const slotsEur = computePalletLayerSlots(120, 80, itemL, itemW);

  for (let i = 0; i < cfg.p120; i += 1) {
    const px = startX + 120 * (i + 0.5);
    const pz = startZ + 60;
    pallets.push({ x: px, z: pz, pL: 120, pW: 120, rotated: false });
    for (const s of slots120) {
      itemSlots.push({ x: px + s.x, z: pz + s.z, rotated: s.rotated });
    }
  }
  for (let i = 0; i < cfg.eurFront; i += 1) {
    const px = startX + 120 * (i + 0.5);
    const pz = startZ + 120 + 40;
    pallets.push({ x: px, z: pz, pL: 120, pW: 80, rotated: false });
    for (const s of slotsEur) {
      itemSlots.push({ x: px + s.x, z: pz + s.z, rotated: s.rotated });
    }
  }
  for (let i = 0; i < cfg.eurEndRot; i += 1) {
    const px = startX + cfg.p120 * 120 + 80 * (i + 0.5);
    const pz = startZ + 60;
    pallets.push({ x: px, z: pz, pL: 80, pW: 120, rotated: true });
    for (const s of slotsEur) {
      itemSlots.push({ x: px - s.z, z: pz + s.x, rotated: !s.rotated });
    }
  }
  const totalEur = cfg.eurFront + cfg.eurEndRot;
  return {
    pallets,
    itemSlots,
    label: `${cfg.p120}×(120×120) + ${totalEur}×(120×80)`,
  };
}

type CornerSkid = { x: number; z: number; skidL: number; skidW: number };

const STANDARD_FILLER_PALLETS: ReadonlyArray<[number, number]> = [
  [120, 100], // ISO Standard Export Pallet
  [120, 80],  // EUR 1 Export Pallet
  [80, 60],   // EUR 6 Half-Pallet (ISPM-15)
  [60, 40],   // Quarter Export Pallet (ISPM-15)
];

function computePalletCornerFill(
  pockets: PocketBox[],
  itemL: number,
  itemW: number,
): { itemSlots: PalletSlotOffset[]; skids: CornerSkid[] } {
  const safeL = Math.max(5, itemL);
  const safeW = Math.max(5, itemW);
  const itemSlots: PalletSlotOffset[] = [];
  const skids: CornerSkid[] = [];
  for (const pk of pockets) {
    const pkL = pk.x1 - pk.x0;
    const pkW = pk.z1 - pk.z0;
    let bestPick: {
      effPL: number;
      effPW: number;
      nx: number;
      nz: number;
      localSlots: PalletSlotOffset[];
      totalItems: number;
    } | null = null;

    for (const [baseL, baseW] of STANDARD_FILLER_PALLETS) {
      const orientations: Array<[number, number]> =
        baseL === baseW ? [[baseL, baseW]] : [[baseL, baseW], [baseW, baseL]];
      for (const [effPL, effPW] of orientations) {
        if (pkL < effPL || pkW < effPW) continue;
        const localSlots = computePalletLayerSlots(effPL, effPW, safeL, safeW);
        if (localSlots.length === 0) continue;
        const nx = Math.floor(pkL / effPL);
        const nz = Math.floor(pkW / effPW);
        const totalItems = nx * nz * localSlots.length;
        if (totalItems > (bestPick?.totalItems ?? 0)) {
          bestPick = { effPL, effPW, nx, nz, localSlots, totalItems };
        }
      }
    }

    if (!bestPick) continue;
    const { effPL, effPW, nx, nz, localSlots } = bestPick;
    const startX = pk.x0;
    const startZ = pk.z0;
    for (let ix = 0; ix < nx; ix += 1) {
      for (let iz = 0; iz < nz; iz += 1) {
        const px = startX + effPL * (ix + 0.5);
        const pz = startZ + effPW * (iz + 0.5);
        skids.push({
          x: px,
          z: pz,
          skidL: Math.max(20, effPL - 2),
          skidW: Math.max(20, effPW - 2),
        });
        for (const s of localSlots) {
          itemSlots.push({ x: px + s.x, z: pz + s.z, rotated: s.rotated });
        }
      }
    }
  }
  return { itemSlots, skids };
}

function computeStandingPocketItems(
  pockets: PocketBox[],
  cH: number,
  itemL: number,
  itemW: number,
  itemH: number,
): StandingSlot3D[] {
  const safeL = Math.max(5, itemL);
  const safeW = Math.max(5, itemW);
  const safeH = Math.max(5, itemH);
  const candidates: Array<{ orient: StandingSlot3D["orient"]; dx: number; dy: number; dz: number }> = [
    { orient: "HLW", dx: safeH, dy: safeL, dz: safeW },
    { orient: "WLH", dx: safeW, dy: safeL, dz: safeH },
    { orient: "LWH", dx: safeL, dy: safeW, dz: safeH },
    { orient: "HWL", dx: safeH, dy: safeW, dz: safeL },
  ];
  const result: StandingSlot3D[] = [];
  for (const pocket of pockets) {
    const pL = pocket.x1 - pocket.x0;
    const pW = pocket.z1 - pocket.z0;
    if (pL < Math.min(safeL, safeW, safeH) || pW < Math.min(safeL, safeW, safeH)) continue;
    let bestPick: { orient: StandingSlot3D["orient"]; dx: number; dy: number; dz: number; nx: number; ny: number; nz: number; count: number } | null = null;
    for (const c of candidates) {
      const nx = Math.floor(pL / c.dx);
      const ny = Math.floor(cH / c.dy);
      const nz = Math.floor(pW / c.dz);
      const count = nx * ny * nz;
      if (count > (bestPick?.count ?? 0)) {
        bestPick = { ...c, nx, ny, nz, count };
      }
    }
    if (bestPick && bestPick.count > 0) {
      for (let iy = 0; iy < bestPick.ny; iy += 1) {
        for (let ix = 0; ix < bestPick.nx; ix += 1) {
          for (let iz = 0; iz < bestPick.nz; iz += 1) {
            result.push({
              x: pocket.x0 + bestPick.dx * (ix + 0.5),
              y: bestPick.dy * (iy + 0.5),
              z: pocket.z0 + bestPick.dz * (iz + 0.5),
              orient: bestPick.orient,
            });
          }
        }
      }
    }
  }
  return result;
}

function computeContainerLayerSlots(
  cL: number,
  cW: number,
  itemL: number,
  itemW: number,
): ContainerLayerResult {
  const safeL = Math.max(5, itemL);
  const safeW = Math.max(5, itemW);
  let best: ContainerLayerResult = { slots: [], label: "1×1", usedL: safeL, usedW: safeW, pockets: [] };

  const tryLengthSplit = (aL: number, aW: number, baseRot: boolean) => {
    const maxCols = Math.floor(cL / aL);
    const rowsMain = Math.floor(cW / aW);
    for (let k = 1; k <= maxCols; k += 1) {
      const remL = cL - k * aL;
      const tailCols = Math.floor(remL / aW);
      const tailRows = tailCols > 0 ? Math.floor(cW / aL) : 0;
      const tailUsedW = tailRows * aL;
      const remTailW = cW - tailUsedW;
      const extraCols = tailCols > 0 && remTailW >= aW ? Math.floor(remL / aL) : 0;
      const extraRows = extraCols > 0 ? Math.floor(remTailW / aW) : 0;
      const extraCount = extraCols * extraRows;
      const total = k * rowsMain + tailCols * tailRows + extraCount;
      if (total > best.slots.length) {
        const slots: PalletSlotOffset[] = [];
        const usedL = Math.max(k * aL + tailCols * aW, k * aL + extraCols * aL);
        const usedW = Math.max(
          rowsMain > 0 ? rowsMain * aW : 0,
          tailUsedW + (extraCount > 0 ? extraRows * aW : 0),
        );
        const startX = -cL / 2;
        const startZ = -cW / 2;
        for (let ic = 0; ic < k; ic += 1) {
          for (let ir = 0; ir < rowsMain; ir += 1) {
            slots.push({
              x: startX + aL * (ic + 0.5),
              z: startZ + aW * (ir + 0.5),
              rotated: baseRot,
            });
          }
        }
        for (let ic = 0; ic < tailCols; ic += 1) {
          for (let ir = 0; ir < tailRows; ir += 1) {
            slots.push({
              x: startX + k * aL + aW * (ic + 0.5),
              z: startZ + aL * (ir + 0.5),
              rotated: !baseRot,
            });
          }
        }
        for (let ic = 0; ic < extraCols; ic += 1) {
          for (let ir = 0; ir < extraRows; ir += 1) {
            slots.push({
              x: startX + k * aL + aL * (ic + 0.5),
              z: startZ + tailUsedW + aW * (ir + 0.5),
              rotated: baseRot,
            });
          }
        }
        const pockets: PocketBox[] = [];
        const mainL = k * aL;
        const tailL = tailCols * aW;
        if (tailCols > 0) {
          if (remTailW > 0) {
            const innerStartX = startX + mainL + extraCols * aL;
            const innerEndX = startX + Math.max(mainL, tailL);
            if (innerEndX > innerStartX) {
              pockets.push({
                x0: innerStartX,
                x1: innerEndX,
                z0: startZ + tailUsedW,
                z1: cW / 2,
              });
            }
          }
          if (cL > usedL) {
            pockets.push({
              x0: startX + usedL,
              x1: cL / 2,
              z0: startZ,
              z1: cW / 2,
            });
          }
          const mainUsedW = rowsMain * aW;
          if (mainUsedW < tailUsedW) {
            pockets.push({
              x0: startX,
              x1: startX + mainL,
              z0: startZ + mainUsedW,
              z1: cW / 2,
            });
          }
        } else if (remL > 0) {
          pockets.push({
            x0: startX + mainL,
            x1: cL / 2,
            z0: startZ,
            z1: cW / 2,
          });
        }
        const label =
          tailCols * tailRows > 0
            ? `${k}×${rowsMain} + ${tailCols}×${tailRows} rot${extraCount > 0 ? ` + ${extraCols}×${extraRows}` : ""}`
            : `${k}×${rowsMain}`;
        best = { slots, label, usedL, usedW, pockets };
      }
    }
  };

  const tryWidthSplit = (aL: number, aW: number, baseRot: boolean) => {
    const maxRows = Math.floor(cW / aW);
    const colsMain = Math.floor(cL / aL);
    for (let k = 1; k <= maxRows; k += 1) {
      const remW = cW - k * aW;
      const tailRows = Math.floor(remW / aL);
      const tailCols = tailRows > 0 ? Math.floor(cL / aW) : 0;
      const tailUsedL = tailCols * aW;
      const remTailL = cL - tailUsedL;
      const extraRows = tailRows > 0 && remTailL >= aL ? Math.floor(remW / aW) : 0;
      const extraCols = extraRows > 0 ? Math.floor(remTailL / aL) : 0;
      const extraCount = extraCols * extraRows;
      const total = k * colsMain + tailCols * tailRows + extraCount;
      if (total > best.slots.length) {
        const slots: PalletSlotOffset[] = [];
        const usedW = Math.max(k * aW + tailRows * aL, k * aW + extraRows * aW);
        const usedL = Math.max(
          colsMain > 0 ? colsMain * aL : 0,
          tailUsedL + (extraCount > 0 ? extraCols * aL : 0),
        );
        const startX = -cL / 2;
        const startZ = -cW / 2;
        for (let ir = 0; ir < k; ir += 1) {
          for (let ic = 0; ic < colsMain; ic += 1) {
            slots.push({
              x: startX + aL * (ic + 0.5),
              z: startZ + aW * (ir + 0.5),
              rotated: baseRot,
            });
          }
        }
        for (let ir = 0; ir < tailRows; ir += 1) {
          for (let ic = 0; ic < tailCols; ic += 1) {
            slots.push({
              x: startX + aW * (ic + 0.5),
              z: startZ + k * aW + aL * (ir + 0.5),
              rotated: !baseRot,
            });
          }
        }
        for (let ir = 0; ir < extraRows; ir += 1) {
          for (let ic = 0; ic < extraCols; ic += 1) {
            slots.push({
              x: startX + tailUsedL + aL * (ic + 0.5),
              z: startZ + k * aW + aW * (ir + 0.5),
              rotated: baseRot,
            });
          }
        }
        const pockets: PocketBox[] = [];
        const mainW = k * aW;
        const tailW = tailRows * aL;
        const mainColL = colsMain * aL;
        if (tailRows > 0) {
          if (remTailL > 0) {
            const tailSideX0 = startX + tailUsedL + extraCols * aL;
            const tailSideZ1 = extraCount > 0 ? startZ + mainW + tailW : cW / 2;
            if (cL / 2 > tailSideX0 && tailSideZ1 > startZ + mainW) {
              pockets.push({
                x0: tailSideX0,
                x1: cL / 2,
                z0: startZ + mainW,
                z1: tailSideZ1,
              });
            }
          }
          if (cL > usedL) {
            pockets.push({
              x0: startX + usedL,
              x1: cL / 2,
              z0: startZ,
              z1: startZ + mainW,
            });
          }
          if (cW > usedW) {
            pockets.push({
              x0: startX,
              x1: extraCount > 0 ? cL / 2 : startX + tailUsedL,
              z0: startZ + usedW,
              z1: cW / 2,
            });
          }
          if (mainColL < tailUsedL) {
            pockets.push({
              x0: startX + mainColL,
              x1: cL / 2,
              z0: startZ,
              z1: startZ + mainW,
            });
          }
        } else if (remW > 0) {
          pockets.push({
            x0: startX,
            x1: cL / 2,
            z0: startZ + mainW,
            z1: cW / 2,
          });
          if (cL > mainColL) {
            pockets.push({
              x0: startX + mainColL,
              x1: cL / 2,
              z0: startZ,
              z1: startZ + mainW,
            });
          }
        }
        const label =
          tailCols * tailRows > 0
            ? `${colsMain}×${k} + ${tailCols}×${tailRows} rot${extraCount > 0 ? ` + ${extraCols}×${extraRows}` : ""}`
            : `${colsMain}×${k}`;
        best = { slots, label, usedL, usedW, pockets };
      }
    }
  };

  tryLengthSplit(safeL, safeW, false);
  tryLengthSplit(safeW, safeL, true);
  tryWidthSplit(safeL, safeW, false);
  tryWidthSplit(safeW, safeL, true);

  if (best.slots.length === 0) {
    best = { slots: [{ x: 0, z: 0, rotated: false }], label: "1×1", usedL: safeL, usedW: safeW, pockets: [] };
  }
  return best;
}

function computePalletLayerSlots(
  pL: number,
  pW: number,
  itemL: number,
  itemW: number,
): PalletSlotOffset[] {
  const evalOrientation = (aL: number, aW: number, baseRotated: boolean): PalletSlotOffset[] => {
    const c = Math.floor(pL / aL);
    const r = Math.floor(pW / aW);
    const slots: PalletSlotOffset[] = [];
    for (let ic = 0; ic < c; ic += 1) {
      for (let ir = 0; ir < r; ir += 1) {
        slots.push({
          x: -pL / 2 + aL * (ic + 0.5),
          z: -pW / 2 + aW * (ir + 0.5),
          rotated: baseRotated,
        });
      }
    }
    const remL = pL - c * aL;
    const remW = pW - r * aW;
    const extraColsL = remL >= aW ? Math.floor(remL / aW) : 0;
    const extraRowsL = remL >= aW ? Math.floor(pW / aL) : 0;
    const extraAlongL = extraColsL * extraRowsL;

    const extraColsW = remW >= aL ? Math.floor(pL / aW) : 0;
    const extraRowsW = remW >= aL ? Math.floor(remW / aL) : 0;
    const extraAlongW = extraColsW * extraRowsW;

    if (extraAlongL >= extraAlongW && extraAlongL > 0) {
      for (let ic = 0; ic < extraColsL; ic += 1) {
        for (let ir = 0; ir < extraRowsL; ir += 1) {
          slots.push({
            x: -pL / 2 + c * aL + aW * (ic + 0.5),
            z: -pW / 2 + aL * (ir + 0.5),
            rotated: !baseRotated,
          });
        }
      }
    } else if (extraAlongW > 0) {
      for (let ic = 0; ic < extraColsW; ic += 1) {
        for (let ir = 0; ir < extraRowsW; ir += 1) {
          slots.push({
            x: -pL / 2 + aW * (ic + 0.5),
            z: -pW / 2 + r * aW + aL * (ir + 0.5),
            rotated: !baseRotated,
          });
        }
      }
    }
    if (slots.length > 0 && extraAlongL === 0 && extraAlongW === 0) {
      const shiftX = (pL - c * aL) / 2;
      const shiftZ = (pW - r * aW) / 2;
      for (const s of slots) {
        s.x += shiftX;
        s.z += shiftZ;
      }
    }
    return slots;
  };

  const opt1 = evalOrientation(itemL, itemW, false);
  const opt2 = evalOrientation(itemW, itemL, true);
  const stripOpt = computeContainerLayerSlots(pL, pW, itemL, itemW).slots;
  let best = opt2.length > opt1.length ? opt2 : opt1;
  if (stripOpt.length > best.length) {
    best = stripOpt;
  }
  return best.length > 0 ? best : [{ x: 0, z: 0, rotated: false }];
}

function createCargoGeometry(item: LineItem, rotated = false): THREE.BufferGeometry {
  const dimL = rotated ? item.width : item.length;
  const dimW = rotated ? item.length : item.width;
  const packagingType = item.packagingType.toLowerCase();
  if (packagingType.includes("roll") || packagingType.includes("gulung")) {
    const geom = new THREE.CylinderGeometry(
      Math.max(5, Math.min(item.height, dimW) / 2 - 2),
      Math.max(5, Math.min(item.height, dimW) / 2 - 2),
      Math.max(8, dimL - 2),
      20,
    );
    geom.rotateZ(Math.PI / 2);
    return geom;
  }
  if (packagingType.includes("drum")) {
    return new THREE.CylinderGeometry(
      Math.max(5, Math.min(dimL, dimW) / 2 - 2),
      Math.max(5, Math.min(dimL, dimW) / 2 - 2),
      Math.max(5, item.height - 2),
      20,
    );
  }
  if (packagingType.includes("karung") || packagingType.includes("sack") || packagingType.includes("goni")) {
    const length = Math.max(10, dimL - 2);
    const height = Math.max(8, item.height);
    const depth = Math.max(10, dimW - 2);
    return createJuteSackGeometry(length, height, depth);
  }
  return new THREE.BoxGeometry(
    Math.max(5, dimL - 2),
    Math.max(5, item.height - 2),
    Math.max(5, dimW - 2),
  );
}

function createContainerFloorGrid(length: number, width: number, spacing = 50): THREE.LineSegments {
  const halfL = length / 2;
  const halfW = width / 2;
  const vertices: number[] = [];
  const pushLine = (x1: number, z1: number, x2: number, z2: number) => {
    vertices.push(x1, 0, z1, x2, 0, z2);
  };

  for (let x = -halfL; x <= halfL + 0.01; x += spacing) {
    pushLine(Math.min(x, halfL), -halfW, Math.min(x, halfL), halfW);
  }
  if (vertices.length === 0 || vertices[vertices.length - 6] !== halfL) {
    pushLine(halfL, -halfW, halfL, halfW);
  }
  for (let z = -halfW; z <= halfW + 0.01; z += spacing) {
    pushLine(-halfL, Math.min(z, halfW), halfL, Math.min(z, halfW));
  }
  if (vertices[vertices.length - 2] !== halfW) {
    pushLine(-halfL, halfW, halfL, halfW);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  return new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({ color: 0x24404f, transparent: true, opacity: 0.72 }),
  );
}

export function ContainerModule({
  shipment,
  update,
  updateNumber,
  updateLineItems,
  container,
  navigate,
}: {
  shipment: Shipment;
  update: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  updateNumber: (key: keyof Shipment, value: string) => void;
  updateLineItems: (items: LineItem[]) => void;
  container: ContainerCalc;
  navigate: (screen: ScreenId) => void;
}) {
  const [loadMode, setLoadMode] = useState<"fcl" | "lcl">(() =>
    shipment.lineItems.length > 1 ? "lcl" : "fcl",
  );
  const [fieldCorrectionPct, setFieldCorrectionPct] = useState<number>(5);
  const [cscPayloadKg, setCscPayloadKg] = useState<number>(0);
  const [cylinderMethod, setCylinderMethod] = useState<"forklift_grid" | "manual_zigzag">("forklift_grid");
  const [allowLayFlat, setAllowLayFlat] = useState<boolean>(false);
  const [allowIbcDoubleStack, setAllowIbcDoubleStack] = useState<boolean>(false);
  const [useMixedDrumPallet, setUseMixedDrumPallet] = useState<boolean>(false);

  const fclOptions = {
    fieldCorrectionPct,
    maxPayloadOverrideKg: cscPayloadKg > 0 ? cscPayloadKg : undefined,
    cylinderMethod,
    allowLayFlat,
    allowIbcDoubleStack,
    useMixedDrumPallet,
  };

  const applyFclToPrimary = (
    targetContainer: Shipment["containerType"],
    nextCorrection = fieldCorrectionPct,
    nextCsc = cscPayloadKg,
    nextCyl = cylinderMethod,
    nextLayFlat = allowLayFlat,
    nextIbcDouble = allowIbcDoubleStack,
    nextMixedDrum = useMixedDrumPallet,
  ) => {
    const first = shipment.lineItems[0];
    if (!first) return;
    const cap = calculateFullContainerCapacity(targetContainer, first, {
      fieldCorrectionPct: nextCorrection,
      maxPayloadOverrideKg: nextCsc > 0 ? nextCsc : undefined,
      cylinderMethod: nextCyl,
      allowLayFlat: nextLayFlat,
      allowIbcDoubleStack: nextIbcDouble,
    });
    const spec = containerSpecs[targetContainer] || containerSpecs["20GP"];
    const hasActivePallet = Boolean(
      first.palletEnabled && !getPackagingPalletRule(first.packagingType).integratedPallet,
    );
    const pkgLowerFirst = (first.packagingType || "").toLowerCase();
    const isDrumFirst = pkgLowerFirst.includes("drum");
    let fullPackages = cap.maxPackages;
    let targetPalletCount = first.palletEnabled ? cap.palletCount : 0;
    if (nextMixedDrum && isDrumFirst && hasActivePallet) {
      const mix = computeMixedDrumFloorPlan(spec.innerL, spec.innerW, targetContainer, first.length, first.width);
      const tiers = Math.max(1, Math.floor((spec.effectiveHeightCm - 2) / (first.height + 15)));
      const spaceMax = mix.itemSlots.length * tiers;
      const maxPayload = nextCsc > 0 ? nextCsc : spec.weight;
      const totalPal = mix.pallets.length * tiers;
      const weightMax = Math.floor(Math.max(0, maxPayload - totalPal * 20 - 50) / Math.max(0.1, first.weight || 1));
      fullPackages = Math.max(1, Math.min(spaceMax, weightMax));
      targetPalletCount = totalPal;
    } else if (
      !hasActivePallet &&
      cap.layoutMode !== "cylinder_zigzag" &&
      cap.layoutMode !== "cylinder_grid" &&
      cap.layoutMode !== "ibc_unit" &&
      cap.layoutMode !== "jumbo_bag" &&
      cap.limitingFactor !== "weight"
    ) {
      const layerOpt = computeContainerLayerSlots(spec.innerL, spec.innerW, first.length, first.width);
      const pkgLower = (first.packagingType || "").toLowerCase();
      const isSack = pkgLower.includes("karung") || pkgLower.includes("goni") || pkgLower.includes("sack");
      const kComp = isSack && !pkgLower.includes("terkompresi") && !pkgLower.includes("pressed") ? 0.85 : 1;
      const effItemH = Math.max(5, first.height * kComp);
      const maxLayers = Math.max(1, Math.floor(spec.effectiveHeightCm / effItemH));
      const allowStanding = !pkgLower.includes("drum") && !pkgLower.includes("ibc") && !pkgLower.includes("jumbo") && !pkgLower.includes("fibc");
      const standingCount = allowStanding
        ? computeStandingPocketItems(layerOpt.pockets, spec.effectiveHeightCm, first.length, first.width, effItemH).length
        : 0;
      fullPackages = Math.min(cap.maxPackagesByWeight, layerOpt.slots.length * maxLayers + standingCount);
    } else if (hasActivePallet && cap.limitingFactor !== "weight") {
      const pL = Math.max(40, first.palletLength || 120);
      const pW = Math.max(40, first.palletWidth || 100);
      const isCustom117 = Math.abs(pL - 117) <= 1 && Math.abs(pW - 117) <= 1;
      if (!isCustom117 && !isDrumFirst) {
        const mixed = solveMixedStandardPalletFloor(spec.innerL, spec.innerW, first.length, first.width, true);
        const mixedSpace = mixed.totalPerLayer * cap.layers;
        if (mixedSpace > cap.maxPackagesBySpace) {
          const maxPayload = nextCsc > 0 ? nextCsc : spec.weight;
          const weightCap = Math.floor(Math.max(0, maxPayload - mixed.palletCountPerFloor * 20 - 50) / Math.max(0.1, first.weight || 1));
          fullPackages = Math.min(mixedSpace, weightCap);
          targetPalletCount = mixed.palletCountPerFloor;
        }
      }
    }
    const targetPackages =
      nextCorrection > 0 ? Math.max(1, Math.floor(fullPackages * (1 - nextCorrection / 100))) : fullPackages;
    const targetKg = targetPackages * Math.max(0.1, first.weight || 1);
    const qty =
      first.quantityUnit === "MT"
        ? Number((targetKg / 1000).toFixed(3))
        : first.quantityUnit === "kg"
          ? Math.round(targetKg)
          : targetPackages;
    const roundedNet = Math.round(targetKg);
    if (
      first.quantity === qty &&
      (first.netWeightKg ?? roundedNet) === roundedNet &&
      first.palletCount === targetPalletCount
    ) {
      return;
    }
    updateLineItems([
      {
        ...first,
        quantity: qty,
        netWeightKg: roundedNet,
        palletCount: targetPalletCount,
      },
      ...shipment.lineItems.slice(1),
    ]);
  };

  const primaryItem = shipment.lineItems[0];
  const primaryLayoutKey = primaryItem
    ? [
        primaryItem.packagingType,
        primaryItem.length,
        primaryItem.width,
        primaryItem.height,
        primaryItem.weight,
        primaryItem.quantityUnit,
        primaryItem.palletEnabled,
        primaryItem.palletLength,
        primaryItem.palletWidth,
        primaryItem.palletHeight,
        primaryItem.palletWeight,
      ].join("|")
    : "";

  const lastAutoPalletKeyRef = useRef<string>("");
  const lastAutoMixKeyRef = useRef<string>("");

  useEffect(() => {
    if (loadMode !== "fcl" || shipment.lineItems.length !== 1) return;
    const first = shipment.lineItems[0];
    const pkgLower = (first?.packagingType || "").toLowerCase();
    const isDrumPkg = pkgLower.includes("drum");
    const mixCheckKey = `${shipment.containerType}|${primaryLayoutKey}`;
    if (isDrumPkg && first.palletEnabled && lastAutoMixKeyRef.current !== mixCheckKey) {
      lastAutoMixKeyRef.current = mixCheckKey;
      const spec = containerSpecs[shipment.containerType] || containerSpecs["20GP"];
      const bestRec = recommendPalletConfig(first, shipment.containerType);
      const bestCap = calculateFullContainerCapacity(
        shipment.containerType,
        {
          ...first,
          palletLength: bestRec.palletLength,
          palletWidth: bestRec.palletWidth,
          palletHeight: bestRec.palletHeight,
          palletWeight: bestRec.palletWeight,
        },
        fclOptions,
      );
      const mix = computeMixedDrumFloorPlan(spec.innerL, spec.innerW, shipment.containerType, first.length, first.width);
      const tiers = Math.max(1, Math.floor((spec.effectiveHeightCm - 2) / (first.height + 15)));
      const maxPayload = cscPayloadKg > 0 ? cscPayloadKg : spec.weight;
      const totalPal = mix.pallets.length * tiers;
      const weightMax = Math.floor(Math.max(0, maxPayload - totalPal * 20 - 50) / Math.max(0.1, first.weight || 1));
      const mixedMax = Math.min(mix.itemSlots.length * tiers, weightMax);
      const shouldUseMixed = mixedMax > bestCap.maxPackages;
      if (shouldUseMixed !== useMixedDrumPallet) {
        setUseMixedDrumPallet(shouldUseMixed);
        applyFclToPrimary(
          shipment.containerType,
          fieldCorrectionPct,
          cscPayloadKg,
          cylinderMethod,
          allowLayFlat,
          allowIbcDoubleStack,
          shouldUseMixed,
        );
        return;
      }
    }
    const autoPalletKey = `${shipment.containerType}|${first.packagingType}|${first.length}|${first.width}|${first.height}|${first.weight}|${first.palletEnabled}`;
    const rule = getPackagingPalletRule(first.packagingType);
    if (
      first.palletEnabled &&
      !rule.integratedPallet &&
      !(isDrumPkg && useMixedDrumPallet) &&
      lastAutoPalletKeyRef.current !== autoPalletKey
    ) {
      lastAutoPalletKeyRef.current = autoPalletKey;
      const spec = containerSpecs[shipment.containerType] || containerSpecs["20GP"];
      const evalTotal = (pL: number, pW: number, pH: number, pWeight: number) => {
        const cap = calculateFullContainerCapacity(
          shipment.containerType,
          { ...first, palletLength: pL, palletWidth: pW, palletHeight: pH, palletWeight: pWeight },
          fclOptions,
        );
        const floorLayout = computeContainerLayerSlots(spec.innerL, spec.innerW, pL, pW);
        const corner =
          cap.limitingFactor !== "weight"
            ? computePalletCornerFill(floorLayout.pockets, first.length, first.width)
            : { itemSlots: [], skids: [] };
        return Math.min(cap.maxPackagesByWeight, cap.maxPackages + corner.itemSlots.length * cap.layers);
      };
      const currentTotal = evalTotal(
        Math.max(40, first.palletLength || 120),
        Math.max(40, first.palletWidth || 100),
        Math.max(5, first.palletHeight || 15),
        Math.max(1, first.palletWeight || 20),
      );
      let bestPreset = null as (typeof PALLET_PRESETS)[number] | null;
      let bestTotal = currentTotal;
      for (const preset of PALLET_PRESETS) {
        const minMargin = rule.onePackagePerPallet ? 10 : 0;
        const pL = Math.max(preset.length, Math.min(spec.innerL, first.length + minMargin));
        const pW = Math.max(preset.width, Math.min(spec.innerW, first.width + minMargin));
        const candidateTotal = evalTotal(pL, pW, preset.height, preset.tareWeight);
        if (candidateTotal > bestTotal) {
          bestTotal = candidateTotal;
          bestPreset = { ...preset, length: pL, width: pW };
        }
      }
      if (bestPreset) {
        updateLineItems([
          {
            ...first,
            palletLength: bestPreset.length,
            palletWidth: bestPreset.width,
            palletHeight: bestPreset.height,
            palletWeight: bestPreset.tareWeight,
          },
          ...shipment.lineItems.slice(1),
        ]);
        return;
      }
    }
    applyFclToPrimary(shipment.containerType);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    loadMode,
    shipment.lineItems.length,
    primaryLayoutKey,
    shipment.containerType,
    fieldCorrectionPct,
    cscPayloadKg,
    cylinderMethod,
    allowLayFlat,
    allowIbcDoubleStack,
    useMixedDrumPallet,
  ]);
  const displayContainer = (() => {
    if (loadMode !== "fcl" || shipment.lineItems.length !== 1) return container;
    const first = shipment.lineItems[0];
    const spec = containerSpecs[shipment.containerType] || containerSpecs["20GP"];
    const actualFloorPallets = first.palletEnabled
      ? Math.max(container.palletSlotsPerContainer, first.palletCount)
      : container.palletSlotsPerContainer;
    const pkgCount =
      first.quantityUnit === "MT"
        ? Math.ceil((first.quantity * 1000) / Math.max(0.1, first.weight || 1))
        : first.quantityUnit === "kg"
          ? Math.ceil(first.quantity / Math.max(0.1, first.weight || 1))
          : Math.ceil(first.quantity);
    const maxPayload = cscPayloadKg > 0 ? cscPayloadKg : spec.weight;
    return {
      ...container,
      containers: 1,
      byVolume: 1,
      byWeight: 1,
      byPallet: 1,
      palletSlotsPerContainer: actualFloorPallets,
      packagesPerContainer: pkgCount,
      weight: maxPayload,
      volumeUtilization: spec.volume > 0 ? (container.totalVolume / spec.volume) * 100 : 0,
      weightUtilization: maxPayload > 0 ? (container.totalWeight / maxPayload) * 100 : 0,
    };
  })();

  const overload = displayContainer.weightUtilization > 100 || displayContainer.volumeUtilization > 100;
  const limitingReason =
    displayContainer.byPallet > Math.max(displayContainer.byVolume, displayContainer.byWeight)
      ? `Pallet meminta ${displayContainer.byPallet}`
      : displayContainer.byVolume > displayContainer.byWeight
        ? `Volume meminta ${displayContainer.byVolume}`
        : displayContainer.byWeight > 1
        ? `Berat meminta ${displayContainer.byWeight}`
        : "1 kontainer cukup";
  return (
    <div className="module-stack">
      <section className={`load-result load-result-hero ${overload ? "overload" : ""}`}>
        <div className="load-result-head">
          <div className="load-result-title">
            <span className="eyebrow light">ESTIMASI MUATAN KONTAINER</span>
            <small>
              Ringkasan kapasitas per unit {shipment.containerType} ({container.name}) dan kebutuhan total pengapalan
            </small>
          </div>
          <StatusPill tone={overload ? "amber" : "green"}>
            {overload ? "Melebihi batas kapasitas" : "Dalam batas kapasitas terhitung"}
          </StatusPill>
        </div>

        <div className="load-hero-main">
          <div className="container-visual">
            <div className="container-shell">
              <div
                className="container-fill"
                style={{ width: `${Math.min(100, displayContainer.volumeUtilization)}%` }}
              >
                <span>{displayContainer.volumeUtilization.toFixed(0)}%</span>
              </div>
              <div className="container-lines">
                <i />
                <i />
                <i />
                <i />
              </div>
            </div>
            <div className="container-end">
              <span>{shipment.containerType}</span>
              <small>{container.name}</small>
            </div>
          </div>

          <div className="load-numbers">
            <div>
              <span>KEMASAN / KONTAINER</span>
              <strong>{formatNumber(displayContainer.packagesPerContainer, 0)}</strong>
              <small>{displayContainer.primaryPackagingType || shipment.packageType}</small>
            </div>
            <div>
              <span>TOTAL VOLUME</span>
              <strong>
                {formatNumber(displayContainer.totalVolume, 1)} <small>m³</small>
              </strong>
              <small>Kapasitas {formatNumber(displayContainer.volume, 1)} m³ / unit</small>
            </div>
            <div>
              <span>BERAT MUATAN</span>
              <strong>
                {formatNumber(displayContainer.totalWeight, 0)} <small>kg</small>
              </strong>
              <small>Batas {formatNumber(displayContainer.weight / 1000, 1)} ton / unit</small>
            </div>
            <div>
              <span>ESTIMASI KONTAINER</span>
              <strong>
                {displayContainer.containers} <small>unit</small>
              </strong>
              <small>{limitingReason}</small>
            </div>
          </div>
        </div>

        <div className="load-simulation-strip">
          <div>
            <span>VOLUME PRODUK</span>
            <b>{formatNumber(container.productVolume, 2)} m³</b>
          </div>
          <div>
            <span>VOLUME PALLET</span>
            <b>{formatNumber(container.palletVolume, 2)} m³</b>
          </div>
          <div>
            <span>BERAT NET</span>
            <b>{formatNumber(container.netWeight, 0)} kg</b>
          </div>
          <div>
            <span>BERAT SUSUT</span>
            <b>{formatNumber(container.shrinkageLoss, 0)} kg</b>
          </div>
          <div>
            <span>POSISI PALLET</span>
            <b>
              {displayContainer.palletSlotsPerContainer > 0
                ? `${displayContainer.palletCount} / ${displayContainer.palletSlotsPerContainer * displayContainer.containers}`
                : "—"}
            </b>
          </div>
        </div>
      </section>

      {/* Full-width Line Items Table so product columns breathe comfortably */}
      <section className="panel panel-padding cargo-details-panel">
        <SectionTitle
          eyebrow="DAFTAR PRODUK"
          title="Rincian komoditas & kuantitas muatan"
          description={
            loadMode === "fcl"
              ? "Mode FCL menghitung otomatis kapasitas penuh maksimal 1 kontainer tanpa perlu mengisi QTY manual."
              : "Mode LCL / Campuran untuk mengisi QTY manual saat mengirim sebagian kontainer atau mencampur beberapa barang."
          }
        />
        <div className={`cargo-input-toolbar ${loadMode === "fcl" ? "cargo-input-toolbar-fcl" : ""}`}>
          <div className="field">
            <span className="field-label">Mode muatan</span>
            <div className="cargo-mode-switch" role="group" aria-label="Mode muatan">
              <button
                type="button"
                className={loadMode === "fcl" ? "active" : ""}
                onClick={() => {
                  setLoadMode("fcl");
                  applyFclToPrimary(shipment.containerType);
                }}
              >
                FCL · 1 Kontainer
              </button>
              <button
                type="button"
                className={loadMode === "lcl" ? "active" : ""}
                onClick={() => setLoadMode("lcl")}
              >
                LCL / Campuran
              </button>
            </div>
          </div>
          <SelectField
            label="Tipe kontainer"
            value={shipment.containerType}
            onChange={(value) => {
              const nextType = value as Shipment["containerType"];
              update("containerType", nextType);
              if (loadMode === "fcl") {
                applyFclToPrimary(nextType);
              }
            }}
          >
            <option value="20GP">20&apos; Dry (590 × 235,2 × 239,5 cm)</option>
            <option value="40GP">40&apos; Dry (1203,2 × 235,2 × 239,5 cm)</option>
            <option value="40HC">40&apos; High Cube (1203,2 × 235 × 270 cm)</option>
            <option value="45HC">45&apos; High Cube (1355,6 × 235,2 × 270 cm)</option>
            <option value="20RF">20&apos; Reefer (545 × 228 × 215,9 cm)</option>
            <option value="40RF">40&apos; Reefer HC (1159,9 × 229 × 242,5 cm)</option>
          </SelectField>
          {loadMode === "fcl" && (
            <>
              <SelectField
                label="Koreksi lapangan"
                value={String(fieldCorrectionPct)}
                onChange={(value) => {
                  const val = Number(value);
                  setFieldCorrectionPct(val);
                  applyFclToPrimary(shipment.containerType, val, cscPayloadKg, cylinderMethod);
                }}
              >
                <option value="0">0% (Teoretis)</option>
                <option value="5">-5% (Standar)</option>
                <option value="8">-8% (Ketat)</option>
                <option value="10">-10% (Konservatif)</option>
              </SelectField>
              <label className="field">
                <span className="field-label">Plat CSC (kg)</span>
                <div className="input-shell">
                  <input
                    type="number"
                    min="0"
                    placeholder={String(containerSpecs[shipment.containerType].weight)}
                    value={cscPayloadKg || ""}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      setCscPayloadKg(val);
                      applyFclToPrimary(shipment.containerType, fieldCorrectionPct, val, cylinderMethod);
                    }}
                  />
                </div>
              </label>
            </>
          )}
        </div>
        <LineItemsEditor
          items={shipment.lineItems}
          updateItems={updateLineItems}
          currency={shipment.currency}
          containerType={shipment.containerType}
          loadMode={loadMode}
          onAddItemSwitchToLcl={() => setLoadMode("lcl")}
          onOpenCatalog={() => navigate("products")}
        />
        {loadMode === "fcl" && shipment.lineItems[0] && (() => {
          const fcl = calculateFullContainerCapacity(shipment.containerType, shipment.lineItems[0], fclOptions);
          const v6Matrix = evaluateAllContainersV6(shipment.lineItems[0], fclOptions);
          const pkgLower = (shipment.lineItems[0].packagingType || "").toLowerCase();
          const isCyl = pkgLower.includes("drum") || pkgLower.includes("pail") || pkgLower.includes("roll") || pkgLower.includes("gulung");
          const isIbc = !pkgLower.includes("jumbo") && !pkgLower.includes("fibc") && pkgLower.includes("ibc");
          const canLayFlat = !isCyl && !isIbc && !pkgLower.includes("jumbo") && !pkgLower.includes("fibc") && !shipment.lineItems[0].palletEnabled;
          return (
            <div className="fcl-summary-card">
              <div className="fcl-summary-head">
                <div className="fcl-summary-title">
                  <span className="fcl-formula-badge">{fcl.statusLabel}</span>
                  {fcl.isTheoreticalTight && (
                    <span className="fcl-formula-badge" style={{ background: "#fef3c7", color: "#92400e", borderColor: "#f59e0b" }}>
                      Teoretis (Celah Sempit)
                    </span>
                  )}
                  <span>{fcl.formulaLabel}</span>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
                  {canLayFlat && (
                    <label className="fcl-inline-select" style={{ cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={allowLayFlat}
                        onChange={(e) => {
                          const val = e.target.checked;
                          setAllowLayFlat(val);
                          applyFclToPrimary(shipment.containerType, fieldCorrectionPct, cscPayloadKg, cylinderMethod, val, allowIbcDoubleStack);
                        }}
                      />
                      <span>Boleh direbahkan</span>
                    </label>
                  )}
                  {isIbc && (
                    <label className="fcl-inline-select" style={{ cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={allowIbcDoubleStack}
                        onChange={(e) => {
                          const val = e.target.checked;
                          setAllowIbcDoubleStack(val);
                          applyFclToPrimary(shipment.containerType, fieldCorrectionPct, cscPayloadKg, cylinderMethod, allowLayFlat, val);
                        }}
                      />
                      <span>IBC 2 tingkat bersyarat</span>
                    </label>
                  )}
                  {isCyl && shipment.lineItems[0].palletEnabled && (
                    <label className="fcl-inline-select" style={{ cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={useMixedDrumPallet}
                        onChange={(e) => {
                          const val = e.target.checked;
                          setUseMixedDrumPallet(val);
                          applyFclToPrimary(shipment.containerType, fieldCorrectionPct, cscPayloadKg, cylinderMethod, allowLayFlat, allowIbcDoubleStack, val);
                        }}
                      />
                      <span>Campur Standar V6 (120×120 + 120×80)</span>
                    </label>
                  )}
                  {isCyl && !shipment.lineItems[0].palletEnabled && (
                    <label className="fcl-inline-select">
                      <span>Cara muat:</span>
                      <select
                        value={cylinderMethod}
                        onChange={(e) => {
                          const val = e.target.value as "forklift_grid" | "manual_zigzag";
                          setCylinderMethod(val);
                          applyFclToPrimary(shipment.containerType, fieldCorrectionPct, cscPayloadKg, val, allowLayFlat, allowIbcDoubleStack);
                        }}
                      >
                        <option value="forklift_grid">Forklift (Grid Lurus)</option>
                        <option value="manual_zigzag">Manual / Clamp (Zig-Zag)</option>
                      </select>
                    </label>
                  )}
                </div>
              </div>
              {fcl.tightClearanceNote && (
                <p style={{ margin: "6px 0 0", fontSize: 12, color: "#b45309" }}>
                  ⚠ {fcl.tightClearanceNote}
                </p>
              )}
              <div className="fcl-kpi-grid">
                <div>
                  <span>BATAS RUANG</span>
                  <b>{formatNumber(fcl.maxPackagesBySpace)} kemasan</b>
                </div>
                <div>
                  <span>BATAS BERAT (CSC)</span>
                  <b>{formatNumber(fcl.maxPackagesByWeight)} kemasan</b>
                </div>
                <div>
                  <span>MAKSIMAL TEORETIS</span>
                  <b>{formatNumber(fcl.maxPackages)} kemasan</b>
                  <small>{formatNumber(fcl.maxWeightMT, 2)} ton · VGM {formatNumber(fcl.vgmKg)} kg</small>
                </div>
                <div className="fcl-kpi-highlight">
                  <span>TARGET AMAN ({fieldCorrectionPct > 0 ? `-${fieldCorrectionPct}%` : "0%"})</span>
                  <b>{formatNumber(fcl.safeFieldPackages)} kemasan</b>
                  <small>{formatNumber(fcl.safeFieldWeightMT, 2)} ton · Dunnage {fcl.dunnageKg} kg</small>
                </div>
              </div>
              <details className="fcl-field-guide">
                <summary>Perbandingan 6 Kontainer &amp; Cara Muat Maksimum (Panduan V6 Bab 11)</summary>
                <div style={{ overflowX: "auto", marginTop: 8 }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                    <thead>
                      <tr style={{ textAlign: "left", borderBottom: "1px solid #cbd5e1", color: "#475569" }}>
                        <th style={{ padding: "6px 8px" }}>Kontainer</th>
                        <th style={{ padding: "6px 8px" }}>Tanpa Palet</th>
                        <th style={{ padding: "6px 8px" }}>Palet Terbaik</th>
                        <th style={{ padding: "6px 8px" }}>Tertinggi</th>
                        <th style={{ padding: "6px 8px" }}>Pembatas</th>
                        <th style={{ padding: "6px 8px" }}>VGM (kg)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {v6Matrix.map((row) => (
                        <tr
                          key={row.containerType}
                          style={{
                            borderBottom: "1px solid #e2e8f0",
                            background: row.containerType === shipment.containerType ? "#eff6ff" : "transparent",
                            fontWeight: row.containerType === shipment.containerType ? 600 : 400,
                          }}
                        >
                          <td style={{ padding: "6px 8px" }}>{row.containerName}</td>
                          <td style={{ padding: "6px 8px" }}>
                            {formatNumber(row.looseMax)} {row.looseLimiting === "weight" ? "B" : ""}
                          </td>
                          <td style={{ padding: "6px 8px" }}>
                            {formatNumber(row.palletMax)} {row.palletLimiting === "weight" ? "B" : ""} · <small>{row.palletLabel}</small>
                          </td>
                          <td style={{ padding: "6px 8px" }}>
                            {formatNumber(row.bestMax)}{row.isTheoreticalTight ? " (Teoretis)" : ""}
                          </td>
                          <td style={{ padding: "6px 8px" }}>
                            {row.bestLimiting === "weight" ? "Berat" : "Ruang"}
                          </td>
                          <td style={{ padding: "6px 8px" }}>{formatNumber(row.bestVgmKg)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
              <details className="fcl-field-guide">
                <summary>Panduan Uji Lapangan, VGM (SOLAS) &amp; Pusat Gravitasi (CTU Code)</summary>
                <p>
                  Mengacu <b>Panduan Muatan Kontainer V6</b>: tinggi efektif <b>{fcl.effectiveHeightCm} cm</b> (dry/HC: dalam − 15 cm; reefer: garis batas muat), dunnage <b>{fcl.dunnageKg} kg</b>, tara kontainer <b>{formatNumber(fcl.tareKg)} kg</b> (estimasi <b>VGM {formatNumber(fcl.vgmKg)} kg</b>). Toleransi pusat gravitasi <b>CTU Code</b>: memanjang <b>±{fcl.cogToleranceLCm} cm</b>, melintang <b>±{fcl.cogToleranceWCm} cm</b> (≤ 60% massa di setengah panjang kontainer). Palet kayu solid wajib stempel <b>ISPM 15</b>; isi celah &gt; 15 cm dengan airbag/balok.
                </p>
              </details>
            </div>
          );
        })()}
        <div className="row-actions cargo-panel-actions">
          <button type="button" className="ghost-button" onClick={() => navigate("documents")}>
            <FileText size={14} /> Lihat Packing List
          </button>
          <button type="button" className="save-button" onClick={() => navigate("shipment")}>
            <Truck size={14} /> Lanjut ke Logistik &amp; Kontainer <ArrowUpRight size={14} />
          </button>
        </div>
      </section>

      <Container3DSimulator
        shipment={shipment}
        container={container}
        loadMode={loadMode}
        fclOptions={fclOptions}
      />

      <div className="content-grid two-thirds">
        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <span className="eyebrow">CAPACITY USAGE</span>
              <h3>Utilisasi per kontainer</h3>
            </div>
            <span className="muted-note">{displayContainer.name}</span>
          </div>
          <UsageBar
            label="Volume"
            value={displayContainer.volumeUtilization}
            detail={`${formatNumber(displayContainer.totalVolume, 1)} dari ${formatNumber(displayContainer.volume * displayContainer.containers, 1)} m³`}
            tone="saffron"
          />
          <UsageBar
            label="Berat kotor"
            value={displayContainer.weightUtilization}
            detail={`${formatNumber(displayContainer.totalWeight, 0)} dari ${formatNumber((displayContainer.weight * displayContainer.containers) / 1000, 1)} ton`}
            tone="mint"
          />
          <div className={`load-alert ${overload ? "warning" : "ok"}`}>
            {overload ? <ArrowDownRight size={17} /> : <Check size={17} />}
            <span>
              <b>
                {overload ? "Kapasitas melebihi batas" : "Kapasitas muatan aman"}
              </b>
              <small>
                {overload
                  ? "Sesuaikan kuantitas atau gunakan lebih dari 1 kontainer."
                  : displayContainer.byPallet > Math.max(displayContainer.byVolume, displayContainer.byWeight)
                    ? `Jumlah kontainer mengikuti posisi pallet: ${displayContainer.palletSlotsPerContainer} pallet per lantai kontainer.`
                    : "Berat kotor dan volume berada dalam batas aman kontainer."}
              </small>
            </span>
          </div>
        </section>

        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <span className="eyebrow">5 ATURAN EMAS EKSPOR</span>
              <h3>Standar Pallet &amp; Stuffing</h3>
            </div>
            <PenLine size={16} className="panel-spark" />
          </div>
          <div className="packing-notes">
            <div>
              <span className="note-number">01</span>
              <p><b>Wajib Stempel ISPM 15:</b> Seluruh pallet, kayu pengganjal (dunnage/chock), dan peti kayu wajib Heat Treatment / fumigasi bercap resmi ISPM 15.</p>
            </div>
            <div>
              <span className="note-number">02</span>
              <p><b>Dilarang Overhang:</b> Panjang dan lebar susunan kemasan tidak boleh melewati tepi pallet (overhang menurunkan 30% kekuatan topang).</p>
            </div>
            <div>
              <span className="note-number">03</span>
              <p><b>Batas Tinggi Pintu Kontainer:</b> Maksimal susun <b>{containerSpecs[shipment.containerType].maxDoorHeightCm / 100} m</b> untuk {shipment.containerType} (pallet + tumpukan barang) agar tidak tersangkut pintu.</p>
            </div>
            <div>
              <span className="note-number">04</span>
              <p><b>Distribusi Beban Seimbang:</b> Barang terberat di lapisan paling bawah; bagi beban merata kiri-kanan dan depan-belakang kontainer.</p>
            </div>
            <div>
              <span className="note-number">05</span>
              <p><b>Kontrol Kelembapan:</b> Gunakan pallet kering (kiln dry, kadar air &le; 20%) dan pasang container desiccant untuk mencegah container rain.</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function Container3DSimulator({
  shipment,
  container,
  loadMode,
  fclOptions,
}: {
  shipment: Shipment;
  container: ContainerCalc;
  loadMode: "fcl" | "lcl";
  fclOptions?: {
    fieldCorrectionPct?: number;
    maxPayloadOverrideKg?: number;
    cylinderMethod?: "auto" | "forklift_grid" | "manual_zigzag";
    allowLayFlat?: boolean;
    allowIbcDoubleStack?: boolean;
    useMixedDrumPallet?: boolean;
  };
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ThreeEngine | null>(null);
  const [view, setView] = useState<"iso" | "side" | "top">("iso");
  const [webglError, setWebglError] = useState<boolean>(false);

  const resetView = () => {
    setView("iso");
    const engine = engineRef.current;
    if (!engine) return;
    engine.camera.position.set(container.innerL * 0.95, container.innerH * 1.1, container.innerW * 1.75);
    engine.controls.target.set(0, container.innerH * 0.3, 0);
    engine.controls.update();
  };

  const palette: Record<string, number> = {
    "Karton box": 0xf2b84b,
    "Karung goni": 0xc8914c,
    Drum: 0x5ca6bd,
    Sack: 0x8fbd8d,
    "Crate kayu": 0xb87548,
    "IBC Tank": 0x3b82f6,
    "Kemasan custom": 0x9d7bd9,
  };
  const items = useMemo(
    () => shipment.lineItems.map((item) => ({ ...emptyLineItem, ...item })),
    [shipment.lineItems],
  );
  const primaryFcl = useMemo(() => {
    const first = items[0];
    return first ? calculateFullContainerCapacity(shipment.containerType, first, fclOptions) : null;
  }, [items, shipment.containerType, fclOptions]);
  const fullLayerOpt = useMemo(() => {
    const first = items[0];
    if (!first) return null;
    const spec = containerSpecs[shipment.containerType] || containerSpecs["20GP"];
    const opt = computeContainerLayerSlots(container.innerL, container.innerW, first.length, first.width);
    const pkgLower = (first.packagingType || "").toLowerCase();
    const isSack = pkgLower.includes("karung") || pkgLower.includes("goni") || pkgLower.includes("sack");
    const kComp = isSack && !pkgLower.includes("terkompresi") && !pkgLower.includes("pressed") ? 0.85 : 1;
    const effItemH = Math.max(5, first.height * kComp);
    const maxLayers = Math.max(1, Math.floor(spec.effectiveHeightCm / effItemH));
    const allowStanding = !pkgLower.includes("drum") && !pkgLower.includes("ibc") && !pkgLower.includes("jumbo") && !pkgLower.includes("fibc");
    const standingSlots = allowStanding
      ? computeStandingPocketItems(opt.pockets, spec.effectiveHeightCm, first.length, first.width, effItemH)
      : [];
    return { ...opt, maxLayers, standingSlots };
  }, [container.innerL, container.innerW, items, shipment.containerType]);
  const fclVisualMaxPackages = useMemo(() => {
    if (loadMode !== "fcl" || !primaryFcl) return null;
    const first = items[0];
    const hasActivePallet = Boolean(
      first?.palletEnabled &&
        first?.palletCount > 0 &&
        !getPackagingPalletRule(first.packagingType).integratedPallet,
    );
    if (
      items.length === 1 &&
      !hasActivePallet &&
      primaryFcl.layoutMode !== "cylinder_zigzag" &&
      primaryFcl.layoutMode !== "cylinder_grid" &&
      primaryFcl.layoutMode !== "ibc_unit" &&
      primaryFcl.layoutMode !== "jumbo_bag" &&
      primaryFcl.limitingFactor !== "weight" &&
      fullLayerOpt
    ) {
      return Math.min(
        primaryFcl.maxPackagesByWeight,
        fullLayerOpt.slots.length * fullLayerOpt.maxLayers + fullLayerOpt.standingSlots.length,
      );
    }
    if (
      items.length === 1 &&
      hasActivePallet &&
      fclOptions?.useMixedDrumPallet &&
      (first?.packagingType || "").toLowerCase().includes("drum")
    ) {
      const mix = computeMixedDrumFloorPlan(container.innerL, container.innerW, shipment.containerType, first!.length, first!.width);
      return Math.min(primaryFcl.maxPackagesByWeight, mix.itemSlots.length * primaryFcl.layers);
    }
    if (
      items.length === 1 &&
      hasActivePallet &&
      primaryFcl.limitingFactor !== "weight"
    ) {
      const pL = Math.max(40, first!.palletLength || 120);
      const pW = Math.max(40, first!.palletWidth || 100);
      const isCustom117 = Math.abs(pL - 117) <= 1 && Math.abs(pW - 117) <= 1;
      const isDrumPkg = (first!.packagingType || "").toLowerCase().includes("drum");
      if (!isCustom117 && !isDrumPkg) {
        const mixed = solveMixedStandardPalletFloor(container.innerL, container.innerW, first!.length, first!.width, true);
        const mixedSpace = mixed.totalPerLayer * primaryFcl.layers;
        if (mixedSpace > primaryFcl.maxPackagesBySpace) {
          const spec = containerSpecs[shipment.containerType] || containerSpecs["20GP"];
          const maxPayload =
            fclOptions?.maxPayloadOverrideKg && fclOptions.maxPayloadOverrideKg > 0
              ? fclOptions.maxPayloadOverrideKg
              : spec.weight;
          const weightCap = Math.floor(Math.max(0, maxPayload - mixed.palletCountPerFloor * 20 - 50) / Math.max(0.1, first!.weight || 1));
          return Math.min(mixedSpace, weightCap);
        }
      }
    }
    return primaryFcl.maxPackages;
  }, [fullLayerOpt, items, loadMode, primaryFcl]);
  const totalPackageCount = useMemo(
    () =>
      items.reduce((total, item) => {
        if (loadMode === "fcl" && fclVisualMaxPackages !== null) return fclVisualMaxPackages;
        if (item.quantityUnit === "MT") return total + Math.ceil((item.quantity * 1000) / Math.max(0.1, item.weight || 1));
        if (item.quantityUnit === "kg") return total + Math.ceil(item.quantity / Math.max(0.1, item.weight || 1));
        return total + item.quantity;
      }, 0),
    [fclVisualMaxPackages, items, loadMode],
  );
  const previewUnits = Math.min(6000, totalPackageCount);
  const visualPalletPlan = useMemo(() => {
    const palletItem = items.find(
      (item) => item.palletEnabled && item.palletCount > 0 && !getPackagingPalletRule(item.packagingType).integratedPallet,
    );
    if (!palletItem) return null;
    if (
      loadMode === "fcl" &&
      items.length === 1 &&
      fclOptions?.useMixedDrumPallet &&
      palletItem.packagingType.toLowerCase().includes("drum")
    ) {
      const mix = computeMixedDrumFloorPlan(container.innerL, container.innerW, shipment.containerType, palletItem.length, palletItem.width);
      const tiers = Math.max(1, Math.floor((containerSpecs[shipment.containerType].effectiveHeightCm - 2) / (palletItem.height + 15)));
      return {
        pL: 120,
        pW: 100,
        palletPositions: [] as PalletSlotOffset[],
        mixedPallets: mix.pallets,
        mixedItemSlots: mix.itemSlots,
        mixedLabel: mix.label,
        cornerFill: { itemSlots: [], skids: [] },
        palletsPerFloor: mix.pallets.length,
        slotsPerPallet: Math.round(mix.itemSlots.length / Math.max(1, mix.pallets.length)),
        packagesPerLayer: mix.itemSlots.length,
        layersUsed: tiers,
        maxLayersByHeight: tiers,
      };
    }
    const pL = Math.max(40, palletItem.palletLength || 120);
    const pW = Math.max(40, palletItem.palletWidth || 100);
    const isCustom117 = Math.abs(pL - 117) <= 1 && Math.abs(pW - 117) <= 1;
    const isDrumPkg = palletItem.packagingType.toLowerCase().includes("drum");
    const floorLayout = computeContainerLayerSlots(container.innerL, container.innerW, pL, pW);
    const targetFloorPallets = standardFloorPallets(shipment.containerType, pL, pW);
    const palletPositions = floorLayout.slots.slice(0, targetFloorPallets);
    const slotsPerPallet = computePalletLayerSlots(pL, pW, palletItem.length, palletItem.width).length;
    const uniformPerLayer = Math.max(1, palletPositions.length) * slotsPerPallet;

    if (loadMode === "fcl" && items.length === 1 && !isCustom117 && !isDrumPkg) {
      const mixed = solveMixedStandardPalletFloor(container.innerL, container.innerW, palletItem.length, palletItem.width, true);
      if (mixed.pallets.length > 0 && mixed.totalPerLayer > uniformPerLayer) {
        const mixedItemSlots: PalletSlotOffset[] = [];
        for (const mp of mixed.pallets) {
          const localSlots = computePalletLayerSlots(mp.pL, mp.pW, palletItem.length, palletItem.width);
          for (const ls of localSlots) {
            mixedItemSlots.push({ x: mp.x + ls.x, z: mp.z + ls.z, rotated: ls.rotated });
          }
        }
        const packagesPerLayer = Math.max(1, mixedItemSlots.length);
        const layersUsed = Math.max(1, Math.ceil(Math.min(previewUnits, totalPackageCount) / packagesPerLayer));
        const maxLayersByHeight = Math.max(
          1,
          Math.floor((Math.min(container.innerH, containerSpecs[shipment.containerType].doorHeightCm) - (palletItem.palletHeight || 15)) / Math.max(1, palletItem.height)),
        );
        return {
          pL,
          pW,
          palletPositions: [] as PalletSlotOffset[],
          mixedPallets: mixed.pallets,
          mixedItemSlots,
          mixedLabel: mixed.label,
          cornerFill: { itemSlots: [], skids: [] },
          palletsPerFloor: mixed.pallets.length,
          slotsPerPallet: Math.round(packagesPerLayer / Math.max(1, mixed.pallets.length)),
          packagesPerLayer,
          layersUsed,
          maxLayersByHeight,
        };
      }
    }

    const cornerFill: { itemSlots: PalletSlotOffset[]; skids: CornerSkid[] } = { itemSlots: [], skids: [] };
    const palletsPerFloor = Math.max(1, palletPositions.length);
    const packagesPerLayer = Math.max(1, palletsPerFloor * slotsPerPallet);
    const layersUsed = Math.max(1, Math.ceil(Math.min(previewUnits, totalPackageCount) / packagesPerLayer));
    const maxLayersByHeight = Math.max(
      1,
      Math.floor((Math.min(container.innerH, containerSpecs[shipment.containerType].doorHeightCm) - (palletItem.palletHeight || 15)) / Math.max(1, palletItem.height)),
    );
    return { pL, pW, palletPositions, cornerFill, palletsPerFloor, slotsPerPallet, packagesPerLayer, layersUsed, maxLayersByHeight };
  }, [container.innerH, container.innerL, container.innerW, items, loadMode, previewUnits, shipment.containerType, totalPackageCount]);

  useEffect(() => {
    if (!mountRef.current) return;
    const mount = mountRef.current;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      setWebglError(true);
      return;
    }
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1322);
    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, mount.clientWidth) / Math.max(1, mount.clientHeight),
      1,
      5000,
    );
    camera.position.set(container.innerL * 0.95, container.innerH * 1.1, container.innerW * 1.75);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(Math.max(1, mount.clientWidth), Math.max(1, mount.clientHeight));
    mount.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.target.set(0, container.innerH * 0.3, 0);
    scene.add(new THREE.AmbientLight(0xffffff, 1.35));
    const light = new THREE.DirectionalLight(0xfff4d6, 1.7);
    light.position.set(container.innerL, container.innerH * 2, container.innerW);
    scene.add(light);
    const cargoGroup = new THREE.Group();
    scene.add(cargoGroup);
    engineRef.current = { scene, camera, renderer, controls, cargoGroup };
    const resize = () => {
      if (!mountRef.current) return;
      camera.aspect =
        Math.max(1, mountRef.current.clientWidth) / Math.max(1, mountRef.current.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(
        Math.max(1, mountRef.current.clientWidth),
        Math.max(1, mountRef.current.clientHeight),
      );
    };
    const observer = new ResizeObserver(resize);
    observer.observe(mount);
    let frame = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      engineRef.current = null;
    };
  }, [container.innerL, container.innerW, container.innerH]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    while (engine.cargoGroup.children.length) {
      engine.cargoGroup.remove(engine.cargoGroup.children[0]);
    }
    const { innerL: cL, innerW: cW, innerH: cH } = container;
    const spec = containerSpecs[shipment.containerType];
    const frame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(cL, cH, cW)),
      new THREE.LineBasicMaterial({ color: 0x3b82f6 }),
    );
    frame.position.set(0, cH / 2, 0);
    engine.cargoGroup.add(frame);
    const floor = createContainerFloorGrid(cL, cW);
    floor.position.y = 0.5;
    engine.cargoGroup.add(floor);
    const primaryRotated = primaryFcl?.rotated ?? false;
    const cellL = Math.max(10, ...items.map((item) => (primaryRotated ? item.width : item.length)));
    const cellW = Math.max(10, ...items.map((item) => (primaryRotated ? item.length : item.width)));
    const cellH = Math.max(
      5,
      ...items.map((item) => {
        const lower = (item.packagingType || "").toLowerCase();
        const isSackType =
          !lower.includes("jumbo") &&
          !lower.includes("fibc") &&
          (lower.includes("karung") || lower.includes("goni") || lower.includes("sack"));
        const k = isSackType && !lower.includes("terkompresi") && !lower.includes("pressed") ? 0.85 : 1;
        return item.height * k;
      }),
    );
    const palletItems = items.filter(
      (item) => item.palletEnabled && item.palletCount > 0 && !getPackagingPalletRule(item.packagingType).integratedPallet,
    );
    const hasPallet = palletItems.length > 0;
    const middleInterval = hasPallet
      ? Math.max(0, ...palletItems.map((item) => getPackagingPalletRule(item.packagingType).middlePalletInterval))
      : 0;
    const needsMiddlePallet = middleInterval > 0;
    const baseLift = hasPallet
      ? Math.max(8, ...palletItems.map((item) => item.palletHeight || 15))
      : 0;
    const safeDoorH = hasPallet ? spec.doorHeightCm - 10 : spec.doorHeightCm;
    const fitL = Math.max(1, Math.floor(cL / cellL));
    const fitW = Math.max(1, Math.floor(cW / cellW));
    const fitH = needsMiddlePallet
      ? Math.max(1, Math.floor(Math.min(spec.effectiveHeightCm, safeDoorH) / (cellH + baseLift / middleInterval)))
      : hasPallet
        ? Math.max(1, Math.floor(Math.max(1, Math.min(spec.effectiveHeightCm, safeDoorH) - baseLift) / cellH))
        : Math.max(1, Math.floor(spec.effectiveHeightCm / cellH));
    let slot = 0;
    let maxOccupiedLayer = -1;
    let effectiveItemHeight = cellH;
    const juteTexture = createJuteWeaveTexture();
    const layerYOffset = (layer: number, itemH: number) => {
      const middlePalletsBelow =
        hasPallet && middleInterval > 0 ? Math.floor(layer / middleInterval) : 0;
      return baseLift + middlePalletsBelow * baseLift + itemH * layer;
    };

    items.forEach((item) => {
      const itemPkgCount =
        loadMode === "fcl" && fclVisualMaxPackages !== null
          ? fclVisualMaxPackages
          : item.quantityUnit === "MT"
            ? Math.ceil((item.quantity * 1000) / Math.max(0.1, item.weight || 1))
            : item.quantityUnit === "kg"
              ? Math.ceil(item.quantity / Math.max(0.1, item.weight || 1))
              : item.quantity;
      const itemUnits = Math.min(itemPkgCount, Math.max(0, previewUnits - slot));
      if (itemUnits <= 0) return;
      const pkgLower = item.packagingType.toLowerCase();
      const isSack = pkgLower.includes("karung") || pkgLower.includes("goni") || pkgLower.includes("sack");
      const itemColor =
        palette[item.packagingType] ||
        (pkgLower.includes("drum")
          ? palette.Drum
          : isSack
            ? palette["Karung goni"]
            : pkgLower.includes("ibc")
              ? palette["IBC Tank"]
              : pkgLower.includes("crate")
                ? palette["Crate kayu"]
                : palette["Karton box"]);
      const itemGeometryNormal = createCargoGeometry(item, false);
      const itemGeometryRotated = createCargoGeometry(item, true);
      const itemMaterial = isSack
        ? new THREE.MeshStandardMaterial({
            color: itemColor,
            map: juteTexture,
            roughness: 0.92,
            metalness: 0.02,
            transparent: true,
            opacity: 0.95,
          })
        : new THREE.MeshLambertMaterial({
            color: itemColor,
            transparent: true,
            opacity: 0.86,
          });
      const baseItemHeight = cellH;
      effectiveItemHeight = baseItemHeight;
      const effItemL = primaryRotated ? item.width : item.length;
      const effItemW = primaryRotated ? item.length : item.width;
      const isZigZag = loadMode === "fcl" && primaryFcl?.layoutMode === "cylinder_zigzag" && !hasPallet;
      const zigD = Math.max(1, Math.min(effItemL, effItemW));
      const zigRows = isZigZag ? Math.max(1, 1 + Math.floor((cW - zigD) / (0.866 * zigD))) : fitW;
      const oddCols = Math.max(1, Math.floor(cL / zigD));
      const evenCols = Math.max(1, Math.floor((cL - 0.5 * zigD) / zigD));

      if (hasPallet && item.palletEnabled) {
        if (visualPalletPlan && "mixedPallets" in visualPalletPlan && visualPalletPlan.mixedItemSlots) {
          const mixedSlots = visualPalletPlan.mixedItemSlots;
          const perLayerTotal = Math.max(1, mixedSlots.length);
          for (let index = 0; index < itemUnits; index += 1) {
            const layer = Math.floor(slot / perLayerTotal);
            if (layer >= fitH) break;
            maxOccupiedLayer = Math.max(maxOccupiedLayer, layer);
            const inLayerIdx = slot % perLayerTotal;
            const mSlot = mixedSlots[inLayerIdx];
            if (mSlot) {
              const mesh = new THREE.Mesh(
                mSlot.rotated ? itemGeometryRotated : itemGeometryNormal,
                itemMaterial,
              );
              mesh.position.set(
                mSlot.x,
                item.height / 2 + layerYOffset(layer, baseItemHeight),
                mSlot.z,
              );
              engine.cargoGroup.add(mesh);
            }
            slot += 1;
          }
          return;
        }
        const pL = Math.max(40, item.palletLength || 120);
        const pW = Math.max(40, item.palletWidth || 100);
        const floorLayout = computeContainerLayerSlots(cL, cW, pL, pW);
        const palletPositions =
          visualPalletPlan?.palletPositions ??
          floorLayout.slots.slice(0, standardFloorPallets(shipment.containerType, pL, pW));
        const cornerSlots = visualPalletPlan?.cornerFill.itemSlots ?? [];
        const palletSlots = computePalletLayerSlots(pL, pW, item.length, item.width);
        const totalPalletsFloor = Math.max(1, palletPositions.length);
        const perLayerTotal = totalPalletsFloor * palletSlots.length + cornerSlots.length;

        for (let index = 0; index < itemUnits; index += 1) {
          const layer = Math.floor(slot / perLayerTotal);
          if (layer >= fitH) break;
          maxOccupiedLayer = Math.max(maxOccupiedLayer, layer);
          const inLayerIdx = slot % perLayerTotal;
          const mainCount = totalPalletsFloor * palletSlots.length;
          if (inLayerIdx < mainCount) {
            const palletIdx = Math.floor(inLayerIdx / palletSlots.length);
            const slotIdx = inLayerIdx % palletSlots.length;
            const pSlot = palletPositions[palletIdx] ?? { x: 0, z: 0, rotated: false };
            const localSlot = palletSlots[slotIdx];
            const offsetX = pSlot.rotated ? -localSlot.z : localSlot.x;
            const offsetZ = pSlot.rotated ? localSlot.x : localSlot.z;
            const isItemRot = pSlot.rotated ? !localSlot.rotated : localSlot.rotated;
            const mesh = new THREE.Mesh(
              isItemRot ? itemGeometryRotated : itemGeometryNormal,
              itemMaterial,
            );
            mesh.position.set(
              pSlot.x + offsetX,
              item.height / 2 + layerYOffset(layer, baseItemHeight),
              pSlot.z + offsetZ,
            );
            engine.cargoGroup.add(mesh);
          } else {
            const cSlot = cornerSlots[inLayerIdx - mainCount];
            if (cSlot) {
              const mesh = new THREE.Mesh(
                cSlot.rotated ? itemGeometryRotated : itemGeometryNormal,
                itemMaterial,
              );
              mesh.position.set(
                cSlot.x,
                item.height / 2 + layerYOffset(layer, baseItemHeight),
                cSlot.z,
              );
              engine.cargoGroup.add(mesh);
            }
          }
          slot += 1;
        }
        return;
      }

      const itemGeometry = primaryRotated ? itemGeometryRotated : itemGeometryNormal;
      const layerOpt = computeContainerLayerSlots(cL, cW, item.length, item.width);
      const perLayerCapacity = Math.max(1, layerOpt.slots.length);
      const allowStanding = !pkgLower.includes("drum") && !pkgLower.includes("ibc") && !pkgLower.includes("jumbo") && !pkgLower.includes("fibc");
      const standingPocketSlots =
        loadMode === "fcl" && items.length === 1 && allowStanding && !isZigZag
          ? computeStandingPocketItems(layerOpt.pockets, spec.effectiveHeightCm, item.length, item.width, cellH)
          : [];
      const flatCapacityMax = perLayerCapacity * fitH;
      const flatUnits = Math.min(itemUnits, flatCapacityMax);
      const standingUnits = Math.min(Math.max(0, itemUnits - flatUnits), standingPocketSlots.length);
      const layerCounts: number[] = [];
      if (!isZigZag && items.length === 1 && slot === 0) {
        let remaining = flatUnits;
        while (remaining > 0 && layerCounts.length < fitH) {
          const take = Math.min(perLayerCapacity, remaining);
          layerCounts.push(take);
          remaining -= take;
        }
        if (layerCounts.length >= 2) {
          const lastIdx = layerCounts.length - 1;
          const lastCount = layerCounts[lastIdx];
          if (lastCount > 0 && lastCount < Math.max(3, Math.ceil(perLayerCapacity * 0.2))) {
            const combined = layerCounts[lastIdx - 1] + lastCount;
            layerCounts[lastIdx - 1] = Math.ceil(combined / 2);
            layerCounts[lastIdx] = combined - layerCounts[lastIdx - 1];
          }
        }
      }

      let zigLayer = 0;
      let zigRow = 0;
      let zigCol = 0;
      let currentLayerIdx = 0;
      let currentInLayerIdx = 0;

      for (let index = 0; index < flatUnits; index += 1) {
        if (isZigZag) {
          if (zigLayer >= fitH) break;
          maxOccupiedLayer = Math.max(maxOccupiedLayer, zigLayer);
          const isEvenRow = zigRow % 2 === 1;
          const xOffset = isEvenRow ? 0.5 * zigD : 0;
          const mesh = new THREE.Mesh(itemGeometry, itemMaterial);
          mesh.position.set(
            -cL / 2 + zigD * zigCol + zigD / 2 + xOffset,
            item.height / 2 + layerYOffset(zigLayer, baseItemHeight),
            -cW / 2 + zigD / 2 + zigRow * (0.866 * zigD),
          );
          engine.cargoGroup.add(mesh);
          slot += 1;
          zigCol += 1;
          const maxColsInRow = isEvenRow ? evenCols : oddCols;
          if (zigCol >= maxColsInRow) {
            zigCol = 0;
            zigRow += 1;
            if (zigRow >= zigRows) {
              zigRow = 0;
              zigLayer += 1;
            }
          }
          continue;
        }
        let layer: number;
        let inLayerSlot: number;
        if (layerCounts.length > 0) {
          while (currentLayerIdx < layerCounts.length && currentInLayerIdx >= layerCounts[currentLayerIdx]) {
            currentLayerIdx += 1;
            currentInLayerIdx = 0;
          }
          if (currentLayerIdx >= layerCounts.length || currentLayerIdx >= fitH) break;
          layer = currentLayerIdx;
          inLayerSlot = currentInLayerIdx;
          currentInLayerIdx += 1;
        } else {
          layer = Math.floor(slot / perLayerCapacity);
          inLayerSlot = slot % perLayerCapacity;
          if (layer >= fitH) break;
        }
        const localSlot = layerOpt.slots[inLayerSlot] ?? { x: 0, z: 0, rotated: primaryRotated };
        maxOccupiedLayer = Math.max(maxOccupiedLayer, layer);
        const mesh = new THREE.Mesh(
          localSlot.rotated ? itemGeometryRotated : itemGeometryNormal,
          itemMaterial,
        );
        mesh.position.set(
          localSlot.x,
          item.height / 2 + layerYOffset(layer, baseItemHeight),
          localSlot.z,
        );
        engine.cargoGroup.add(mesh);
        slot += 1;
      }

      if (standingUnits > 0) {
        const makeOrientedGeom = (orient: StandingSlot3D["orient"]) => {
          const g = itemGeometryNormal.clone();
          if (orient === "HLW") {
            g.applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2));
          } else if (orient === "WLH") {
            const m = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
            m.premultiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
            g.applyMatrix4(m);
          } else if (orient === "LWH") {
            g.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2));
          } else if (orient === "HWL") {
            const m = new THREE.Matrix4().makeRotationX(Math.PI / 2);
            m.premultiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
            g.applyMatrix4(m);
          }
          g.scale(0.98, 0.97, 0.98);
          return g;
        };
        const geomCache = new Map<StandingSlot3D["orient"], THREE.BufferGeometry>();
        for (let sIdx = 0; sIdx < standingUnits; sIdx += 1) {
          const st = standingPocketSlots[sIdx];
          let g = geomCache.get(st.orient);
          if (!g) {
            g = makeOrientedGeom(st.orient);
            geomCache.set(st.orient, g);
          }
          const mesh = new THREE.Mesh(g, itemMaterial);
          mesh.position.set(st.x, st.y, st.z);
          engine.cargoGroup.add(mesh);
          slot += 1;
        }
      }
    });
    if (hasPallet && maxOccupiedLayer >= 0) {
      const refPallet = palletItems[0];
      const pL = visualPalletPlan?.pL ?? Math.max(40, refPallet.palletLength || 120);
      const pW = visualPalletPlan?.pW ?? Math.max(40, refPallet.palletWidth || 100);
      const palletPositions =
        visualPalletPlan?.palletPositions ??
        computeContainerLayerSlots(cL, cW, pL, pW).slots.slice(
          0,
          standardFloorPallets(shipment.containerType, pL, pW),
        );
      const palletGeomNormal = new THREE.BoxGeometry(Math.max(10, pL - 0.2), baseLift, Math.max(10, pW - 0.2));
      const palletGeomRotated = new THREE.BoxGeometry(Math.max(10, pW - 0.2), baseLift, Math.max(10, pL - 0.2));
      const palletEdgesNormal = new THREE.EdgesGeometry(palletGeomNormal);
      const palletEdgesRotated = new THREE.EdgesGeometry(palletGeomRotated);
      const palletMat = new THREE.MeshLambertMaterial({
        color: 0x8b5e3c,
        transparent: true,
        opacity: 0.85,
      });
      const palletOutlineMat = new THREE.LineBasicMaterial({ color: 0xe7b778, transparent: true, opacity: 0.9 });

      for (let layer = 0; layer <= maxOccupiedLayer; layer += 1) {
        const shouldRenderPalletHere =
          layer === 0 || (middleInterval > 0 && layer % middleInterval === 0);
        if (!shouldRenderPalletHere) continue;
        const tierY = layerYOffset(layer, effectiveItemHeight) - baseLift / 2;
        if (visualPalletPlan && "mixedPallets" in visualPalletPlan && visualPalletPlan.mixedPallets) {
          for (const mp of visualPalletPlan.mixedPallets) {
            const mpGeom = new THREE.BoxGeometry(Math.max(10, mp.pL - 0.2), baseLift, Math.max(10, mp.pW - 0.2));
            const mpMesh = new THREE.Mesh(mpGeom, palletMat);
            mpMesh.position.set(mp.x, tierY, mp.z);
            engine.cargoGroup.add(mpMesh);
            const mpOutline = new THREE.LineSegments(new THREE.EdgesGeometry(mpGeom), palletOutlineMat);
            mpOutline.position.copy(mpMesh.position);
            engine.cargoGroup.add(mpOutline);
          }
          continue;
        }
        for (const pSlot of palletPositions) {
          const pallet = new THREE.Mesh(pSlot.rotated ? palletGeomRotated : palletGeomNormal, palletMat);
          pallet.position.set(pSlot.x, tierY, pSlot.z);
          engine.cargoGroup.add(pallet);
          const palletOutline = new THREE.LineSegments(
            pSlot.rotated ? palletEdgesRotated : palletEdgesNormal,
            palletOutlineMat,
          );
          palletOutline.position.copy(pallet.position);
          engine.cargoGroup.add(palletOutline);
        }
        for (const skid of visualPalletPlan?.cornerFill.skids ?? []) {
          const skidGeom = new THREE.BoxGeometry(skid.skidL, baseLift, skid.skidW);
          const skidMesh = new THREE.Mesh(skidGeom, palletMat);
          skidMesh.position.set(skid.x, tierY, skid.z);
          engine.cargoGroup.add(skidMesh);
          const skidOutline = new THREE.LineSegments(new THREE.EdgesGeometry(skidGeom), palletOutlineMat);
          skidOutline.position.copy(skidMesh.position);
          engine.cargoGroup.add(skidOutline);
        }
      }
    }
  }, [container, fclVisualMaxPackages, items, previewUnits, loadMode, primaryFcl, shipment.containerType, visualPalletPlan]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const positions: Record<"iso" | "side" | "top", [number, number, number]> = {
      iso: [container.innerL * 0.95, container.innerH * 1.1, container.innerW * 1.75],
      side: [0, container.innerH * 0.75, container.innerW * 2.3],
      top: [0, container.innerH * 2.8, 0],
    };
    engine.camera.position.set(...positions[view]);
    engine.controls.target.set(0, container.innerH * 0.3, 0);
    engine.controls.update();
  }, [view, container.innerH, container.innerL, container.innerW]);

  return (
    <section className="container-3d-panel panel">
      <div className="container-3d-head">
        <div>
          <span className="eyebrow">3D LOAD SIMULATOR</span>
          <h3>Simulasi tata letak kontainer</h3>
          <small>
            {previewUnits} unit divisualkan · Drag untuk memutar · Scroll untuk zoom
          </small>
        </div>
        <div className="view-switcher">
          {(["iso", "side", "top"] as const).map((mode) => (
            <button
              type="button"
              className={view === mode ? "active" : ""}
              key={mode}
              onClick={() => setView(mode)}
            >
              {mode === "iso" ? "Isometric" : mode === "side" ? "Samping" : "Atas"}
            </button>
          ))}
        </div>
        <button type="button" className="view-reset" onClick={resetView}>
          <RotateCcw size={13} /> Reset view
        </button>
      </div>
      <div className="container-3d-viewport" ref={mountRef}>
        {webglError && (
          <div style={{ padding: 24, color: "#9eb6bd" }}>
            WebGL tidak tersedia di perangkat/browser ini. Angka kapasitas volume dan berat di atas tetap akurat.
          </div>
        )}
        <div className="container-3d-legend">
          <span>
            <i className="legend-swatch amber" />
            Karton box
          </span>
          <span>
            <i className="legend-swatch blue" />
            Drum
          </span>
          <span>
            <i className="legend-swatch green" />
            Sack / goni
          </span>
          <span>
            <i className="legend-swatch wood" />
            Pallet kayu
          </span>
          <span>
            <i className="legend-swatch ibc" style={{ background: "#3b82f6" }} />
            IBC Tank
          </span>
          <span>
            <i className="legend-swatch custom" />
            Custom
          </span>
        </div>
        <span className="container-3d-badge">
          {container.innerL} × {container.innerW} × {container.innerH} cm · T_eff {containerSpecs[shipment.containerType].effectiveHeightCm} cm
        </span>
      </div>
      <div className="container-3d-stats">
        <div>
          <span>GRID SIMULASI {primaryFcl?.rotated ? "(ROTASI 90°)" : "(OPTIMAL)"}</span>
          <b>
            {visualPalletPlan
              ? (() => {
                  if ("mixedLabel" in visualPalletPlan && visualPalletPlan.mixedLabel) {
                    return `${visualPalletPlan.mixedLabel} × ${visualPalletPlan.layersUsed} tingkat`;
                  }
                  const pkgL = (items[0]?.packagingType || "").toLowerCase();
                  const unitLbl = pkgL.includes("drum") ? "drum" : pkgL.includes("karung") || pkgL.includes("goni") || pkgL.includes("sack") ? "karung" : pkgL.includes("karton") ? "karton" : "kemasan";
                  return `${visualPalletPlan.palletsPerFloor} palet/lantai × ${visualPalletPlan.slotsPerPallet} ${unitLbl}/palet × ${visualPalletPlan.layersUsed} tingkat`;
                })()
              : fullLayerOpt && loadMode === "fcl" && primaryFcl?.layoutMode !== "cylinder_zigzag"
              ? `${fullLayerOpt.label} × ${fullLayerOpt.maxLayers} lapis${fullLayerOpt.standingSlots.length > 0 ? ` (+${fullLayerOpt.standingSlots.length} berdiri)` : ""}`
              : primaryFcl
              ? `${primaryFcl.cols} × ${primaryFcl.rows} × ${primaryFcl.layers} lapis`
              : `${Math.floor(container.innerL / Math.max(25, ...items.map((item) => item.length)))} × ${Math.floor(container.innerW / Math.max(25, ...items.map((item) => item.width)))} × ${Math.floor(container.innerH / Math.max(20, ...items.map((item) => item.height)))} layer`}
          </b>
        </div>
        <div>
          <span>ITEM VISUAL</span>
          <b>
            {previewUnits} / {formatNumber(totalPackageCount)} kemasan
          </b>
        </div>
        <div>
          <span>PALLET TERDETEKSI</span>
          <b>{container.palletCount || "Tidak ada"}</b>
        </div>
      </div>
    </section>
  );
}
