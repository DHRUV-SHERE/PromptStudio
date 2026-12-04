const { GoogleGenerativeAI } = require('@google/generative-ai');
const OpenAI = require('openai');
const { decrypt, maskKey } = require('../utils/crypto');

/**
 * AI service with pluggable providers.
 *
 * Providers: groq (OpenAI-compatible API), gemini, openai.
 * Keys/models come from the admin Settings document first, then environment variables.
 * Providers are tried in the configured order; if all fail, an offline template is used.
 */

const PROVIDERS = ['groq', 'gemini', 'openai'];

const PROVIDER_META = {
    groq: {
        label: 'Groq',
        envKey: 'GROQ_API_KEY',
        envModel: 'GROQ_MODEL',
        defaultModel: 'llama-3.3-70b-versatile',
        suggestedModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b']
    },
    gemini: {
        label: 'Gemini',
        envKey: 'GEMINI_API_KEY',
        envModel: 'GEMINI_MODEL',
        defaultModel: 'gemini-2.5-flash',
        suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro']
    },
    openai: {
        label: 'OpenAI',
        envKey: 'OPENAI_API_KEY',
        envModel: 'OPENAI_MODEL',
        defaultModel: 'gpt-4o-mini',
        suggestedModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini']
    }
};

// How the final prompt should be shaped for each target tool.
const TARGET_GUIDANCE = {
    'chatgpt': 'Target: ChatGPT. Structure the prompt with a clear role, context, task, constraints and the exact output format. Use short labelled sections.',
    'claude': 'Target: Claude. Use clear sections (you may use XML-style tags such as <context>, <task>, <constraints>, <output_format>). Be explicit about tone and what to avoid.',
    'gemini': 'Target: Gemini. Use a clear role, a step-by-step task, constraints and the expected output format.',
    'midjourney': 'Target: Midjourney. Output ONE paragraph of comma-separated visual descriptors (subject, setting, composition, lighting, style, lens, color), then Midjourney parameters such as --ar, --style, --v at the end. No sections, no line breaks.',
    'dalle': 'Target: DALL·E. Output one rich descriptive paragraph in natural language describing subject, setting, composition, lighting and style. No parameters.',
    'stable-diffusion': 'Target: Stable Diffusion. Output two lines: "Prompt:" with weighted comma-separated descriptors, and "Negative prompt:" with things to avoid.',
    'video': 'Target: a text-to-video model (Sora, Runway, Veo). Describe shots in order with camera movement, subject action, setting, lighting, pacing and duration.',
    'any': 'Target: any modern LLM. Structure the prompt with role, context, task, constraints and output format.'
};

const CATEGORIES = ['creative', 'marketing', 'coding', 'storytelling', 'business'];

class AIService {
    constructor() {
        this.config = this.buildConfigFromEnv();
        this.clients = {};
        this.health = {};
        PROVIDERS.forEach((p) => {
            this.health[p] = { lastSuccessAt: null, lastErrorAt: null, lastError: null, calls: 0, failures: 0 };
        });
        this.currentProvider = null;
        this.buildClients();
    }

    // ---------- configuration ----------

