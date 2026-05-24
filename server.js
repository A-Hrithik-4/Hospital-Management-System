// ============================================
//  Hospital Management System — server.js
//  Stack: Node.js, Express, MySQL2, EJS
// ============================================

require('dotenv').config();

const express = require('express');
const { handleChat } = require('./services/chatbot');
const { getSylvieInsights } = require('./services/sylvieInsights');
const mysql = require('mysql2/promise');
const session = require('express-session');
const flash = require('connect-flash');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Database Connection Pool ──────────────────
const db = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'password',
    database: process.env.DB_NAME || 'vitals_db',
    waitForConnections: true,
    connectionLimit: 10,
});

// ── Middleware ────────────────────────────────
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(session({
    secret: 'hms_secret_key_2025',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 },
}));

app.use(flash());

// ── Auth Guard ────────────────────────────────
function requireLogin(role) {
    return (req, res, next) => {
        if (!req.session.user) return res.redirect('/login');
        if (role && req.session.user.role !== role) return res.status(403).send('Access Denied');
        next();
    };
}

// ============================================
//  AUTH ROUTES
// ============================================

app.get('/', (req, res) => res.redirect('/login'));

app.get('/login', (req, res) => {
    if (req.session.user) return res.redirect(`/${req.session.user.role}/dashboard`);
    res.render('login', { error: null, username: '' });
});

app.post('/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        const [rows] = await db.query(
            'SELECT * FROM users WHERE username = ? AND password = ?',
            [username, password]
        );
        const user = rows[0];
        if (!user) {
            return res.render('login', { error: 'Invalid username or password.', username });
        }
        req.session.user = { id: user.id, username: user.username, role: user.role };
        return res.redirect(`/${user.role}/dashboard`);
    } catch (err) {
        console.error('Login Error:', err);
        res.status(500).render('login', { error: 'Database connection failed.', username });
    }
});

app.get('/logout', (req, res) => {
    req.session.destroy(() => res.redirect('/login'));
});

// ============================================
//  AI CHATBOT (Google Gemini)
// ============================================

app.get('/api/sylvie/insights', (req, res, next) => {
    if (!req.session.user) return res.status(401).json({ error: 'Unauthorized' });
    next();
}, async (req, res) => {
    try {
        const data = await getSylvieInsights(req.session.user, db);
        res.json(data);
    } catch (err) {
        console.error('Sylvie insights error:', err);
        res.status(500).json({ cards: [] });
    }
});

app.post('/api/chat', (req, res, next) => {
    if (!req.session.user) return res.status(401).json({ reply: 'Please log in to use the assistant.' });
    next();
}, async (req, res) => {
    try {
        const reply = await handleChat(req.body.message, req.session.user, db);
        res.json({ reply });
    } catch (err) {
        console.error('Chat API Error:', err);
        let msg = 'Sorry, the assistant is unavailable right now. Please try again.';
        const errText = String(err.message || '');
        if (errText.includes('API_KEY_INVALID') || errText.includes('API key not valid')) {
            msg = 'Invalid Gemini API key. Check GEMINI_API_KEY in your .env file.';
        } else if (err.status === 429 || errText.includes('quota') || errText.includes('RESOURCE_EXHAUSTED')) {
            msg = 'Gemini rate limit reached. Wait a minute or check usage at aistudio.google.com.';
        }
        res.status(500).json({ reply: msg });
    }
});

// ============================================
//  PATIENT ROUTES
// ============================================

app.get('/patient/dashboard', requireLogin('patient'), async (req, res) => {
    const userId = req.session.user.id;
    try {
        const [[patient]] = await db.query(
            `SELECT u.id AS user_id, p.id AS patient_id, p.name, p.age
             FROM users u
             INNER JOIN patients p ON u.id = p.user_id
             WHERE u.id = ?`,
            [userId]
        );

        if (!patient) {
            return res.status(500).send('Patient profile not found for this account.');
        }

        const [doctors] = await db.query(
            'SELECT user_id AS id, name, specialization FROM doctors ORDER BY name'
        );

        // FIX: Ensure selection keys match your booking route structure logic safely
const [appointments] = await db.query(
    `SELECT
        a.id,
        a.date,
        a.status,
        a.problem,
        a.alternative_date,
        a.doctor_notes,
        d.name AS doctor_name,
        d.specialization AS specialization
     FROM appointments a
     LEFT JOIN doctors d ON a.doctor_id = d.user_id
     WHERE a.patient_id = ?
     ORDER BY a.date DESC`,
    [patient.patient_id]
);

        const sylvieInsights = await getSylvieInsights(req.session.user, db);

        res.render('patient-dashboard', {
            patient,
            doctors,
            appointments,
            sylvieInsights,
            success: req.query.success || null,
            error: req.query.error || null,
        });
    } catch (err) {
        console.error('Patient Dashboard Error:', err);
        res.status(500).send('Server error loading dashboard.');
    }
});

