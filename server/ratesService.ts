import {
  buildLiveBiRatesFromSpot,
  OFFICIAL_BI_RATES as SHARED_BI_RATES,
  type BankIndonesiaRate as SharedBiRate,
} from "../shared/currencies";

export type BankIndonesiaRate = {
  currency: string;
  unit: number;
  sellRate: number;   // Kurs Jual (+0.5% spread)
  buyRate: number;    // Kurs Beli (-0.5% spread)
  middleRate: number; // Kurs Tengah (spot)
};

export type ExchangeRatesData = {
  base: string;
  source: string;
  lastUpdated: string;
  fetchedAt?: string;
  isLive?: boolean;
  usdToIdr: number;
  biSellRate: number;
  biBuyRate: number;
  biMiddleRate: number;
  rates: Record<string, number>;
  crossRates: BankIndonesiaRate[];
};

export const OFFICIAL_BI_RATES: BankIndonesiaRate[] = SHARED_BI_RATES.map((r) => ({
  currency: r.currency,
  unit: r.unit,
  sellRate: r.sellRate,
  buyRate: r.buyRate,
  middleRate: r.middleRate,
}));

let cachedRates: ExchangeRatesData | null = null;
let lastFetchTimestamp = 0;
const CACHE_TTL_MS = 60 * 1000; // 60 detik

async function fetchLiveUsdSpotRates(): Promise<{
  rates: Record<string, number>;
  source: string;
  lastUpdated: string;
} | null> {
  // Primary: open.er-api.com (real-time / latest global spot FX, no API key)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as {
        result?: string;
        time_last_update_utc?: string;
        rates?: Record<string, number>;
      };
      if (json?.result === "success" && json.rates && Number.isFinite(json.rates.IDR)) {
        return {
          rates: json.rates,
          source: "Kurs Live Pasar Valas (open.er-api · Spread ±0,5%)",
          lastUpdated: json.time_last_update_utc || new Date().toISOString(),
        };
      }
    }
  } catch {
    // fallback below
  }

  // Secondary fallback: jsDelivr currency-api
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json",
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as { date?: string; usd?: Record<string, number> };
      if (json?.usd && Number.isFinite(json.usd.idr)) {
        const upperRates: Record<string, number> = { USD: 1 };
        for (const [k, v] of Object.entries(json.usd)) {
          if (typeof v === "number" && Number.isFinite(v)) {
            upperRates[k.toUpperCase()] = v;
          }
        }
        return {
          rates: upperRates,
          source: "Kurs Live Pasar Valas (Currency API · Spread ±0,5%)",
          lastUpdated: json.date || new Date().toISOString().slice(0, 10),
        };
      }
    }
  } catch {
    // offline fallback below
  }

  return null;
}

export async function getLiveExchangeRates(forceRefresh = false): Promise<ExchangeRatesData> {
  const now = Date.now();
  if (!forceRefresh && cachedRates && now - lastFetchTimestamp < CACHE_TTL_MS) {
    return cachedRates;
  }

  const fetchedAt = new Date().toISOString();
  const live = await fetchLiveUsdSpotRates();

  if (live) {
    const crossList: SharedBiRate[] = buildLiveBiRatesFromSpot(live.rates, 0.005);
    const usdRow = crossList.find((r) => r.currency === "USD")!;
    const result: ExchangeRatesData = {
      base: "USD",
      source: live.source,
      lastUpdated: live.lastUpdated,
      fetchedAt,
      isLive: true,
      usdToIdr: usdRow.sellRate,
      biSellRate: usdRow.sellRate,
      biBuyRate: usdRow.buyRate,
      biMiddleRate: usdRow.middleRate,
      rates: live.rates,
      crossRates: crossList.map((r) => ({
        currency: r.currency,
        unit: r.unit,
        sellRate: r.sellRate,
        buyRate: r.buyRate,
        middleRate: r.middleRate,
      })),
    };
    cachedRates = result;
    lastFetchTimestamp = now;
    return result;
  }

  // Offline fallback to static BI reference table
  const todayStr = fetchedAt.slice(0, 10);
  const usdRate = OFFICIAL_BI_RATES.find((r) => r.currency === "USD")!;
  const ratesRecord: Record<string, number> = { USD: 1, IDR: usdRate.sellRate };
  for (const r of OFFICIAL_BI_RATES) {
    if (r.currency !== "USD") {
      ratesRecord[r.currency] = Number((usdRate.sellRate / (r.sellRate / r.unit)).toFixed(4));
    }
  }

  const fallback: ExchangeRatesData = {
    base: "USD",
    source: "Kurs Acuan BI (Offline Fallback)",
    lastUpdated: todayStr,
    fetchedAt,
    isLive: false,
    usdToIdr: usdRate.sellRate,
    biSellRate: usdRate.sellRate,
    biBuyRate: usdRate.buyRate,
    biMiddleRate: usdRate.middleRate,
    rates: ratesRecord,
    crossRates: OFFICIAL_BI_RATES,
  };

  cachedRates = fallback;
  lastFetchTimestamp = now;
  return fallback;
}
