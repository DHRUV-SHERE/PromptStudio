const aiService = require('../services/aiService');
const Prompt = require('../models/Prompt');
const User = require('../models/UserModel');
const { logActivity } = require('../services/activityService');

const VALID_CATEGORIES = ['creative', 'marketing', 'coding', 'storytelling', 'business'];
const ENHANCEMENT_TYPES = ['detailed', 'concise', 'creative', 'professional', 'structured'];
const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// @desc    Generate AI prompt
// @route   POST /api/prompts/generate
// @access  Private
const generatePrompt = async (req, res) => {
    try {
        const { category, categoryLabel, description, additionalDetails, customDetails, targetModel } = req.body;
        const userId = req.userId;

        // Validation
        if (!category || !description) {
            return res.status(400).json({
                success: false,
                message: 'Please provide category and description'
            });
        }

        if (description.length > 4000) {
            return res.status(400).json({
                success: false,
                message: 'Description must be 4000 characters or fewer'
            });
        }

        if (description.trim().length < 5) {
            return res.status(400).json({
                success: false,
                message: 'Description must be at least 5 characters'
            });
        }
        
        // Check daily usage limit
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        if (!user.checkDailyLimit()) {
            return res.status(429).json({
                success: false,
                message: 'Daily prompt limit reached. Try again tomorrow!',
                dailyUsage: `${user.dailyUsage.count}/${user.promptLimit}`
            });
        }
        
        const safeCategory = VALID_CATEGORIES.includes(category) ? category : 'creative';
        const target = aiService.getTargets().includes(targetModel) ? targetModel : 'any';
        const details = Array.isArray(additionalDetails) ? additionalDetails : [];
        const custom = Array.isArray(customDetails) ? customDetails : [];

        // Generate with configured providers (admin order, e.g. Groq → Gemini → OpenAI → offline)
        const aiResult = await aiService.generateStructuredPrompt({
            category: safeCategory,
            categoryLabel: categoryLabel || category,
            description,
            additionalDetails: details,
            customDetails: custom,
            targetModel: target
        });

        const savedPrompt = await Prompt.create({
            user: userId,
            input: description,
            generatedPrompt: aiResult.prompt,
            category: safeCategory,
            categoryLabel: categoryLabel || undefined,
            targetModel: target,
            model: aiResult.model,
            provider: aiResult.provider,
            latencyMs: aiResult.latencyMs,
            tokens: aiResult.tokens || 0,
            options: { additionalDetails: details, customDetails: custom }
        });

        await user.incrementDailyUsage();

        logActivity('prompt.generate', {
            req,
            message: `Generated a ${categoryLabel || safeCategory} prompt`,
            meta: {
                provider: aiResult.provider,
                model: aiResult.model,
                tokens: aiResult.tokens,
                latencyMs: aiResult.latencyMs,
                targetModel: target
            }
        });

        res.status(200).json({
            success: true,
            message: 'Prompt generated',
            data: {
                id: savedPrompt._id,
                generatedPrompt: aiResult.prompt,
                category: safeCategory,
                categoryLabel: categoryLabel || safeCategory,
                targetModel: target,
                model: aiResult.model,
                provider: aiResult.provider,
                tokens: aiResult.tokens,
                latencyMs: aiResult.latencyMs,
                online: aiResult.online,
                timestamp: aiResult.timestamp,
                dailyUsage: `${user.dailyUsage.count}/${user.promptLimit}`
            }
        });
        
    } catch (error) {
        console.error('Prompt generation error:', error);
        
        // Handle specific AI service errors
        if (error.message.includes('API key') || error.message.includes('quota')) {
            return res.status(503).json({
                success: false,
                message: 'AI service temporarily unavailable. Please try again later.'
            });
        }
        
        res.status(500).json({
            success: false,
            message: 'Failed to generate prompt. Please try again.',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// @desc    Batch generate prompts
// @route   POST /api/prompts/batch-generate
// @access  Private
const batchGeneratePrompts = async (req, res) => {
    try {
        const { inputs, category } = req.body;
        
        if (!inputs || !Array.isArray(inputs) || inputs.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Please provide an array of inputs'
            });
        }
        
        // Limit batch size
        const MAX_BATCH_SIZE = 5;
        const batchInputs = inputs.slice(0, MAX_BATCH_SIZE);
        
        // Generate prompts
        const result = await aiService.batchGeneratePrompts(batchInputs, category || 'creative');
        
        res.status(200).json({
            success: result.success,
            message: `Generated ${result.successful} out of ${result.total} prompts`,
            data: {
                prompts: result.results,
                batchInfo: {
                    total: result.total,
                    successful: result.successful,
                    failed: result.errors.length
                },
                errors: result.errors
            }
        });
        
    } catch (error) {
        console.error('Batch generation error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to generate prompts',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// @desc    Enhance existing prompt
// @route   POST /api/prompts/enhance
// @access  Private
const enhancePrompt = async (req, res) => {
    try {
        const { prompt, enhancementType, targetModel, promptId } = req.body;

        if (!prompt || !String(prompt).trim()) {
            return res.status(400).json({
                success: false,
                message: 'Please provide a prompt to refine'
            });
        }

        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }
        if (!user.checkDailyLimit()) {
            return res.status(429).json({
                success: false,
                message: 'Daily prompt limit reached. Try again tomorrow.'
            });
        }

        const type = ENHANCEMENT_TYPES.includes(enhancementType) ? enhancementType : 'detailed';
        const target = aiService.getTargets().includes(targetModel) ? targetModel : 'any';
        const result = await aiService.enhancePrompt(String(prompt).slice(0, 8000), type, target);

        if (!result.success) {
            return res.status(503).json({ success: false, message: result.message });
        }

        // Save the refined version as a new history entry linked to the original
        let original = null;
        if (promptId) {
            original = await Prompt.findOne({ _id: promptId, user: req.userId }).lean().catch(() => null);
        }
        const saved = await Prompt.create({
            user: req.userId,
            input: original?.input || String(prompt).slice(0, 4000),
            generatedPrompt: result.enhanced,
            category: original?.category || 'creative',
            categoryLabel: original?.categoryLabel,
            targetModel: target,
            model: result.model,
            provider: result.provider,
            tokens: result.tokens || 0,
            isEnhanced: true,
            enhancementType: type,
            originalPrompt: original?._id
        });

        await user.incrementDailyUsage();

        logActivity('prompt.refine', {
            req,
            message: `Refined a prompt (${type})`,
            meta: { provider: result.provider, model: result.model, tokens: result.tokens }
        });

        res.status(200).json({
            success: true,
            message: 'Prompt refined',
            data: {
                id: saved._id,
                original: result.original,
                enhanced: result.enhanced,
                enhancementType: type,
                provider: result.provider,
                model: result.model,
                tokens: result.tokens,
                dailyUsage: `${user.dailyUsage.count}/${user.promptLimit}`,
                timestamp: result.timestamp
            }
        });

    } catch (error) {
        console.error('Prompt enhancement error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to enhance prompt',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

// @desc    Toggle favorite on a prompt
// @route   PATCH /api/prompts/:id/favorite
// @access  Private
const toggleFavorite = async (req, res) => {
    try {
        const prompt = await Prompt.findOne({ _id: req.params.id, user: req.userId });
        if (!prompt) {
            return res.status(404).json({ success: false, message: 'Prompt not found' });
        }
        prompt.isFavorite = typeof req.body?.isFavorite === 'boolean' ? req.body.isFavorite : !prompt.isFavorite;
        await prompt.save();
        res.status(200).json({ success: true, data: { id: prompt._id, isFavorite: prompt.isFavorite } });
    } catch (error) {
        console.error('Toggle favorite error:', error);
        res.status(500).json({ success: false, message: 'Failed to update favorite' });
    }
};

// @desc    Get user's prompt history
// @route   GET /api/prompts/history
// @access  Private
const getPromptHistory = async (req, res) => {
    try {
        const userId = req.userId;
        const { page = 1, limit = 20, category, search, favorites } = req.query;

        // Build query
        const query = { user: userId };

        if (category && category !== 'all') {
            query.category = category;
        }

        if (favorites === 'true') {
            query.isFavorite = true;
        }

        if (search) {
            const safe = escapeRegex(String(search).slice(0, 100));
            query.$or = [
                { input: { $regex: safe, $options: 'i' } },
                { generatedPrompt: { $regex: safe, $options: 'i' } },
                { categoryLabel: { $regex: safe, $options: 'i' } }
            ];
        }
        
        // Calculate pagination
        const skip = (parseInt(page) - 1) * parseInt(limit);
        
        // Get prompts with pagination
        const prompts = await Prompt.find(query)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit))
            .lean();
        
        // Get total count for pagination
        const total = await Prompt.countDocuments(query);
        
        // Get user for stats
        const user = await User.findById(userId);
        const today = new Date().toISOString().split('T')[0];
        const [tokenAgg, favoriteCount] = await Promise.all([
            Prompt.aggregate([
                { $match: { user: user._id } },
                { $group: { _id: null, total: { $sum: '$tokens' } } }
            ]),
            Prompt.countDocuments({ user: userId, isFavorite: true })
        ]);

        // Calculate today's prompts
        const todaysPrompts = user.dailyUsage.date === today ? user.dailyUsage.count : 0;
        
        res.status(200).json({
            success: true,
            data: {
                prompts: prompts,
                pagination: {
                    total: total,
                    pages: Math.ceil(total / parseInt(limit)),
                    page: parseInt(page),
                    limit: parseInt(limit)
                },
                stats: {
                    totalPrompts: user.promptCount,
                    todaysPrompts: todaysPrompts,
                    totalTokens: tokenAgg[0]?.total || 0,
                    favorites: favoriteCount,
                    dailyLimit: user.promptLimit,
                    remainingToday: Math.max(0, user.promptLimit - todaysPrompts)
                }
            }
        });
        
    } catch (error) {
        console.error('Get history error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch prompt history'
        });
    }
};

// @desc    Get prompt categories
// @route   GET /api/prompts/categories
// @access  Public
const getCategories = (req, res) => {
    try {
        const categories = aiService.getCategories();
        
        const categoryDetails = {
            creative: {
                name: 'Creative',
                description: 'For artistic, imaginative, and original content',
                icon: '🎨',
                examples: ['Story ideas', 'Character descriptions', 'World building']
            },
            marketing: {
                name: 'Marketing',
                description: 'For persuasive and promotional content',
                icon: '📈',
                examples: ['Ad copy', 'Social media posts', 'Email campaigns']
            },
            coding: {
                name: 'Coding',
                description: 'For programming and technical prompts',
                icon: '💻',
                examples: ['Code explanations', 'Algorithm prompts', 'Debugging help']
            },
            storytelling: {
                name: 'Storytelling',
                description: 'For narrative and fiction writing',
                icon: '📖',
                examples: ['Plot development', 'Dialogue writing', 'Scene setting']
            },
            business: {
                name: 'Business',
                description: 'For professional and corporate content',
                icon: '💼',
                examples: ['Business plans', 'Reports', 'Professional emails']
            }
        };
        
        const formattedCategories = categories.map(cat => ({
            id: cat,
            ...categoryDetails[cat]
        }));
        
        res.status(200).json({
            success: true,
            data: {
                categories: formattedCategories,
                modelInfo: aiService.getModelInfo(),
                targets: aiService.getTargets()
            }
        });
        
    } catch (error) {
        console.error('Get categories error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch categories'
        });
    }
};

// @desc    Delete a prompt
// @route   DELETE /api/prompts/:id
// @access  Private
const deletePrompt = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.userId;
        
        // Find and delete the prompt (only if it belongs to the user)
        const deletedPrompt = await Prompt.findOneAndDelete({
            _id: id,
            user: userId
        });
        
        if (deletedPrompt) {
            logActivity('prompt.delete', { req, message: 'Deleted a prompt' });
        }

        if (!deletedPrompt) {
            return res.status(404).json({
                success: false,
                message: 'Prompt not found or unauthorized'
            });
        }
        
        res.status(200).json({
            success: true,
            message: 'Prompt deleted successfully'
        });
        
    } catch (error) {
        console.error('Delete prompt error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete prompt'
        });
    }
};

