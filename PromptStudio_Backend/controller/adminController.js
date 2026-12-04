const mongoose = require('mongoose');
const User = require('../models/UserModel');
const Prompt = require('../models/Prompt');
const Contact = require('../models/Contact');
const Activity = require('../models/Activity');
const Settings = require('../models/Settings');
const aiService = require('../services/aiService');
const { PROVIDERS } = require('../services/aiService');
const { encrypt } = require('../utils/crypto');
const validator = require('validator');
const emailService = require('../services/emailService');
const emailTemplates = require('../services/emailTemplates');
const { logActivity } = require('../services/activityService');

const DAY = 24 * 60 * 60 * 1000;
const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const clampInt = (v, def, min, max) => {
    const n = parseInt(v, 10);
    if (Number.isNaN(n)) return def;
    return Math.min(max, Math.max(min, n));
};

// @route GET /api/admin/overview
const getOverview = async (req, res) => {
    try {
        const now = new Date();
        const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        const since7 = new Date(now.getTime() - 7 * DAY);
        const since14 = new Date(startOfToday.getTime() - 13 * DAY);

        const [
            totalUsers, newUsersToday, newUsers7d, activeUsers7d, suspendedUsers,
            totalPrompts, promptsToday, prompts7d,
            pendingContacts,
            promptsByDay, signupsByDay, topCategories, providerUsage, tokenAgg, latencyAgg
        ] = await Promise.all([
            User.countDocuments(),
            User.countDocuments({ createdAt: { $gte: startOfToday } }),
            User.countDocuments({ createdAt: { $gte: since7 } }),
            Prompt.distinct('user', { createdAt: { $gte: since7 } }).then((ids) => ids.length),
            User.countDocuments({ isActive: false }),
            Prompt.countDocuments(),
            Prompt.countDocuments({ createdAt: { $gte: startOfToday } }),
            Prompt.countDocuments({ createdAt: { $gte: since7 } }),
            Contact.countDocuments({ status: 'pending', isArchived: false }),
            Prompt.aggregate([
                { $match: { createdAt: { $gte: since14 } } },
                { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } }
            ]),
            User.aggregate([
                { $match: { createdAt: { $gte: since14 } } },
                { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } }
            ]),
            Prompt.aggregate([
                { $match: { createdAt: { $gte: new Date(now.getTime() - 30 * DAY) } } },
                { $group: { _id: { $ifNull: ['$categoryLabel', '$category'] }, count: { $sum: 1 } } },
                { $sort: { count: -1 } },
                { $limit: 8 }
            ]),
            Prompt.aggregate([
                { $match: { createdAt: { $gte: new Date(now.getTime() - 30 * DAY) } } },
                { $group: { _id: { $ifNull: ['$provider', 'unknown'] }, count: { $sum: 1 } } },
                { $sort: { count: -1 } }
            ]),
            Prompt.aggregate([{ $group: { _id: null, total: { $sum: '$tokens' } } }]),
            Prompt.aggregate([
                { $match: { createdAt: { $gte: since7 }, latencyMs: { $gt: 0 } } },
                { $group: { _id: null, avg: { $avg: '$latencyMs' } } }
            ])
        ]);

        const byDay = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.count]));
        const promptMap = byDay(promptsByDay);
        const signupMap = byDay(signupsByDay);
        const daily = [];
        for (let i = 0; i < 14; i += 1) {
            const d = new Date(since14.getTime() + i * DAY).toISOString().slice(0, 10);
            daily.push({ date: d, prompts: promptMap[d] || 0, signups: signupMap[d] || 0 });
        }

        res.json({
            success: true,
            data: {
                users: { total: totalUsers, newToday: newUsersToday, new7d: newUsers7d, active7d: activeUsers7d, suspended: suspendedUsers },
                prompts: { total: totalPrompts, today: promptsToday, last7d: prompts7d, totalTokens: tokenAgg[0]?.total || 0, avgLatencyMs7d: Math.round(latencyAgg[0]?.avg || 0) },
                contacts: { pending: pendingContacts },
                daily,
                topCategories: topCategories.map((c) => ({ category: c._id || 'unknown', count: c.count })),
                providerUsage: providerUsage.map((p) => ({ provider: p._id, count: p.count })),
                ai: aiService.getProviderInfo(),
                system: {
                    uptimeSeconds: Math.round(process.uptime()),
                    db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
                    node: process.version,
                    environment: process.env.NODE_ENV || 'development'
                }
            }
        });
    } catch (error) {
        console.error('Admin overview error:', error);
        res.status(500).json({ success: false, message: 'Failed to load overview' });
    }
};

