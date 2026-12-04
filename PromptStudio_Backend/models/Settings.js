const mongoose = require('mongoose');

// Single-document collection holding platform configuration editable from the admin panel.
const ProviderSchema = new mongoose.Schema({
    enabled: { type: Boolean, default: true },
    model: { type: String, default: '' },
    // AES-256-GCM encrypted API key (see utils/crypto.js). Empty = fall back to env var.
    encryptedKey: { type: String, default: '' },
    updatedAt: Date
}, { _id: false });

const SettingsSchema = new mongoose.Schema({
    key: { type: String, default: 'platform', unique: true },
    providers: {
        groq: { type: ProviderSchema, default: () => ({}) },
        gemini: { type: ProviderSchema, default: () => ({}) },
        openai: { type: ProviderSchema, default: () => ({}) }
    },
    providerOrder: {
        type: [String],
        default: ['groq', 'gemini', 'openai']
    },
    // Transactional email (Brevo HTTP API). Empty values fall back to env vars.
    email: {
        enabled: { type: Boolean, default: true },
        encryptedKey: { type: String, default: '' },
        senderEmail: { type: String, default: '', trim: true, lowercase: true },
        senderName: { type: String, default: '', trim: true, maxlength: 80 },
        notifyEmail: { type: String, default: '', trim: true, lowercase: true },
        updatedAt: Date
    },
    defaultDailyLimit: { type: Number, default: 10, min: 1, max: 10000 },
    announcement: { type: String, default: '', maxlength: 280 },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

SettingsSchema.statics.getSingleton = async function () {
    let doc = await this.findOne({ key: 'platform' });
    if (!doc) doc = await this.create({ key: 'platform' });
    return doc;
};

module.exports = mongoose.model('Settings', SettingsSchema);
