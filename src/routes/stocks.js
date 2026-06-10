const express = require('express');
const { getQuote, getHistory } = require('../services/yahooFinance');

const router = express.Router();

// GET /stocks/:symbol
router.get('/:symbol', async (req, res, next) => {
  try {
    const { symbol } = req.params;
    const { data, fromCache } = await getQuote(symbol);

    res.set('X-Cache', fromCache ? 'HIT' : 'MISS');
    res.json(data);
  } catch (err) {
    if (err.message?.includes('No fundamentals data')) {
      const e = new Error(`Symbol "${req.params.symbol}" not found`);
      e.status = 404;
      return next(e);
    }
    next(err);
  }
});

// GET /stocks/:symbol/history?from=YYYY-MM-DD&to=YYYY-MM-DD
router.get('/:symbol/history', async (req, res, next) => {
  try {
    const { symbol } = req.params;
    const { from, to } = req.query;

    if (!from || !to) {
      const err = new Error('Query params "from" and "to" are required (YYYY-MM-DD)');
      err.status = 422;
      return next(err);
    }

    const { data, fromCache } = await getHistory(symbol, from, to);

    res.set('X-Cache', fromCache ? 'HIT' : 'MISS');
    res.json({ symbol: symbol.toUpperCase(), from, to, count: data.length, history: data });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