// @route GET /api/admin/activity?page&limit&type&user
const getActivity = async (req, res) => {
    try {
        const page = clampInt(req.query.page, 1, 1, 10000);
        const limit = clampInt(req.query.limit, 30, 1, 100);
        const query = {};
        if (req.query.type && Activity.TYPES.includes(req.query.type)) query.type = req.query.type;
        if (req.query.type && req.query.type.endsWith('.*')) {
            query.type = { $regex: `^${escapeRegex(req.query.type.slice(0, -2))}\\.` };
        }
        if (req.query.user && mongoose.isValidObjectId(req.query.user)) query.user = req.query.user;

        const [items, total] = await Promise.all([
            Activity.find(query)
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .populate('user', 'name email role')
                .lean(),
            Activity.countDocuments(query)
        ]);

        res.json({
            success: true,
            data: {
                items,
                types: Activity.TYPES,
                pagination: { page, limit, total, pages: Math.ceil(total / limit) }
            }
        });
    } catch (error) {
        console.error('Admin activity error:', error);
        res.status(500).json({ success: false, message: 'Failed to load activity' });
    }
};

// @route GET /api/admin/users?page&limit&search&role&status
const getUsers = async (req, res) => {
    try {
        const page = clampInt(req.query.page, 1, 1, 10000);
        const limit = clampInt(req.query.limit, 20, 1, 100);
        const query = {};
        if (req.query.search) {
            const safe = escapeRegex(String(req.query.search).slice(0, 100));
            query.$or = [{ name: { $regex: safe, $options: 'i' } }, { email: { $regex: safe, $options: 'i' } }];
        }
        if (['user', 'admin'].includes(req.query.role)) query.role = req.query.role;
        if (req.query.status === 'suspended') query.isActive = false;
        if (req.query.status === 'active') query.isActive = { $ne: false };

        const [users, total] = await Promise.all([
            User.find(query)
                .select('name email role isActive promptCount promptLimit dailyUsage lastPromptAt lastLoginAt createdAt isPremium')
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            User.countDocuments(query)
        ]);

        res.json({ success: true, data: { users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
    } catch (error) {
        console.error('Admin users error:', error);
        res.status(500).json({ success: false, message: 'Failed to load users' });
    }
};

// @route PATCH /api/admin/users/:id   { role?, promptLimit?, isActive? }
const updateUser = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid user id' });
        }
        const user = await User.findById(req.params.id);
        if (!user) return res.status(404).json({ success: false, message: 'User not found' });

        const changes = {};
        const { role, promptLimit, isActive } = req.body || {};
        const isSelf = String(user._id) === String(req.userId);

        if (role !== undefined) {
            if (!['user', 'admin'].includes(role)) return res.status(400).json({ success: false, message: 'Role must be user or admin' });
            if (isSelf && role !== 'admin') return res.status(400).json({ success: false, message: 'You cannot remove your own admin role' });
            user.role = role;
            changes.role = role;
        }
        if (promptLimit !== undefined) {
            const n = parseInt(promptLimit, 10);
            if (Number.isNaN(n) || n < 0 || n > 10000) return res.status(400).json({ success: false, message: 'Daily limit must be between 0 and 10000' });
            user.promptLimit = n;
            changes.promptLimit = n;
        }
        if (isActive !== undefined) {
            if (isSelf && isActive === false) return res.status(400).json({ success: false, message: 'You cannot suspend your own account' });
            user.isActive = !!isActive;
            changes.isActive = !!isActive;
            if (!isActive) user.refreshTokens = []; // sign them out everywhere
        }

        await user.save();
        logActivity('admin.user_update', { req, message: `Updated ${user.email}`, meta: { target: user._id, changes } });

        res.json({ success: true, message: 'User updated', data: { user: user.toJSON() } });
    } catch (error) {
        console.error('Admin update user error:', error);
        res.status(500).json({ success: false, message: 'Failed to update user' });
    }
};

