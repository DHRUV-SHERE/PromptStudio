const crypto = require('crypto');

// AES-256-GCM encryption for secrets stored in the database (API keys).
// The encryption key is derived from SETTINGS_ENCRYPTION_KEY (preferred) or JWT_SECRET.
const getKey = () => {
    const secret = process.env.SETTINGS_ENCRYPTION_KEY || process.env.JWT_SECRET;
    if (!secret) {
        throw new Error('SETTINGS_ENCRYPTION_KEY or JWT_SECRET must be set to store API keys');
    }
    return crypto.createHash('sha256').update(String(secret)).digest();
};

const encrypt = (plainText) => {
    if (!plainText) return '';
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
    const encrypted = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [iv.toString('base64'), tag.toString('base64'), encrypted.toString('base64')].join(':');
};

const decrypt = (payload) => {
    if (!payload) return '';
    try {
        const [ivB64, tagB64, dataB64] = payload.split(':');
        const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), Buffer.from(ivB64, 'base64'));
        decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
        return Buffer.concat([
            decipher.update(Buffer.from(dataB64, 'base64')),
            decipher.final()
        ]).toString('utf8');
    } catch (error) {
        console.error('Failed to decrypt stored secret (was the encryption key changed?)');
        return '';
    }
};

// Show only enough of a key to recognise it: "gsk_…a1B2"
const maskKey = (key) => {
    if (!key) return '';
    if (key.length <= 8) return '••••';
    return `${key.slice(0, 4)}…${key.slice(-4)}`;
};

module.exports = { encrypt, decrypt, maskKey };
