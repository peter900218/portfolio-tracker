const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middlewares/auth');
const { getQuote } = require('../services/yahooFinance');

const router = express.Router();
router.use(requireAuth);

// GET /portfolios
router.get('/', (req, res) => {
  const rows = db
    .prepare('SELECT * FROM portfolios WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user.id);
  res.json(rows);
});

// POST /portfolios
router.post('/', (req, res, next) => {
  const { name, description } = req.body;
  if (!name) {
    const err = new Error('"name" is required');
    err.status = 422;
    return next(err);
  }

  const result = db
    .prepare('INSERT INTO portfolios (user_id, name, description) VALUES (?, ?, ?)')
    .run(req.user.id, name, description || null);

  const created = db.prepare('SELECT * FROM portfolios WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).location(`/portfolios/${created.id}`).json(created);
});

// GET /portfolios/:id
router.get('/:id', (req, res, next) => {
  const portfolio = db
    .prepare('SELECT * FROM portfolios WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);

  if (!portfolio) {
    const err = new Error('Portfolio not found');
    err.status = 404;
    return next(err);
  }
  res.json(portfolio);
});

// PATCH /portfolios/:id
router.patch('/:id', (req, res, next) => {
  const portfolio = db
    .prepare('SELECT * FROM portfolios WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);

  if (!portfolio) {
    const err = new Error('Portfolio not found');
    err.status = 404;
    return next(err);
  }

  const name = req.body.name ?? portfolio.name;
  const description = req.body.description ?? portfolio.description;

  db.prepare('UPDATE portfolios SET name = ?, description = ? WHERE id = ?')
    .run(name, description, portfolio.id);

  res.json({ ...portfolio, name, description });
});

// DELETE /portfolios/:id
router.delete('/:id', (req, res, next) => {
  const portfolio = db
    .prepare('SELECT * FROM portfolios WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);

  if (!portfolio) {
    const err = new Error('Portfolio not found');
    err.status = 404;
    return next(err);
  }

  db.prepare('DELETE FROM portfolios WHERE id = ?').run(portfolio.id);
  res.status(204).end();
});

// GET /portfolios/:id/summary
router.get('/:id/summary', async (req, res, next) => {
  try {
    const portfolio = db
      .prepare('SELECT * FROM portfolios WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id);

    if (!portfolio) {
      const err = new Error('Portfolio not found');
      err.status = 404;
      return next(err);
    }

    const holdings = db
      .prepare('SELECT * FROM holdings WHERE portfolio_id = ?')
      .all(portfolio.id);

    if (holdings.length === 0) {
      return res.json({
        portfolio_id: portfolio.id,
        name: portfolio.name,
        total_cost: 0,
        total_market_value: 0,
        total_gain_loss: 0,
        total_gain_loss_pct: 0,
        holdings: [],
      });
    }

    const enriched = await Promise.all(
      holdings.map(async h => {
        try {
          const { data } = await getQuote(h.symbol);
          const cost = h.shares * h.cost_price;
          const market_value = h.shares * data.price;
          const gain_loss = market_value - cost;
          return {
            id: h.id,
            symbol: h.symbol,
            shares: h.shares,
            cost_price: h.cost_price,
            current_price: data.price,
            market_value: +market_value.toFixed(2),
            gain_loss: +gain_loss.toFixed(2),
            gain_loss_pct: +(gain_loss / cost * 100).toFixed(2),
            quote_error: null,
          };
        } catch (e) {
          return {
            id: h.id,
            symbol: h.symbol,
            shares: h.shares,
            cost_price: h.cost_price,
            current_price: null,
            market_value: null,
            gain_loss: null,
            gain_loss_pct: null,
            quote_error: `無法取得報價，請確認代碼格式（台股請用 0050.TW）`,
          };
        }
      })
    );

    const validHoldings = enriched.filter(h => h.market_value != null);
    const total_cost = +enriched.reduce((s, h) => s + h.shares * h.cost_price, 0).toFixed(2);
    const total_market_value = +validHoldings.reduce((s, h) => s + h.market_value, 0).toFixed(2);
    const total_gain_loss = +(total_market_value - validHoldings.reduce((s, h) => s + h.shares * h.cost_price, 0)).toFixed(2);
    const validCost = +validHoldings.reduce((s, h) => s + h.shares * h.cost_price, 0).toFixed(2);
    const total_gain_loss_pct = validCost > 0 ? +(total_gain_loss / validCost * 100).toFixed(2) : 0;

    res.json({
      portfolio_id: portfolio.id,
      name: portfolio.name,
      total_cost,
      total_market_value,
      total_gain_loss,
      total_gain_loss_pct,
      holdings: enriched,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
