import {
  buildLiveBiRatesFromSpot,
  OFFICIAL_BI_RATES,
  type BankIndonesiaRate,
} from "@shared/currencies";

export type LiveFxSnapshot = {
  isLive: boolean;
  source: string;
  fetchedAt: string;
  marketUpdatedAt: string;
  rates: Record<string, number>;
  crossRates: BankIndonesiaRate[];
};

let clientCache: { data: LiveFxSnapshot; ts: number } | null = null;
const CLIENT_CACHE_TTL_MS = 55 * 1000; // 55 detik

export function getOfflineFallbackFx(): LiveFxSnapshot {
  const nowIso = new Date().toISOString();
  const usd = OFFICIAL_BI_RATES[0];
  const rates: Record<string, number> = { USD: 1, IDR: usd.middleRate };
  for (const row of OFFICIAL_BI_RATES) {
    if (row.currency !== "USD") {
      rates[row.currency] = Number((usd.middleRate / (row.middleRate / row.unit)).toFixed(4));
    }
  }
  return {
    isLive: false,
    source: "Acuan BI (Offline)",
    fetchedAt: nowIso,
    marketUpdatedAt: nowIso.slice(0, 10),
    rates,
    crossRates: OFFICIAL_BI_RATES,
  };
}

export async function fetchLiveFxRates(forceRefresh = false): Promise<LiveFxSnapshot> {
  const now = Date.now();
  if (!forceRefresh && clientCache && now - clientCache.ts < CLIENT_CACHE_TTL_MS) {
    return clientCache.data;
  }

  // Primary: open.er-api.com (CORS-enabled global spot FX feed)
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: controller.signal,
      cache: "no-store",
    });
    window.clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as {
        result?: string;
        time_last_update_utc?: string;
        rates?: Record<string, number>;
      };
      if (json?.result === "success" && json.rates && Number.isFinite(json.rates.IDR)) {
        const snapshot: LiveFxSnapshot = {
          isLive: true,
          source: "Kurs Live Pasar Valas (±0,5%)",
          fetchedAt: new Date().toISOString(),
          marketUpdatedAt: json.time_last_update_utc || new Date().toISOString(),
          rates: json.rates,
          crossRates: buildLiveBiRatesFromSpot(json.rates, 0.005),
        };
        clientCache = { data: snapshot, ts: now };
        return snapshot;
      }
    }
  } catch {
    // try fallback endpoint below
  }

  // Secondary fallback: jsDelivr currency-api (CORS-enabled global CDN)
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    const res = await fetch(
      "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json",
      { signal: controller.signal, cache: "no-store" }
    );
    window.clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as { date?: string; usd?: Record<string, number> };
      if (json?.usd && Number.isFinite(json.usd.idr)) {
        const upperRates: Record<string, number> = { USD: 1 };
        for (const [k, v] of Object.entries(json.usd)) {
          if (typeof v === "number" && Number.isFinite(v)) {
            upperRates[k.toUpperCase()] = v;
          }
        }
        const snapshot: LiveFxSnapshot = {
          isLive: true,
          source: "Kurs Live Pasar Valas (±0,5%)",
          fetchedAt: new Date().toISOString(),
          marketUpdatedAt: json.date || new Date().toISOString().slice(0, 10),
          rates: upperRates,
          crossRates: buildLiveBiRatesFromSpot(upperRates, 0.005),
        };
        clientCache = { data: snapshot, ts: now };
        return snapshot;
      }
    }
  } catch {
    // fallback to offline static BI table
  }

  return clientCache?.data || getOfflineFallbackFx();
}
