const express = require('express');
const jwt = require('jsonwebtoken');
const app = express();
require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false
    }
});
const port = process.env.PORT || 3000;

app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});
app.use(express.json());

app.get('/', (req, res) => {
    res.send('Hello World');
});

app.get('/api/test-db', async (req, res) => {
    try {
        const result = await pool.query('SELECT 1 AS connected');
        res.json({ ok: true, db: 'connected', data: result.rows });
    } catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});

app.get('/api/categories', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT id, name, slug FROM categories ORDER BY name'
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/experts', async (req, res) => {
    try {
        const category_slug = req.query.category;
        let result;
        if (category_slug) {
            result = await pool.query(
                `SELECT e.id, e.name, e.designation, e.profile_url, e.linkedin_url, c.slug as category_slug
                 FROM experts e
                 JOIN categories c ON e.category_id = c.id
                 WHERE c.slug = $1
                 ORDER BY e.name`,
                [category_slug]
            );
        } else {
            result = await pool.query(
                `SELECT e.id, e.name, e.designation, e.profile_url, e.linkedin_url, c.slug as category_slug
                 FROM experts e
                 JOIN categories c ON e.category_id = c.id
                 ORDER BY e.name`
            );
        }
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

function require_admin(req, res, next) {
    const auth_header = req.headers.authorization || '';
    const token = auth_header.startsWith('Bearer ') ? auth_header.slice(7) : null;
    if (!token) {
        return res.status(401).json({ error: 'Missing admin token' });
    }
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (decoded.role !== 'admin') {
            return res.status(403).json({ error: 'Forbidden' });
        }
        req.admin = decoded;
        next();
    } catch (err) {
        return res.status(401).json({ error: 'Invalid or expired token' });
    }
}

app.post('/api/admin/login', (req, res) => {
    const { key } = req.body;
    if (!key || key !== process.env.ADMIN_SIGNIN_KEY) {
        return res.status(401).json({ error: 'Invalid admin key' });
    }
    const token = jwt.sign({ role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '2h' });
    res.json({ token });
});

app.get('/api/admin/experts', require_admin, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT e.id, e.name, e.designation, e.profile_url, e.linkedin_url, c.slug AS category_slug, c.id AS category_id
             FROM experts e
             JOIN categories c ON e.category_id = c.id
             ORDER BY e.id DESC`
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/admin/experts', require_admin, async (req, res) => {
    const { name, designation, profile_url, linkedin_url, category_id } = req.body;
    if (!name || !designation || !linkedin_url || !category_id) {
        return res.status(400).json({ error: 'Missing required fields' });
    }
    try {
        const insert_sql = `
      INSERT INTO experts (name, designation, profile_url, linkedin_url, category_id)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, name, designation, profile_url, linkedin_url
    `;
        const result = await pool.query(insert_sql, [
            name,
            designation,
            profile_url || null,
            linkedin_url,
            category_id
        ]);
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/admin/categories', require_admin, async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT id, name, slug FROM categories ORDER BY id DESC'
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/admin/categories', require_admin, async (req, res) => {
    const { id, name, slug } = req.body;
    if (!name || !slug) {
        return res.status(400).json({ error: 'Missing name or slug' });
    }
    const explicit_id = id != null && id !== '' ? parseInt(id, 10) : null;
    if (explicit_id !== null && (isNaN(explicit_id) || explicit_id < 1)) {
        return res.status(400).json({ error: 'Invalid id' });
    }
    try {
        let result;
        if (explicit_id != null) {
            result = await pool.query(
                'INSERT INTO categories (id, name, slug) VALUES ($1, $2, $3) RETURNING id, name, slug',
                [explicit_id, name, slug]
            );
        } else {
            result = await pool.query(
                'INSERT INTO categories (name, slug) VALUES ($1, $2) RETURNING id, name, slug',
                [name, slug]
            );
        }
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/admin/experts/:id', require_admin, async (req, res) => {
    const expert_id = req.params.id;
    try {
        const result = await pool.query('DELETE FROM experts WHERE id = $1 RETURNING id', [expert_id]);
        if (result.rowCount === 0) {
            return res.status(404).json({ error: 'Expert not found' });
        }
        res.json({ ok: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
});

