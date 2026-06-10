const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middlewares/auth');

const router = express.Router();
router.use(requireAuth);

function ownsPortfolio(portfolioId, userId) {
  return db
    .prepare('SELECT id FROM portfolios WHERE id = ? AND user_id = ?')
    .get(portfolioId, userId);
}

// GET /portfolios/:id/holdings
router.get('/:id/holdings', (req, res, next) => {
  if (!ownsPortfolio(req.params.id, req.user.id)) {
    const err = new Error('Portfolio not found');
    err.status = 404;
    return next(err);
  }

  const rows = db
    .prepare('SELECT * FROM holdings WHERE portfolio_id = ? ORDER BY id ASC')
    .all(req.params.id);
  res.json(rows);
});

// POST /portfolios/:id/holdings
router.post('/:id/holdings', (req, res, next) => {
  if (!ownsPortfolio(req.params.id, req.user.id)) {
    const err = new Error('Portfolio not found');
    err.status = 404;
    return next(err);
  }

  const { symbol, shares, cost_price, bought_at } = req.body;
  const missing = ['symbol', 'shares', 'cost_price', 'bought_at'].filter(f => req.body[f] == null);
  if (missing.length) {
    const err = new Error(`Missing required fields: ${missing.join(', ')}`);
    err.status = 422;
    err.details = { missing };
    return next(err);
  }
  if (shares <= 0 || cost_price <= 0) {
    const err = new Error('"shares" and "cost_price" must be positive numbers');
    err.status = 422;
    return next(err);
  }

  const result = db
    .prepare('INSERT INTO holdings (portfolio_id, symbol, shares, cost_price, bought_at) VALUES (?, ?, ?, ?, ?)')
    .run(req.params.id, symbol.toUpperCase(), shares, cost_price, bought_at);

  const created = db.prepare('SELECT * FROM holdings WHERE id = ?').get(result.lastInsertRowid);
  res.status(201)
    .location(`/portfolios/${req.params.id}/holdings/${created.id}`)
    .json(created);
});

// DELETE /portfolios/:id/holdings/:hid
router.delete('/:id/holdings/:hid', (req, res, next) => {
  if (!ownsPortfolio(req.params.id, req.user.id)) {
    const err = new Error('Portfolio not found');
    err.status = 404;
    return next(err);
  }

  const holding = db
    .prepare('SELECT * FROM holdings WHERE id = ? AND portfolio_id = ?')
    .get(req.params.hid, req.params.id);

  if (!holding) {
    const err = new Error('Holding not found');
    err.status = 404;
    return next(err);
  }

  db.prepare('DELETE FROM holdings WHERE id = ?').run(holding.id);
  res.status(204).end();
});

module.exports = router;