app.post('/patient/book', requireLogin('patient'), async (req, res) => {
    const { doctor_id, date, problem } = req.body;
    const userId = req.session.user.id;

    try {

        // Get actual patient table ID
        const [[patient]] = await db.query(
            'SELECT id FROM patients WHERE user_id = ?',
            [userId]
        );

        if (!patient) {
            return res.redirect('/patient/dashboard?error=Patient+profile+not+found.');
        }

        const mysqlDate = date ? date.replace('T', ' ') + ':00' : null;

        await db.query(
            `INSERT INTO appointments (patient_id, doctor_id, date, status, problem)
             VALUES (?, ?, ?, 'Pending', ?)`,
            [patient.id, doctor_id, mysqlDate, problem]
        );

        res.redirect('/patient/dashboard?success=Appointment+requested+successfully!');

    } catch (err) {
        console.error('Booking Error:', err);
        res.redirect('/patient/dashboard?error=Failed+to+book+appointment.');
    }
});

app.post('/patient/appointment/respond/:id', requireLogin('patient'), async (req, res) => {
    const { response_action } = req.body;
    const appointmentId = req.params.id;

    try {
        if (response_action === 'Accept') {
            await db.query(
                `UPDATE appointments
                 SET date             = alternative_date,
                     status           = 'Approved',
                     alternative_date = NULL,
                     doctor_notes     = NULL
                 WHERE id = ?`,
                [appointmentId]
            );
        } else {
            await db.query(
                `UPDATE appointments
                 SET status           = 'Rejected',
                     alternative_date = NULL,
                     doctor_notes     = NULL
                 WHERE id = ?`,
                [appointmentId]
            );
        }
        res.redirect('/patient/dashboard?success=Response+recorded.');
    } catch (err) {
        console.error('Counter-offer response error:', err);
        res.redirect('/patient/dashboard?error=Could+not+process+response.');
    }
});

// ============================================
//  DOCTOR ROUTES
// ============================================

app.get('/doctor/dashboard', requireLogin('doctor'), async (req, res) => {
    const userId = req.session.user.id; // <-- You extracted it here as userId
    try {
        const [[doctor]] = await db.query(
            'SELECT * FROM doctors WHERE user_id = ?',
            [userId]
        );

        if (!doctor) {
            return res.status(500).send('Doctor profile not found.');
        }

        const [appointments] = await db.query(
            `SELECT
                a.id,
                a.date,
                a.status,
                a.problem,
                a.alternative_date,
                a.doctor_notes,
                p.name AS patient_name,
                p.age  AS patient_age
             FROM appointments a
             LEFT JOIN patients p ON a.patient_id = p.id
             WHERE a.doctor_id = ?
             ORDER BY a.date DESC`,
            [userId] // 🌟 FIX: Change 'user.id' to 'userId'
        );

        const stats = {
            total: appointments.length,

            pending: appointments.filter(a =>
                a.status &&
                a.status.toString().trim().toLowerCase() === 'pending'
            ).length,

            approved: appointments.filter(a =>
                a.status &&
                a.status.toString().trim().toLowerCase() === 'approved'
            ).length,

            rejected: appointments.filter(a =>
                a.status &&
                ['rejected', 'rescheduled'].includes(
                    a.status.toString().trim().toLowerCase()
                )
            ).length,
        };

        const sylvieInsights = await getSylvieInsights(req.session.user, db);

        res.render('doctor-dashboard', {
            user: req.session.user,
            doctor,
            appointments,
            stats,
            sylvieInsights,
            success: req.query.success || null,
            error: req.query.error || null,
        });
    } catch (err) {
        console.error('Doctor Dashboard Error:', err);
        res.status(500).send('Server Error');
    }
});

app.post('/doctor/update/:id', requireLogin('doctor'), async (req, res) => {
    const appointmentId = req.params.id;
    const { action, alt_date, doctor_notes } = req.body;

    try {
        if (action === 'Approved') {
            await db.query(
                `UPDATE appointments 
                 SET status = 'Approved', alternative_date = NULL, doctor_notes = NULL 
                 WHERE id = ?`,
                [appointmentId]
            );
        } else if (action === 'Rejected') {
            const mysqlAltDate = alt_date ? alt_date.replace('T', ' ') + ':00' : null;
            const finalStatus = mysqlAltDate ? 'Rescheduled' : 'Rejected';

            await db.query(
                `UPDATE appointments 
                 SET status = ?, alternative_date = ?, doctor_notes = ? 
                 WHERE id = ?`,
                [finalStatus, mysqlAltDate, doctor_notes, appointmentId]
            );
        }
        res.redirect('/doctor/dashboard?success=Appointment+updated.');
    } catch (err) {
        console.error('Doctor Update Error:', err);
        res.redirect('/doctor/dashboard?error=Failed+to+update+appointment.');
    }
});

