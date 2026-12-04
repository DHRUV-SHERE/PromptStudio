const Activity = require('../models/Activity');

// Fire-and-forget activity logging. Never throws into the request path.
const logActivity = (type, { req, user, message = '', meta = {} } = {}) => {
    Activity.create({
        type,
        message,
        user: user || req?.userId || undefined,
        meta,
        ip: req ? (req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip) : undefined,
        userAgent: req?.headers?.['user-agent']
    }).catch((error) => {
        console.error(`Activity log failed (${type}):`, error.message);
    });
};

module.exports = { logActivity };
