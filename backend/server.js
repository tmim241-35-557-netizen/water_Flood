const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'waterlogging.db');
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(DATA_DIR, 'uploads');
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');
const JWT_SECRET = process.env.JWT_SECRET ||
    (process.env.NODE_ENV === 'production' ? '' : crypto.randomBytes(32).toString('hex'));

if (!JWT_SECRET) {
    throw new Error('JWT_SECRET must be set in production.');
}

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

app.disable('x-powered-by');
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(FRONTEND_DIR));
app.use('/uploads', express.static(UPLOADS_DIR));

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage });

const db = new sqlite3.Database(DB_PATH, (err) => {
    if (err) console.error('Database connection error:', err.message);
    else console.log(`Connected to SQLite database at ${DB_PATH}.`);
});

const run = (sql, parameters = []) => new Promise((resolve, reject) => {
    db.run(sql, parameters, function (error) {
        if (error) reject(error);
        else resolve(this);
    });
});

const all = (sql, parameters = []) => new Promise((resolve, reject) => {
    db.all(sql, parameters, (error, rows) => {
        if (error) reject(error);
        else resolve(rows);
    });
});

async function initializeDatabase() {
    await run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        identifier TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL,
        role TEXT DEFAULT 'citizen',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    await run(`CREATE TABLE IF NOT EXISTS waterlogging_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        incident_type TEXT DEFAULT 'Waterlogging',
        road_name TEXT NOT NULL,
        area TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        depth TEXT NOT NULL,
        severity TEXT NOT NULL,
        passability TEXT NOT NULL,
        description TEXT,
        photo_url TEXT,
        status TEXT DEFAULT 'Pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    )`);

    await run(`CREATE TABLE IF NOT EXISTS safe_roads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        road_name TEXT NOT NULL,
        area TEXT NOT NULL,
        start_lat REAL,
        start_lng REAL,
        end_lat REAL,
        end_lng REAL,
        status TEXT DEFAULT 'Safe'
    )`);

    await run(`CREATE TABLE IF NOT EXISTS community_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sender_id INTEGER NOT NULL,
        channel TEXT NOT NULL CHECK (channel IN ('community', 'announcements')),
        message TEXT,
        photo_url TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
    )`);

    const reportColumns = await all('PRAGMA table_info(waterlogging_reports)');
    if (!reportColumns.some((column) => column.name === 'incident_type')) {
        await run("ALTER TABLE waterlogging_reports ADD COLUMN incident_type TEXT DEFAULT 'Waterlogging'");
    }

    const adminPassword = process.env.ADMIN_PASSWORD ||
        (process.env.NODE_ENV === 'production' ? '' : '123456');
    if (!adminPassword) {
        throw new Error('ADMIN_PASSWORD must be set in production to initialize the admin account.');
    }
    const adminHash = await bcrypt.hash(adminPassword, 10);
    await run(`INSERT INTO users (id, name, identifier, password, role)
            VALUES (1, 'System Admin', 'admin@drainwatch.com', ?, 'admin')
            ON CONFLICT(identifier) DO UPDATE SET password = excluded.password, role = 'admin'`, [adminHash]);

    await run(`INSERT OR IGNORE INTO safe_roads (id, road_name, area, start_lat, start_lng, end_lat, end_lng, status) VALUES
        (1, 'Mirpur Road (Dhanmondi 27 to Science Lab)', 'Dhanmondi', 23.7530, 90.3770, 23.7390, 90.3830, 'Safe'),
        (2, 'Airport Road (Uttara to Banani)', 'Uttara/Banani', 23.8680, 90.4000, 23.7937, 90.4047, 'Safe'),
        (3, 'Kakrail to Motijheel Main Road', 'Motijheel', 23.7350, 90.4100, 23.7250, 90.4180, 'Safe')`);
}

app.get('/api/health', (req, res) => {
    db.get('SELECT 1 AS healthy', (error) => {
        if (error) return res.status(503).json({ status: 'unavailable' });
        res.json({ status: 'ok' });
    });
});

const authenticate = (req, res, next) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'Authentication required' });

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(403).json({ message: 'Invalid or expired token' });
    }
};

