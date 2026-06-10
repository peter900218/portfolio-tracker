require('dotenv').config();
const express = require('express');
const { errorHandler, notFound } = require('./middlewares/errorHandler');

const authRoutes = require('./routes/auth');
const stocksRoutes = require('./routes/stocks');
const portfoliosRoutes = require('./routes/portfolios');
const holdingsRoutes = require('./routes/holdings');

const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.use('/auth', authRoutes);
app.use('/stocks', stocksRoutes);
app.use('/portfolios', portfoliosRoutes);
app.use('/portfolios', holdingsRoutes);

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Portfolio Tracker API running on http://localhost:${PORT}`);
});

module.exports = app;