// @desc    Get single prompt
// @route   GET /api/prompts/:id
// @access  Private
const getPrompt = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.userId;
        
        // Find the prompt (only if it belongs to the user)
        const prompt = await Prompt.findOne({
            _id: id,
            user: userId
        }).lean();
        
        if (!prompt) {
            return res.status(404).json({
                success: false,
                message: 'Prompt not found or unauthorized'
            });
        }
        
        res.status(200).json({
            success: true,
            data: {
                prompt: prompt
            }
        });
        
    } catch (error) {
        console.error('Get prompt error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch prompt'
        });
    }
};

// @desc    Get daily usage stats
// @route   GET /api/prompts/usage
// @access  Private
const getDailyUsage = async (req, res) => {
    try {
        const userId = req.userId;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        const today = new Date().toISOString().split('T')[0];
        const todaysUsage = user.dailyUsage.date === today ? user.dailyUsage.count : 0;
        
        res.status(200).json({
            success: true,
            data: {
                dailyLimit: user.promptLimit,
                todaysUsage: todaysUsage,
                remainingToday: Math.max(0, user.promptLimit - todaysUsage),
                canGenerate: todaysUsage < user.promptLimit,
                totalPrompts: user.promptCount,
                isPremium: user.isPremium
            }
        });
        
    } catch (error) {
        console.error('Get daily usage error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch usage stats'
        });
    }
};

module.exports = {
    generatePrompt,
    batchGeneratePrompts,
    enhancePrompt,
    toggleFavorite,
    getPromptHistory,
    getCategories,
    deletePrompt,
    getPrompt,
    getDailyUsage
};