app.post('/api/register', async (req, res) => {
    const { name, identifier, password } = req.body;
    if (!name || !identifier || !password) return res.status(400).json({ message: 'All fields are required' });
    if (password.length !== 6) return res.status(400).json({ message: 'Password must be exactly 6 characters' });

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        db.run('INSERT INTO users (name, identifier, password, role) VALUES (?, ?, ?, ?)',
            [name, identifier, hashedPassword, 'citizen'],
            function (err) {
                if (err) return res.status(400).json({ message: 'User already exists' });
                res.status(201).json({ message: 'Registration successful! Please login.' });
            }
        );
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

app.post('/api/login', (req, res) => {
    const { identifier, password } = req.body;
    db.get('SELECT * FROM users WHERE identifier = ?', [identifier], async (err, user) => {
        if (err || !user) return res.status(400).json({ message: 'User not found' });

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(400).json({ message: 'Invalid password' });

        const token = jwt.sign(
            { id: user.id, name: user.name, role: user.role, identifier: user.identifier },
            JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.json({
            message: 'Login successful',
            token,
            user: { id: user.id, name: user.name, role: user.role }
        });
    });
});

app.post('/api/reports', authenticate, upload.single('photo'), (req, res) => {
    const { incident_type, road_name, area, latitude, longitude, severity, passability, description } = req.body;
    const photo_url = req.file ? `/uploads/${req.file.filename}` : null;

    const requestedType = String(incident_type || 'Waterlogging').trim().toLowerCase();
    const normalizedType = requestedType === 'waterlogging' ? 'Waterlogging' :
        requestedType === 'blocked road' ? 'Blocked Road' : null;
    const allowedPassability = ['Passable', 'Difficult', 'Blocked'];
    const parsedLatitude = Number(latitude);
    const parsedLongitude = Number(longitude);
    if (!req.file) {
        return res.status(400).json({ message: 'A photo is required to submit a report' });
    }
    if (!road_name?.trim() || !area?.trim() || latitude === '' || longitude === '' ||
        !Number.isFinite(parsedLatitude) || !Number.isFinite(parsedLongitude) ||
        Math.abs(parsedLatitude) > 90 || Math.abs(parsedLongitude) > 180 || !severity) {
        return res.status(400).json({ message: 'Please fill in all required fields' });
    }
    if (!normalizedType ||
        !allowedPassability.includes(passability) ||
        !['Low', 'Moderate', 'High', 'Critical'].includes(severity)) {
        return res.status(400).json({ message: 'Select a valid incident type and road status' });
    }

    const query = `INSERT INTO waterlogging_reports 
        (user_id, incident_type, road_name, area, latitude, longitude, depth, severity, passability, description, photo_url, status) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`;

    db.run(query, [req.user.id, normalizedType, road_name, area, parsedLatitude, parsedLongitude, 'Not specified', severity, passability, description, photo_url], function (err) {
        if (err) return res.status(500).json({ message: 'Failed to save report' });
        res.status(201).json({ id: this.lastID, message: 'Report submitted successfully' });
    });
});

app.get('/api/reports', (req, res) => {
    const query = `SELECT r.*, u.name as reported_by 
                   FROM waterlogging_reports r 
                   LEFT JOIN users u ON r.user_id = u.id 
                   ORDER BY r.created_at DESC`;
    db.all(query, [], (err, rows) => {
        if (err) return res.status(500).json({ message: 'Failed to fetch reports' });
        res.json(rows);
    });
});

app.get('/api/safe-roads', (req, res) => {
    db.all('SELECT * FROM safe_roads', [], (err, rows) => {
        if (err) return res.status(500).json({ message: 'Failed to fetch safe roads' });
        res.json(rows);
    });
});

app.get('/api/community/messages', authenticate, (req, res) => {
    const channel = req.query.channel === 'announcements' ? 'announcements' : 'community';
    db.all(`SELECT recent.id, recent.sender_id, recent.channel, recent.message, recent.photo_url, recent.created_at,
                   u.name AS sender_name, u.role AS sender_role
            FROM (
                SELECT * FROM community_messages
                WHERE channel = ?
                ORDER BY created_at DESC, id DESC
                LIMIT 200
            ) recent
            JOIN users u ON u.id = recent.sender_id
            ORDER BY recent.created_at ASC, recent.id ASC`, [channel], (err, rows) => {
        if (err) return res.status(500).json({ message: 'Failed to fetch community updates' });
        res.json(rows);
    });
});

app.post('/api/community/messages', authenticate, upload.single('photo'), (req, res) => {
    const channel = req.body.channel === 'announcements' ? 'announcements' : 'community';
    const message = (req.body.message || '').trim();
    const photoUrl = req.file ? `/uploads/${req.file.filename}` : null;
    if (channel === 'announcements' && req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Only admins can post announcements' });
    }
    if (!message && !photoUrl) {
        return res.status(400).json({ message: 'Write a message or attach a photo' });
    }
    db.run('INSERT INTO community_messages (sender_id, channel, message, photo_url) VALUES (?, ?, ?, ?)',
        [req.user.id, channel, message || null, photoUrl],
        function (err) {
            if (err) return res.status(500).json({ message: 'Failed to post community update' });
            res.status(201).json({ id: this.lastID, channel, message, photo_url: photoUrl, sender_id: req.user.id });
        });
});

app.post('/api/route', (req, res) => {
    const startLat = Number(req.body.start_lat);
    const startLng = Number(req.body.start_lng);
    const endLat = Number(req.body.end_lat);
    const endLng = Number(req.body.end_lng);
    if (![startLat, startLng, endLat, endLng].every(Number.isFinite) ||
        Math.abs(startLat) > 90 || Math.abs(endLat) > 90 ||
        Math.abs(startLng) > 180 || Math.abs(endLng) > 180) {
        return res.status(400).json({ message: 'Starting location and destination are required' });
    }

    db.all(`SELECT r.*, u.name AS reported_by
            FROM waterlogging_reports r
            LEFT JOIN users u ON u.id = r.user_id
            WHERE r.status NOT IN ('Resolved', 'Rejected')
            ORDER BY r.created_at DESC`,
        [],
        (reportErr, reports) => {
            if (reportErr) return res.status(500).json({ message: 'Failed to evaluate reports' });
            db.all('SELECT * FROM safe_roads', [], (roadErr, roads) => {
                if (roadErr) return res.status(500).json({ message: 'Failed to evaluate routes' });

                const toRadians = (value) => value * Math.PI / 180;
                const distanceKm = (aLat, aLng, bLat, bLng) => {
                    const earthRadius = 6371;
                    const dLat = toRadians(bLat - aLat);
                    const dLng = toRadians(bLng - aLng);
                    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(aLat)) * Math.cos(toRadians(bLat)) * Math.sin(dLng / 2) ** 2;
                    return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                };
                const pointToSegmentKm = (pointLat, pointLng, start, end) => {
                    const meanLatitude = toRadians((pointLat + start.lat + end.lat) / 3);
                    const scaleX = 111.32 * Math.cos(meanLatitude);
                    const scaleY = 110.57;
                    const px = (pointLng - start.lng) * scaleX;
                    const py = (pointLat - start.lat) * scaleY;
                    const dx = (end.lng - start.lng) * scaleX;
                    const dy = (end.lat - start.lat) * scaleY;
                    const lengthSquared = dx * dx + dy * dy;
                    const projection = lengthSquared ? Math.max(0, Math.min(1, (px * dx + py * dy) / lengthSquared)) : 0;
                    return Math.hypot(px - projection * dx, py - projection * dy);
                };

                const directDistance = distanceKm(startLat, startLng, endLat, endLng);
                const candidates = [];
                roads.forEach((road) => {
                    const roadStatus = String(road.status || '').toLowerCase();
                    if (![road.start_lat, road.start_lng, road.end_lat, road.end_lng].every(Number.isFinite) ||
                        (roadStatus && !['safe', 'clear', 'passable'].includes(roadStatus))) return;
                    const forwardStart = { lat: road.start_lat, lng: road.start_lng };
                    const forwardEnd = { lat: road.end_lat, lng: road.end_lng };
                    const reverseStart = distanceKm(startLat, startLng, forwardStart.lat, forwardStart.lng) +
                        distanceKm(forwardStart.lat, forwardStart.lng, forwardEnd.lat, forwardEnd.lng) +
                        distanceKm(forwardEnd.lat, forwardEnd.lng, endLat, endLng);
                    const reverseEnd = distanceKm(startLat, startLng, forwardEnd.lat, forwardEnd.lng) +
                        distanceKm(forwardEnd.lat, forwardEnd.lng, forwardStart.lat, forwardStart.lng) +
                        distanceKm(forwardStart.lat, forwardStart.lng, endLat, endLng);
                    const reversed = reverseEnd < reverseStart;
                    const routeStart = reversed ? forwardEnd : forwardStart;
                    const routeEnd = reversed ? forwardStart : forwardEnd;
                    const length = distanceKm(routeStart.lat, routeStart.lng, routeEnd.lat, routeEnd.lng);
                    const nearbyReports = reports.filter((report) => {
                        const proximity = pointToSegmentKm(report.latitude, report.longitude, routeStart, routeEnd);
                        return proximity <= 1.5;
                    }).map((report) => ({
                        id: report.id,
                        road_name: report.road_name,
                        area: report.area,
                        incident_type: report.incident_type || 'Waterlogging',
                        severity: report.severity,
                        passability: report.passability,
                        status: report.status,
                        latitude: report.latitude,
                        longitude: report.longitude,
                        reported_by: report.reported_by,
                        distance_km: Number(pointToSegmentKm(report.latitude, report.longitude, routeStart, routeEnd).toFixed(2))
                    }));
                    const blockers = nearbyReports.filter((report) => report.passability === 'Blocked');
                    const risks = nearbyReports.filter((report) =>
                        report.passability !== 'Blocked' &&
                        (['High', 'Critical'].includes(report.severity) || report.passability === 'Difficult' || report.incident_type === 'Accident'));
                    const penalty = blockers.length * 100 + risks.reduce((score, report) =>
                        score + ({ Low: 1, Moderate: 3, High: 8, Critical: 14 }[report.severity] || 2), 0);
                    const accessDistance =
                        distanceKm(startLat, startLng, routeStart.lat, routeStart.lng) +
                        distanceKm(endLat, endLng, routeEnd.lat, routeEnd.lng);
                    candidates.push({
                        id: road.id,
                        road_name: road.road_name,
                        area: road.area,
                        status: road.status,
                        start_lat: routeStart.lat,
                        start_lng: routeStart.lng,
                        end_lat: routeEnd.lat,
                        end_lng: routeEnd.lng,
                        score: accessDistance + length + penalty,
                        estimated_km: length,
                        estimated_total_km: Number((accessDistance + length).toFixed(2)),
                        access_km: Number(accessDistance.toFixed(2)),
                        risk_score: penalty,
                        blocked: blockers.length > 0,
                        nearby_reports: nearbyReports,
                        blocked_roads: blockers.map((report) => report.road_name),
                        unsafe_areas: risks.map((report) => report.area)
                    });
                });

                candidates.sort((a, b) => a.score - b.score);
                const availableRoutes = candidates.filter((candidate) => !candidate.blocked);
                const route = availableRoutes[0] || candidates[0] || null;
                res.json({
                    direct_km: Number(directDistance.toFixed(2)),
                    recommended: route && !route.blocked ? route : null,
                    alternatives: candidates.slice(0, 3),
                    blocked_roads: [...new Set(reports.filter((report) => report.passability === 'Blocked').map((report) => report.road_name))],
                    safety_note: 'Only mapped road segments are assessed. Dashed access connectors are straight-line approximations, not turn-by-turn directions. Reports may be incomplete or outdated; verify local conditions before travelling.'
                });
            });
        });
});

app.put('/api/reports/:id/status', authenticate, (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ message: 'Admin access required' });
    const requestedStatus = req.body.status;
    if (!['Pending', 'Approved', 'Verified', 'Rejected', 'Resolved'].includes(requestedStatus)) {
        return res.status(400).json({ message: 'Select a valid report status' });
    }
    const status = requestedStatus === 'Verified' ? 'Approved' : requestedStatus;
    db.run('UPDATE waterlogging_reports SET status = ? WHERE id = ?', [status, req.params.id], function (err) {
        if (err) return res.status(500).json({ message: 'Failed to update status' });
        if (!this.changes) return res.status(404).json({ message: 'Report not found' });
        res.json({ message: `Report status updated to ${status}` });
    });
});

const PORT = process.env.PORT ? Number(process.env.PORT) : 3001;
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
}

initializeDatabase()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Server running at http://localhost:${PORT}`);
        });
    })
    .catch((error) => {
        console.error('Database initialization failed:', error);
        db.close(() => {
            process.exitCode = 1;
        });
    });
