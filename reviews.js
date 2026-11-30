const express = require('express');
const pool = require('./db');

const router = express.Router();
function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) {
    return next();
  }

  return res.status(401).json({ message: 'Du skal være logget ind.' });
}

// INDSEND EN ANMELDELSE
router.post('/', async (req, res) => {
  const { reviewer_name, rating, review_text } = req.body || {};

  if (
    typeof reviewer_name !== 'string' ||
    !reviewer_name.trim() ||
    typeof review_text !== 'string' ||
    !review_text.trim() ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5
  ) {
    return res.status(400).json({
      error: 'Udfyld navn, anmeldelse og vælg 1-5 stjerner.'
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO reviews (reviewer_name, rating, review_text)
       VALUES ($1, $2, $3)
       RETURNING id, reviewer_name, rating, review_text, status, created_at`,
      [reviewer_name.trim(), rating, review_text.trim()]
    );

    res.status(201).json({
      message: 'Tak for din anmeldelse! Den afventer godkendelse.',
      review: result.rows[0]
    });
  } catch (error) {
    console.error('Review submission failed:', error);

    res.status(500).json({
      error: 'Kunne ikke indsende anmeldelsen.'
    });
  }
});

// HENT KUN GODKENDTE ANMELDELSER (OFFENTLIGT)
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, reviewer_name, rating, review_text, created_at
       FROM reviews
       WHERE status = 'approved'
       ORDER BY created_at DESC`
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Could not fetch reviews:', error);

    res.status(500).json({
      error: 'Kunne ikke hente anmeldelser.'
    });
  }
});

// HENT ALLE ANMELDELSER (ADMIN)
router.get('/admin', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, reviewer_name, rating, review_text, status, created_at
       FROM reviews
       ORDER BY created_at DESC`
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Could not fetch admin reviews:', error);

    res.status(500).json({
      error: 'Kunne ikke hente anmeldelser til administration.'
    });
  }
});

// GODKEND ELLER AFVIS ANMELDELSE
router.patch('/admin/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};

  if (!/^\d+$/.test(id)) {
    return res.status(400).json({
      error: 'Ugyldigt anmeldelses-ID.'
    });
  }

  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({
      error: 'Status skal være approved eller rejected.'
    });
  }

  try {
    const result = await pool.query(
      `UPDATE reviews
       SET status = $1,
           reviewed_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING id, reviewer_name, rating, review_text, status`,
      [status, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'Anmeldelsen blev ikke fundet.'
      });
    }

    res.json({
      message: status === 'approved'
        ? 'Anmeldelsen er godkendt.'
        : 'Anmeldelsen er afvist.',
      review: result.rows[0]
    });
  } catch (error) {
    console.error('Could not update review:', error);

    res.status(500).json({
      error: 'Kunne ikke opdatere anmeldelsen.'
    });
  }
});

// SLET ANMELDELSE
router.delete('/admin/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;

  if (!/^\d+$/.test(id)) {
    return res.status(400).json({
      error: 'Ugyldigt anmeldelses-ID.'
    });
  }

  try {
    const result = await pool.query(
      'DELETE FROM reviews WHERE id = $1 RETURNING id',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'Anmeldelsen blev ikke fundet.'
      });
    }

    res.json({
      message: 'Anmeldelsen blev slettet.'
    });
  } catch (error) {
    console.error('Could not delete review:', error);

    res.status(500).json({
      error: 'Kunne ikke slette anmeldelsen.'
    });
  }
});

console.log('REVIEW ROUTER LOADED');

module.exports = router;