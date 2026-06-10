const YahooFinance = require('yahoo-finance2').default;
const yahooFinance = new YahooFinance();
const NodeCache = require('node-cache');

const cache = new NodeCache({ stdTTL: parseInt(process.env.STOCK_CACHE_TTL || '60') });

async function getQuote(symbol) {
  const key = `quote:${symbol.toUpperCase()}`;
  const cached = cache.get(key);
  if (cached) return { data: cached, fromCache: true };

  const result = await yahooFinance.quote(symbol);
  const data = {
    symbol: result.symbol,
    name: result.longName || result.shortName,
    price: result.regularMarketPrice,
    change: result.regularMarketChange,
    change_pct: result.regularMarketChangePercent,
    volume: result.regularMarketVolume,
    market_cap: result.marketCap,
    currency: result.currency,
    exchange: result.fullExchangeName,
    timestamp: new Date().toISOString(),
  };

  cache.set(key, data);
  return { data, fromCache: false };
}

async function getHistory(symbol, from, to) {
  const key = `history:${symbol.toUpperCase()}:${from}:${to}`;
  const cached = cache.get(key);
  if (cached) return { data: cached, fromCache: true };

  const result = await yahooFinance.chart(symbol, {
    period1: from,
    period2: to,
    interval: '1d',
  });

  const data = (result.quotes || []).map(q => ({
    date: q.date,
    open: q.open,
    high: q.high,
    low: q.low,
    close: q.close,
    volume: q.volume,
  }));

  cache.set(key, data);
  return { data, fromCache: false };
}

module.exports = { getQuote, getHistory };