    buildConfigFromEnv() {
        const providers = {};
        PROVIDERS.forEach((p) => {
            const meta = PROVIDER_META[p];
            const key = (process.env[meta.envKey] || '').trim().replace(/['"]/g, '');
            providers[p] = {
                enabled: true,
                apiKey: key,
                keySource: key ? 'env' : 'none',
                model: process.env[meta.envModel] || meta.defaultModel
            };
        });
        return { providers, providerOrder: [...PROVIDERS] };
    }

    /** Merge admin Settings (from DB) over env config and rebuild clients. */
    applySettings(settingsDoc) {
        const config = this.buildConfigFromEnv();
        if (settingsDoc) {
            PROVIDERS.forEach((p) => {
                const s = settingsDoc.providers?.[p];
                if (!s) return;
                if (typeof s.enabled === 'boolean') config.providers[p].enabled = s.enabled;
                if (s.model) config.providers[p].model = s.model;
                if (s.encryptedKey) {
                    const key = decrypt(s.encryptedKey);
                    if (key) {
                        config.providers[p].apiKey = key;
                        config.providers[p].keySource = 'admin';
                    }
                }
            });
            if (Array.isArray(settingsDoc.providerOrder) && settingsDoc.providerOrder.length) {
                const order = settingsDoc.providerOrder.filter((p) => PROVIDERS.includes(p));
                PROVIDERS.forEach((p) => { if (!order.includes(p)) order.push(p); });
                config.providerOrder = order;
            }
        }
        this.config = config;
        this.buildClients();
        console.log(`🤖 AI providers ready: ${this.getActiveProviders().join(' → ') || 'none (offline templates)'}`);
    }

    async loadSettingsFromDb() {
        try {
            const Settings = require('../models/Settings');
            const doc = await Settings.getSingleton();
            this.applySettings(doc);
        } catch (error) {
            console.error('Could not load AI settings from DB, using env:', error.message);
        }
    }

    buildClients() {
        this.clients = {};
        const { providers } = this.config;
        if (providers.groq.apiKey) {
            this.clients.groq = new OpenAI({
                apiKey: providers.groq.apiKey,
                baseURL: 'https://api.groq.com/openai/v1',
                timeout: 30000,
                maxRetries: 1
            });
        }
        if (providers.openai.apiKey) {
            this.clients.openai = new OpenAI({ apiKey: providers.openai.apiKey, timeout: 30000, maxRetries: 1 });
        }
        if (providers.gemini.apiKey) {
            this.clients.gemini = new GoogleGenerativeAI(providers.gemini.apiKey);
        }
    }

    getActiveProviders() {
        return this.config.providerOrder.filter(
            (p) => this.config.providers[p].enabled && this.clients[p]
        );
    }

    // ---------- low-level completion ----------

    async complete(provider, { system, user, temperature = 0.8, maxTokens = 2048 }) {
        const model = this.config.providers[provider].model;
        const started = Date.now();

        if (provider === 'groq' || provider === 'openai') {
            const completion = await this.clients[provider].chat.completions.create({
                model,
                messages: [
                    { role: 'system', content: system },
                    { role: 'user', content: user }
                ],
                temperature,
                max_tokens: maxTokens
            });
            return {
                text: completion?.choices?.[0]?.message?.content || '',
                tokens: completion?.usage?.total_tokens || 0,
                model,
                provider,
                latencyMs: Date.now() - started
            };
        }

        if (provider === 'gemini') {
            const genModel = this.clients.gemini.getGenerativeModel({
                model,
                systemInstruction: system,
                generationConfig: { temperature, maxOutputTokens: maxTokens }
            });
            const result = await genModel.generateContent(user);
            const response = await result.response;
            return {
                text: response.text?.() || response.candidates?.[0]?.content?.parts?.[0]?.text || '',
                tokens: response.usageMetadata?.totalTokenCount || 0,
                model,
                provider,
                latencyMs: Date.now() - started
            };
        }

        throw new Error(`Unknown provider: ${provider}`);
    }

    /** Try each active provider in order. Returns null if all fail. */
    async completeWithFallback(request) {
        const errors = [];
        for (const provider of this.getActiveProviders()) {
            const h = this.health[provider];
            h.calls += 1;
            try {
                const result = await this.complete(provider, request);
                if (!result.text.trim()) throw new Error('Empty response');
                h.lastSuccessAt = new Date();
                this.currentProvider = provider;
                return result;
            } catch (error) {
                h.failures += 1;
                h.lastErrorAt = new Date();
                h.lastError = (error.message || 'Unknown error').slice(0, 200);
                errors.push(`${provider}: ${h.lastError}`);
                console.warn(`⚠️ ${provider} failed: ${h.lastError}`);
            }
        }
        if (errors.length) console.warn('All AI providers failed →', errors.join(' | '));
        return null;
    }

    // ---------- prompt generation ----------

    buildGenerationRequest({ category, categoryLabel, description, additionalDetails = [], customDetails = [], targetModel = 'any' }) {
        const target = TARGET_GUIDANCE[targetModel] || TARGET_GUIDANCE.any;

        const lines = [];
        lines.push(`Category: ${categoryLabel || category}`);
        lines.push(`What the user wants: ${description}`);
        const options = additionalDetails.filter((d) => d && d.type && d.value);
        if (options.length) {
            lines.push('Selected options:');
            options.forEach((d) => lines.push(`- ${d.type}: ${d.value}`));
        }
        const custom = customDetails.filter((d) => d && d.value);
        if (custom.length) {
            lines.push('Extra requirements:');
            custom.forEach((d) => lines.push(`- ${d.value}`));
        }

        const system = [
            'You are a senior prompt engineer. You turn rough requests into precise, production-ready prompts for AI tools.',
            target,
            'Rules:',
            '- Output ONLY the final prompt. No preamble, no explanation, no closing remarks, no code fences.',
            '- Be specific and concrete; every sentence must add information.',
            '- Keep the user\'s intent; fill gaps with sensible, clearly-stated assumptions.',
            '- Write in the same language as the user\'s request.'
        ].join('\n');

        return { system, user: lines.join('\n') };
    }

    async generateStructuredPrompt(structuredInput) {
        const request = this.buildGenerationRequest(structuredInput);
        const result = await this.completeWithFallback({ ...request, temperature: 0.8, maxTokens: 2048 });

        if (result) {
            return {
                success: true,
                prompt: this.cleanPromptResponse(result.text),
                model: result.model,
                provider: result.provider,
                tokens: result.tokens,
                latencyMs: result.latencyMs,
                online: true,
                timestamp: new Date().toISOString()
            };
        }
        return this.generateOfflinePrompt(structuredInput);
    }

    /** Back-compat simple generation used by /api/test-ai and batch. */
    async generatePrompt(input, category = 'creative') {
        return this.generateStructuredPrompt({ category, description: input });
    }

    async batchGeneratePrompts(inputs, category = 'creative') {
        const results = [];
        const errors = [];
        for (const input of inputs) {
            try {
                const r = await this.generatePrompt(input, category);
                results.push({ success: true, input, prompt: r.prompt, model: r.model, provider: r.provider });
            } catch (error) {
                errors.push({ input, error: error.message });
            }
        }
        return { success: true, results, total: inputs.length, successful: results.length, errors, timestamp: new Date().toISOString() };
    }

    async enhancePrompt(prompt, enhancementType = 'detailed', targetModel = 'any') {
        const instructions = {
            detailed: 'Expand the prompt with more specific detail, concrete constraints and a clearer output format.',
            concise: 'Tighten the prompt: remove redundancy and filler while keeping every requirement.',
            professional: 'Rewrite the prompt in a precise, professional register suitable for business use.',
            creative: 'Make the prompt more vivid and imaginative while keeping its requirements.',
            structured: 'Restructure the prompt into clearly labelled sections: role, context, task, constraints, output format.'
        };
        const instruction = instructions[enhancementType] || instructions.detailed;
        const target = TARGET_GUIDANCE[targetModel] || TARGET_GUIDANCE.any;

        const result = await this.completeWithFallback({
            system: `You are a senior prompt engineer who revises prompts.\n${target}\nOutput ONLY the revised prompt — no preamble or commentary.`,
            user: `${instruction}\n\nPrompt to revise:\n"""\n${prompt}\n"""`,
            temperature: 0.7,
            maxTokens: 2048
        });

        if (result) {
            return {
                success: true,
                original: prompt,
                enhanced: this.cleanPromptResponse(result.text),
                enhancementType,
                provider: result.provider,
                model: result.model,
                tokens: result.tokens,
                timestamp: new Date().toISOString()
            };
        }

        return {
            success: false,
            original: prompt,
            enhanced: prompt,
            enhancementType,
            provider: 'offline',
            model: 'none',
            tokens: 0,
            message: 'No AI provider is available right now, so the prompt was left unchanged.',
            timestamp: new Date().toISOString()
        };
    }

    cleanPromptResponse(text) {
        let cleaned = String(text || '').trim();
        // Strip wrapping code fences
        cleaned = cleaned.replace(/^```[a-z]*\n([\s\S]*?)\n```$/i, '$1').trim();
        // Strip a single leading preamble line like "Here is your prompt:"
        cleaned = cleaned.replace(/^(here(?:'s| is)|below is|sure[,!]?)[^\n]{0,120}:\s*\n+/i, '').trim();
        // Strip wrapping quotes
        if (/^".*"$/s.test(cleaned)) cleaned = cleaned.slice(1, -1).trim();
        return cleaned || String(text || '').trim();
    }

    generateOfflinePrompt({ category, categoryLabel, description, additionalDetails = [], customDetails = [] }) {
        const parts = [];
        parts.push(`Act as an expert in ${categoryLabel || category}.`);
        parts.push(`Task: ${description.trim()}`);
        const options = additionalDetails.filter((d) => d && d.type && d.value);
        if (options.length) {
            parts.push(`Requirements:\n${options.map((d) => `- ${d.type}: ${d.value}`).join('\n')}`);
        }
        const custom = customDetails.filter((d) => d && d.value);
        if (custom.length) {
            parts.push(`Also:\n${custom.map((d) => `- ${d.value}`).join('\n')}`);
        }
        parts.push('Output: a complete, high-quality result. Ask clarifying questions first if anything essential is missing.');
        const prompt = parts.join('\n\n');
        this.currentProvider = 'offline';
        return {
            success: true,
            prompt,
            model: 'template',
            provider: 'offline',
            tokens: Math.ceil(prompt.length / 4),
            online: false,
            timestamp: new Date().toISOString()
        };
    }

    // ---------- admin / info ----------

    async testProvider(provider) {
        if (!PROVIDERS.includes(provider)) throw new Error('Unknown provider');
        if (!this.clients[provider]) {
            return { success: false, message: 'No API key configured for this provider.' };
        }
        try {
            const r = await this.complete(provider, {
                system: 'You are a health check.',
                user: 'Reply with the single word: ready',
                temperature: 0,
                maxTokens: 10
            });
            this.health[provider].lastSuccessAt = new Date();
            return { success: true, message: 'Connected', sample: r.text.trim().slice(0, 40), model: r.model, latencyMs: r.latencyMs };
        } catch (error) {
            this.health[provider].lastErrorAt = new Date();
            this.health[provider].lastError = (error.message || '').slice(0, 200);
            return { success: false, message: (error.message || 'Request failed').slice(0, 200) };
        }
    }

    getProviderInfo() {
        const active = this.getActiveProviders();
        const providers = {};
        PROVIDERS.forEach((p) => {
            const c = this.config.providers[p];
            providers[p] = {
                label: PROVIDER_META[p].label,
                enabled: c.enabled,
                model: c.model,
                defaultModel: PROVIDER_META[p].defaultModel,
                suggestedModels: PROVIDER_META[p].suggestedModels,
                keySet: !!c.apiKey,
                keyPreview: maskKey(c.apiKey),
                keySource: c.keySource,
                active: active.includes(p),
                health: this.health[p]
            };
        });
        return { providerOrder: this.config.providerOrder, active, providers };
    }

    /** Providers whose most recent call failed (within 10 min) are treated as degraded. */
    isHealthy(p) {
        const h = this.health[p];
        if (!h.lastErrorAt) return true;
        if (h.lastSuccessAt && h.lastSuccessAt > h.lastErrorAt) return true;
        return Date.now() - h.lastErrorAt.getTime() > 10 * 60 * 1000;
    }

    getModelInfo() {
        const configured = this.getActiveProviders();
        const healthy = configured.filter((p) => this.isHealthy(p));
        const active = healthy.length ? healthy : configured;
        const primary = active[0];
        return {
            provider: primary ? PROVIDER_META[primary].label : 'Offline templates',
            model: primary ? this.config.providers[primary].model : 'template',
            status: primary ? 'online' : 'offline',
            fallbacks: active.slice(1).map((p) => PROVIDER_META[p].label),
            timestamp: new Date().toISOString()
        };
    }

    getCategories() {
        return CATEGORIES;
    }

    getTargets() {
        return Object.keys(TARGET_GUIDANCE);
    }
}

const aiService = new AIService();

module.exports = aiService;
module.exports.PROVIDERS = PROVIDERS;
