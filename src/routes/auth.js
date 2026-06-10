const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../db');

const router = express.Router();
const SALT_ROUNDS = 10;

// POST /auth/register
router.post('/register', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      const err = new Error('email and password are required');
      err.status = 422;
      err.details = { missing: ['email', 'password'].filter(f => !req.body[f]) };
      return next(err);
    }
    if (password.length < 8) {
      const err = new Error('password must be at least 8 characters');
      err.status = 422;
      return next(err);
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      const err = new Error('email already registered');
      err.status = 409;
      return next(err);
    }

    const hash = await bcrypt.hash(password, SALT_ROUNDS);
    const result = db.prepare('INSERT INTO users (email, password) VALUES (?, ?)').run(email, hash);

    res.status(201)
      .location(`/users/${result.lastInsertRowid}`)
      .json({ id: result.lastInsertRowid, email });
  } catch (err) {
    next(err);
  }
});

// POST /auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      const err = new Error('email and password are required');
      err.status = 422;
      return next(err);
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user) {
      const err = new Error('invalid credentials');
      err.status = 401;
      return next(err);
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      const err = new Error('invalid credentials');
      err.status = 401;
      return next(err);
    }

    const token = jwt.sign(
      { sub: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.json({ token, expires_in: process.env.JWT_EXPIRES_IN || '7d' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