// ============================================
//  ADMIN ROUTES
// ============================================

async function fetchAdminDashboardData(db) {
    const [allUsers] = await db.query(`
        SELECT u.id, u.username, u.role, d.name, d.specialization, NULL AS age
        FROM users u JOIN doctors d ON u.id = d.user_id
        UNION
        SELECT u.id, u.username, u.role, p.name, NULL AS specialization, p.age
        FROM users u JOIN patients p ON u.id = p.user_id
        ORDER BY role, name
    `);
    return allUsers;
}

app.get('/admin/dashboard', requireLogin('admin'), async (req, res) => {
    try {
        const allUsers = await fetchAdminDashboardData(db);
        const sylvieInsights = await getSylvieInsights(req.session.user, db);

        res.render('admin-dashboard', {
            allUsers,
            sylvieInsights,
            error: req.flash('error')[0] || null,
            success: req.flash('success')[0] || null,
        });
    } catch (err) {
        console.error('Admin Dashboard Error:', err);
        res.status(500).send('Database Error');
    }
});

app.post('/admin/add-user', requireLogin('admin'), async (req, res) => {
    const { username, password, role, name, specialization, age } = req.body;

    if (!username || !password || !name) {
        req.flash('error', 'Username, password, and name are all required.');
        return res.redirect('/admin/dashboard');
    }

    const normalizedRole = role.toLowerCase();

    if (normalizedRole === 'patient') {
        const parsedAge = parseInt(age, 10);
        if (isNaN(parsedAge) || parsedAge < 0 || parsedAge > 120) {
            req.flash('error', 'Patient age must be a number between 0 and 120.');
            return res.redirect('/admin/dashboard');
        }
    }

    try {
        const [existing] = await db.query('SELECT id FROM users WHERE username = ?', [username]);
        if (existing.length > 0) {
            req.flash('error', 'That username is already taken.');
            return res.redirect('/admin/dashboard');
        }

        const [result] = await db.query(
            'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
            [username, password, normalizedRole]
        );
        const newId = result.insertId;

        if (normalizedRole === 'doctor') {
            await db.query(
                'INSERT INTO doctors (user_id, name, specialization) VALUES (?, ?, ?)',
                [newId, name, specialization]
            );
        } else {
            await db.query(
                'INSERT INTO patients (user_id, name, age) VALUES (?, ?, ?)',
                [newId, name, age]
            );
        }

        req.flash('success', 'New account created successfully.');
        res.redirect('/admin/dashboard');
    } catch (err) {
        console.error('Admin Add User Error:', err);
        req.flash('error', 'Server error — account creation failed.');
        res.redirect('/admin/dashboard');
    }
});
// ============================================
//  ADMIN UPDATE USER
// ============================================

app.post('/admin/update-full/:id', requireLogin('admin'), async (req, res) => {
    const userId = req.params.id;

    const {
        name,
        username,
        password,
        specialization,
        age
    } = req.body;

    try {

        // Get current user role
        const [[user]] = await db.query(
            'SELECT role FROM users WHERE id = ?',
            [userId]
        );

        if (!user) {
            req.flash('error', 'User not found.');
            return res.redirect('/admin/dashboard');
        }

        // Update username
        if (password && password.trim() !== '') {

            await db.query(
                'UPDATE users SET username = ?, password = ? WHERE id = ?',
                [username, password, userId]
            );

        } else {

            await db.query(
                'UPDATE users SET username = ? WHERE id = ?',
                [username, userId]
            );
        }

        // Update doctor table
        if (user.role === 'doctor') {

            await db.query(
                `UPDATE doctors
                 SET name = ?, specialization = ?
                 WHERE user_id = ?`,
                [name, specialization, userId]
            );

        }

        // Update patient table
        else if (user.role === 'patient') {

            await db.query(
                `UPDATE patients
                 SET name = ?, age = ?
                 WHERE user_id = ?`,
                [name, age, userId]
            );
        }

        req.flash('success', 'User updated successfully.');
        res.redirect('/admin/dashboard');

    } catch (err) {

        console.error('Admin Update Error:', err);

        req.flash('error', 'Failed to update user.');
        res.redirect('/admin/dashboard');
    }
});
app.get('/admin/delete/:id', requireLogin('admin'), async (req, res) => {
    try {
        await db.query('DELETE FROM users WHERE id = ?', [req.params.id]);
        req.flash('success', 'User deleted successfully.');
        res.redirect('/admin/dashboard');
    } catch (err) {
        console.error('Admin Delete Error:', err);
        req.flash('error', 'Delete failed — this user may have dependent records.');
        res.redirect('/admin/dashboard');
    }
});

// ── Start Server ──────────────────────────────
app.listen(PORT, () => {
    console.log(`\n  ✦ HMS running at http://localhost:${PORT}\n`);
});