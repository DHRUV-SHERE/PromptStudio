const dotenv = require('dotenv');
// Load environment variables FIRST
dotenv.config();

console.log('🔧 Environment check:');
console.log('NODE_ENV:', process.env.NODE_ENV);
console.log('PORT:', process.env.PORT);
console.log('MONGODB_URI exists:', !!process.env.MONGODB_URI);
console.log('JWT_SECRET exists:', !!process.env.JWT_SECRET);

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
const mongoose = require('mongoose');
const connectDB = require('./config/database');
const authRoutes = require('./routes/authRoutes');
const contactRoutes = require('./routes/contactRoutes');
const promptRoutes = require('./routes/promptRoutes');
const adminRoutes = require('./routes/adminRoutes');
const aiService = require('./services/aiService');
const Settings = require('./models/Settings');

// Initialize Express
const app = express();

// Render/Vercel sit behind a proxy: trust it so req.ip is the real client IP
app.set('trust proxy', 1);

// CORS Configuration
const corsOptions = {
    origin: [
        'https://thepromptstudio.vercel.app', 
        'https://promptstudio-vqbn.onrender.com',
        'http://localhost:5173', 
        'http://localhost:3000',
        ...(process.env.CLIENT_URL ? [process.env.CLIENT_URL] : [])
    ],
    credentials: true,
    optionsSuccessStatus: 200
};

// Apply CORS middleware
app.use(cors(corsOptions));

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Request logging
app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.originalUrl}`);
    next();
});

// Health check
app.get('/health', (req, res) => {
    res.status(200).json({ 
        success: true,
        message: 'Server is healthy',
        timestamp: new Date().toISOString(),
        environment: process.env.NODE_ENV || 'development'
    });
});

// API Documentation
app.get('/api', (req, res) => {
    res.json({ 
        success: true,
        message: 'PromptStudio API',
        version: '1.0.0',
        endpoints: {
            auth: '/api/auth/*',
            prompts: '/api/prompts/*',
            contact: '/api/contact/*',
            admin: '/api/admin/*',
            keepAlive: '/api/keep-alive',
            status: '/api/status'
        }
    });
});

// Keep-alive endpoint for external cron (e.g. cron-job.org) so the Render instance never sleeps.
// GET or HEAD /api/keep-alive  — if KEEPALIVE_TOKEN is set, pass it as ?token=...
const keepAlive = async (req, res) => {
    const expected = process.env.KEEPALIVE_TOKEN;
    if (expected && req.query.token !== expected) {
        return res.status(403).json({ ok: false, message: 'Invalid token' });
    }
    let db = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
    if (db === 'connected') {
        try {
            await Promise.race([
                mongoose.connection.db.admin().ping(),
                new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000))
            ]);
        } catch (e) {
            db = 'slow';
        }
    }
    res.set('Cache-Control', 'no-store');
    if (req.method === 'HEAD') return res.status(200).end();
    res.status(200).json({ ok: true, db, uptime: Math.round(process.uptime()), time: new Date().toISOString() });
};
app.get('/api/keep-alive', keepAlive);
app.head('/api/keep-alive', keepAlive);

// Public platform status (announcement banner + active AI engine)
app.get('/api/status', async (req, res) => {
    let announcement = '';
    try {
        const doc = await Settings.getSingleton();
        announcement = doc.announcement || '';
    } catch (e) { /* DB not ready */ }
    res.json({ success: true, data: { announcement, ai: aiService.getModelInfo() } });
});

// Test route
app.get('/api/test', (req, res) => {
    res.json({
        success: true,
        message: 'API is working',
        timestamp: new Date().toISOString()
    });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/prompts', promptRoutes);
app.use('/api/admin', adminRoutes);

// Root route
app.get('/', (req, res) => {
    res.redirect('/api');
});

// Static files in production
if (process.env.NODE_ENV === 'production') {
    const publicPath = path.join(__dirname, 'public');
    const fs = require('fs');
    
    if (fs.existsSync(publicPath)) {
        console.log('📁 Serving static files from:', publicPath);
        app.use(express.static(publicPath));
        
        // Serve React app for frontend routes
        const frontendRoutes = ['/home', '/login', '/register', '/generator', '/dashboard', '/history', '/profile', '/about', '/contact'];
        
        frontendRoutes.forEach(route => {
            app.get(route, (req, res) => {
                res.sendFile(path.join(publicPath, 'index.html'));
            });
        });
        
        // Home page
        app.get('/', (req, res) => {
            res.sendFile(path.join(publicPath, 'index.html'));
        });
    }
}

// 404 handler
app.use((req, res) => {
    // Check if it's an API route
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({
            success: false,
            message: `API endpoint ${req.method} ${req.originalUrl} not found`,
            timestamp: new Date().toISOString(),
            suggestion: 'Visit /api for available endpoints'
        });
    }
    
    // For non-API routes in production, serve index.html if it exists
    if (process.env.NODE_ENV === 'production') {
        const publicPath = path.join(__dirname, 'public');
        const indexPath = path.join(publicPath, 'index.html');
        const fs = require('fs');
        
        if (fs.existsSync(indexPath)) {
            return res.sendFile(indexPath);
        }
    }
    
    // Default 404
    res.status(404).json({
        success: false,
        message: `Route ${req.method} ${req.originalUrl} not found`,
        timestamp: new Date().toISOString()
    });
});

// Global error handler
app.use((err, req, res, next) => {
    console.error('Server Error:', err.message);
    
    if (err.message.includes('CORS')) {
        return res.status(403).json({
            success: false,
            message: 'CORS Error: Request origin not allowed'
        });
    }
    
    res.status(err.status || 500).json({ 
        success: false, 
        message: 'Internal server error',
        error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
});

// Connect to Database
connectDB().then(() => {
    console.log('✅ Database connection established');
    // Load admin-managed provider keys/models (falls back to env vars)
    Settings.getSingleton()
        .then((doc) => {
            aiService.applySettings(doc);
            require('./services/emailService').applySettings(doc);
        })
        .catch((e) => console.error('Could not load admin settings, using env:', e.message));
}).catch(err => {
    console.error('❌ Failed to connect to database:', err.message);
    // Don't exit for now, let server start for debugging
});

// Start server
const PORT = process.env.PORT || 5000;
const HOST = '0.0.0.0';

app.listen(PORT, HOST, () => {
    console.log(`
    ✅ Server running on port ${PORT}
    🌍 Environment: ${process.env.NODE_ENV || 'development'}
    🔗 Health: http://localhost:${PORT}/health
    🌐 Allowed Origins: ${corsOptions.origin.join(', ')}
    `);
});

module.exports = app;