const serializeSettings = (doc) => ({
    ...aiService.getProviderInfo(),
    email: emailService.getInfo(),
    defaultDailyLimit: doc.defaultDailyLimit,
    announcement: doc.announcement,
    updatedAt: doc.updatedAt
});

// @route GET /api/admin/settings
const getSettings = async (req, res) => {
    try {
        const doc = await Settings.getSingleton();
        res.json({ success: true, data: serializeSettings(doc) });
    } catch (error) {
        console.error('Admin get settings error:', error);
        res.status(500).json({ success: false, message: 'Failed to load settings' });
    }
};

/**
 * @route PUT /api/admin/settings
 * Body: {
 *   providers?: { groq?: { apiKey?, clearKey?, model?, enabled? }, gemini?: {...}, openai?: {...} },
 *   providerOrder?: ['groq','gemini','openai'],
 *   defaultDailyLimit?: number,
 *   announcement?: string
 * }
 * API keys are write-only: they are encrypted at rest and never returned in full.
 */
const updateSettings = async (req, res) => {
    try {
        const doc = await Settings.getSingleton();
        const body = req.body || {};
        const changed = [];

        if (body.providers && typeof body.providers === 'object') {
            for (const p of PROVIDERS) {
                const input = body.providers[p];
                if (!input) continue;
                const target = doc.providers[p] || {};
                if (typeof input.enabled === 'boolean') { target.enabled = input.enabled; changed.push(`${p}.enabled`); }
                if (typeof input.model === 'string' && input.model.trim()) {
                    if (input.model.length > 100) return res.status(400).json({ success: false, message: 'Model name is too long' });
                    target.model = input.model.trim();
                    changed.push(`${p}.model`);
                }
                if (input.clearKey === true) { target.encryptedKey = ''; changed.push(`${p}.key_cleared`); }
                if (typeof input.apiKey === 'string' && input.apiKey.trim()) {
                    const key = input.apiKey.trim().replace(/['"\s]/g, '');
                    if (key.length < 10 || key.length > 300) return res.status(400).json({ success: false, message: `The ${p} key doesn't look valid` });
                    target.encryptedKey = encrypt(key);
                    changed.push(`${p}.key`);
                }
                target.updatedAt = new Date();
                doc.providers[p] = target;
            }
            doc.markModified('providers');
        }

        if (body.email && typeof body.email === 'object') {
            const input = body.email;
            const target = doc.email || {};
            if (typeof input.enabled === 'boolean') { target.enabled = input.enabled; changed.push('email.enabled'); }
            for (const field of ['senderEmail', 'notifyEmail']) {
                if (typeof input[field] === 'string') {
                    const v = input[field].trim();
                    if (v && !validator.isEmail(v)) {
                        return res.status(400).json({ success: false, message: `${field === 'senderEmail' ? 'Sender' : 'Notification'} email isn't a valid address` });
                    }
                    target[field] = v;
                    changed.push(`email.${field}`);
                }
            }
            if (typeof input.senderName === 'string') {
                target.senderName = input.senderName.trim().slice(0, 80);
                changed.push('email.senderName');
            }
            if (input.clearKey === true) { target.encryptedKey = ''; changed.push('email.key_cleared'); }
            if (typeof input.apiKey === 'string' && input.apiKey.trim()) {
                const key = input.apiKey.trim().replace(/['"\s]/g, '');
                if (key.length < 20 || key.length > 300) return res.status(400).json({ success: false, message: "That Brevo API key doesn't look valid" });
                target.encryptedKey = encrypt(key);
                changed.push('email.key');
            }
            target.updatedAt = new Date();
            doc.email = target;
            doc.markModified('email');
        }

        if (Array.isArray(body.providerOrder)) {
            const order = body.providerOrder.filter((p) => PROVIDERS.includes(p));
            if (new Set(order).size !== order.length || order.length === 0) {
                return res.status(400).json({ success: false, message: 'Provider order must list each provider once' });
            }
            PROVIDERS.forEach((p) => { if (!order.includes(p)) order.push(p); });
            doc.providerOrder = order;
            changed.push('providerOrder');
        }

        if (body.defaultDailyLimit !== undefined) {
            const n = parseInt(body.defaultDailyLimit, 10);
            if (Number.isNaN(n) || n < 1 || n > 10000) return res.status(400).json({ success: false, message: 'Default daily limit must be between 1 and 10000' });
            doc.defaultDailyLimit = n;
            changed.push('defaultDailyLimit');
        }

        if (typeof body.announcement === 'string') {
            doc.announcement = body.announcement.slice(0, 280);
            changed.push('announcement');
        }

        doc.updatedBy = req.userId;
        await doc.save();
        aiService.applySettings(doc);
        emailService.applySettings(doc);

        // Never log key material — only which fields changed
        logActivity('admin.settings_update', { req, message: 'Updated platform settings', meta: { changed } });

        res.json({ success: true, message: 'Settings saved', data: serializeSettings(doc) });
    } catch (error) {
        console.error('Admin update settings error:', error);
        res.status(500).json({ success: false, message: 'Failed to save settings' });
    }
};

// @route POST /api/admin/settings/test   { provider }
const testProvider = async (req, res) => {
    try {
        const { provider } = req.body || {};
        if (!PROVIDERS.includes(provider)) return res.status(400).json({ success: false, message: 'Unknown provider' });
        const result = await aiService.testProvider(provider);
        logActivity('admin.provider_test', { req, message: `Tested ${provider}: ${result.success ? 'ok' : 'failed'}`, meta: { provider, success: result.success, latencyMs: result.latencyMs } });
        res.json({ success: true, data: result });
    } catch (error) {
        console.error('Admin test provider error:', error);
        res.status(500).json({ success: false, message: 'Provider test failed' });
    }
};

// @route POST /api/admin/settings/test-email   { to? }  — defaults to the signed-in admin's address
const testEmail = async (req, res) => {
    try {
        let to = typeof req.body?.to === 'string' ? req.body.to.trim() : '';
        if (!to) {
            const me = await User.findById(req.userId).select('email');
            to = me?.email || '';
        }
        if (!validator.isEmail(to)) return res.status(400).json({ success: false, message: 'Enter a valid email address' });

        const started = Date.now();
        try {
            const result = await emailService.send({ to, ...emailTemplates.testEmail() });
            logActivity('admin.email_test', { req, message: `Sent test email to ${to}`, meta: { success: true } });
            return res.json({ success: true, data: { success: true, message: `Test email sent to ${to}`, messageId: result.messageId, latencyMs: Date.now() - started } });
        } catch (error) {
            logActivity('admin.email_test', { req, message: 'Test email failed', meta: { success: false, error: error.message } });
            return res.json({ success: true, data: { success: false, message: error.message } });
        }
    } catch (error) {
        console.error('Admin test email error:', error);
        res.status(500).json({ success: false, message: 'Test email failed' });
    }
};

// @route GET /api/admin/prompts?page&limit  — latest prompts across all users
const getRecentPrompts = async (req, res) => {
    try {
        const page = clampInt(req.query.page, 1, 1, 10000);
        const limit = clampInt(req.query.limit, 20, 1, 100);
        const [prompts, total] = await Promise.all([
            Prompt.find()
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .select('input generatedPrompt category categoryLabel targetModel provider model tokens latencyMs isEnhanced createdAt user')
                .populate('user', 'name email')
                .lean(),
            Prompt.countDocuments()
        ]);
        res.json({ success: true, data: { prompts, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
    } catch (error) {
        console.error('Admin prompts error:', error);
        res.status(500).json({ success: false, message: 'Failed to load prompts' });
    }
};

module.exports = {
    getOverview,
    getActivity,
    getUsers,
    updateUser,
    getSettings,
    updateSettings,
    testProvider,
    testEmail,
    getRecentPrompts
};
