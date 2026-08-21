// Currency conversion for researched prices.
//
// A source that quoted USD 120 said USD 120, and that figure is kept as the
// record (see aiService's expense shape). This only supplies the second,
// convenience number alongside it — plus the rate and timestamp that
// produced it, so a PKR total derived from a USD fare stays traceable back
// to both the source AND the rate used.
//
// Deliberately NOT asked of the language model. An LLM converting currency
// is recalling an exchange rate from training data, which is the same class
// of error this whole effort exists to remove.
//
// open.er-api.com is the open-access endpoint of ExchangeRate-API: no key,
// no signup, 166 currencies, daily updates, and it reports its own
// last/next update timestamps. Verified to carry PKR and AED — which is why
// it's used instead of the more commonly recommended Frankfurter, whose ECB
// reference set covers ~30 major currencies and has neither. PKR being the
// default currency here made that an easy trap to fall into.

const FX_URL = "https://open.er-api.com/v6/latest/USD";

// Rates move daily at most, so one fetch serves every generation for the
// day. Cached in memory only — a stale process restart just refetches.
let cache = null;

async function getRates() {
  const now = Date.now();
  if (cache && now < cache.expiresAt) return cache;

  const response = await fetch(FX_URL, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) {
    throw new Error(`Exchange rate lookup failed (${response.status}).`);
  }
  const data = await response.json();
  if (data.result !== "success" || !data.rates) {
    throw new Error("Exchange rate lookup returned no rates.");
  }

  cache = {
    rates: data.rates,
    // The provider's own timestamp, not ours — what matters for provenance
    // is when the rate was published, not when we happened to ask.
    checkedAt: data.time_last_update_utc || new Date().toISOString(),
    expiresAt: now + 6 * 60 * 60 * 1000,
  };
  return cache;
}

// Converts `amount` from one currency to another via USD, since that's the
// base the free endpoint returns. Returns null rather than throwing or
// guessing when either currency is unknown — the caller keeps the original
// figure and leaves it unconverted rather than adding a wrong number to a
// total (see aiService's handling).
async function convert(amount, from, to) {
  if (amount == null || !from || !to) return null;
  const fromCode = String(from).toUpperCase();
  const toCode = String(to).toUpperCase();

  if (fromCode === toCode) {
    return { amount, rate: 1, checkedAt: null };
  }

  const { rates, checkedAt } = await getRates();
  const fromRate = rates[fromCode];
  const toRate = rates[toCode];
  if (!fromRate || !toRate) return null;

  const rate = toRate / fromRate;
  return {
    amount: Math.round(amount * rate * 100) / 100,
    rate: Math.round(rate * 1e6) / 1e6,
    checkedAt,
  };
}

module.exports = { convert, getRates };
