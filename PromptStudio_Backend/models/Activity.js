const mongoose = require('mongoose');

const ACTIVITY_TYPES = [
    'user.register',
    'user.login',
    'user.login_failed',
    'prompt.generate',
    'prompt.refine',
    'prompt.delete',
    'contact.submit',
    'admin.settings_update',
    'admin.user_update',
    'admin.provider_test',
    'admin.email_test',
    'system.email_failed',
    'system.keepalive'
];

const ActivitySchema = new mongoose.Schema({
    type: { type: String, enum: ACTIVITY_TYPES, required: true, index: true },
    message: { type: String, default: '' },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
    ip: String,
    userAgent: String
}, { timestamps: { createdAt: true, updatedAt: false } });

ActivitySchema.index({ createdAt: -1 });
// Keep the log bounded: entries expire after 90 days.
ActivitySchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

ActivitySchema.statics.TYPES = ACTIVITY_TYPES;

module.exports = mongoose.model('Activity', ActivitySchema);
