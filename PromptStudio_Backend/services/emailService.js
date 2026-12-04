const { decrypt, maskKey } = require('../utils/crypto');

/**
 * Transactional email via Brevo's HTTP API (https://api.brevo.com/v3/smtp/email).
 * Uses HTTPS (port 443), so it works on hosts that block outbound SMTP such as Render.
 *
 * Config precedence: admin console settings (DB) → environment variables.
 *   BREVO_API_KEY      – Brevo API key (xkeysib-…)
 *   EMAIL_FROM         – sender address; must be a verified sender/domain in Brevo
 *   EMAIL_FROM_NAME    – sender display name (default "PromptStudio")
 *   CONTACT_EMAIL      – where new contact-form notifications go
 */

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

class EmailService {
    constructor() {
        this.config = this.buildConfigFromEnv();
        this.health = { lastSentAt: null, lastErrorAt: null, lastError: null, sent: 0, failures: 0 };
    }

    buildConfigFromEnv() {
        const apiKey = (process.env.BREVO_API_KEY || '').trim().replace(/['"]/g, '');
        return {
            enabled: true,
            apiKey,
            keySource: apiKey ? 'env' : 'none',
            senderEmail: process.env.EMAIL_FROM || process.env.EMAIL_USER || '',
            senderName: process.env.EMAIL_FROM_NAME || 'PromptStudio',
            notifyEmail: process.env.CONTACT_EMAIL || process.env.EMAIL_FROM || process.env.EMAIL_USER || ''
        };
    }

    /** Merge the admin Settings document's `email` block over env config. */
    applySettings(settingsDoc) {
        const config = this.buildConfigFromEnv();
        const s = settingsDoc?.email;
        if (s) {
            if (typeof s.enabled === 'boolean') config.enabled = s.enabled;
            if (s.senderEmail) config.senderEmail = s.senderEmail;
            if (s.senderName) config.senderName = s.senderName;
            if (s.notifyEmail) config.notifyEmail = s.notifyEmail;
            if (s.encryptedKey) {
                const key = decrypt(s.encryptedKey);
                if (key) {
                    config.apiKey = key;
                    config.keySource = 'admin';
                }
            }
        }
        this.config = config;
    }

    isConfigured() {
        return !!(this.config.enabled && this.config.apiKey && this.config.senderEmail);
    }

    getInfo() {
        const c = this.config;
        return {
            provider: 'brevo',
            enabled: c.enabled,
            configured: this.isConfigured(),
            keySet: !!c.apiKey,
            keyPreview: maskKey(c.apiKey),
            keySource: c.keySource,
            senderEmail: c.senderEmail,
            senderName: c.senderName,
            notifyEmail: c.notifyEmail,
            health: this.health
        };
    }

    /**
     * Send one email. Resolves with { messageId } or throws with a readable message.
     * @param {{to: string|{email:string,name?:string}|Array, subject: string, html: string, text?: string, replyTo?: {email:string,name?:string}, senderName?: string}} msg
     */
    async send({ to, subject, html, text, replyTo, senderName }) {
        if (!this.config.enabled) throw new Error('Email sending is turned off in the admin console');
        if (!this.config.apiKey) throw new Error('No Brevo API key configured');
        if (!this.config.senderEmail) throw new Error('No sender email configured');

        const recipients = (Array.isArray(to) ? to : [to])
            .filter(Boolean)
            .map((r) => (typeof r === 'string' ? { email: r } : r));
        if (!recipients.length) throw new Error('No recipient');

        const body = {
            sender: { email: this.config.senderEmail, name: senderName || this.config.senderName },
            to: recipients,
            subject,
            htmlContent: html,
            ...(text ? { textContent: text } : {}),
            ...(replyTo?.email ? { replyTo } : {})
        };

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        try {
            const res = await fetch(BREVO_URL, {
                method: 'POST',
                headers: {
                    'api-key': this.config.apiKey,
                    'content-type': 'application/json',
                    accept: 'application/json'
                },
                body: JSON.stringify(body),
                signal: controller.signal
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(`Brevo ${res.status}: ${data.message || data.code || res.statusText}`);
            }
            this.health.sent += 1;
            this.health.lastSentAt = new Date();
            return { messageId: data.messageId };
        } catch (error) {
            const message = error.name === 'AbortError' ? 'Brevo request timed out' : error.message;
            this.health.failures += 1;
            this.health.lastErrorAt = new Date();
            this.health.lastError = String(message).slice(0, 200);
            throw new Error(message);
        } finally {
            clearTimeout(timer);
        }
    }
}

const emailService = new EmailService();

module.exports = emailService;
