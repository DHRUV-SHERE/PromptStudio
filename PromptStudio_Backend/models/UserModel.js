const mongoose = require('mongoose');
const validator = require('validator');
const bcrypt = require('bcryptjs');

const UserSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Please provide a name'],
        trim: true,
        minlength: [2, 'Name must be at least 2 characters'],
        maxlength: [50, 'Name cannot exceed 50 characters']
    },
    email: {
        type: String,
        required: [true, 'Please provide an email'],
        unique: true,
        lowercase: true,
        trim: true,
        validate: {
            validator: (v) => validator.isEmail(String(v || '')),
            message: 'Please provide a valid email'
        }
    },
    password: {
        type: String,
        required: [true, 'Please provide a password'],
        minlength: [6, 'Password must be at least 6 characters'],
        select: false
    },
    role: {
        type: String,
        enum: ['user', 'admin'],
        default: 'user'
    },
    refreshTokens: [{
        token: String,
        expiresAt: Date,
        userAgent: String,
        ipAddress: String,
        createdAt: {
            type: Date,
            default: Date.now
        }
    }],
     promptCount: {
        type: Number,
        default: 0
    },
    lastPromptAt: Date,
    promptLimit: {
        type: Number,
        default: 10 // Daily limit for free tier
    },
    dailyUsage: {
        date: {
            type: String, // Format: YYYY-MM-DD
            default: () => new Date().toISOString().split('T')[0]
        },
        count: {
            type: Number,
            default: 0
        }
    },
    isPremium: {
        type: Boolean,
        default: false
    },
    premiumExpiresAt: Date,
    isActive: {
        type: Boolean,
        default: true
    },
    lastLoginAt: Date,
    isVerified: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: true
});

// Hash password before saving
UserSchema.pre('save', async function() {
    if (this.isModified('password')) {
        const salt = await bcrypt.genSalt(10);
        this.password = await bcrypt.hash(this.password, salt);
    }
});

// Compare password method
UserSchema.methods.comparePassword = async function(candidatePassword) {
    return await bcrypt.compare(candidatePassword, this.password);
};

// Add refresh token method
UserSchema.methods.addRefreshToken = async function(tokenData) {
    // Keep only last 5 refresh tokens (security)
    if (this.refreshTokens.length >= 5) {
        this.refreshTokens.shift(); // Remove oldest
    }
    this.refreshTokens.push(tokenData);
    return await this.save();
};

// Remove refresh token method
UserSchema.methods.removeRefreshToken = async function(token) {
    this.refreshTokens = this.refreshTokens.filter(rt => rt.token !== token);
    return await this.save();
};

// Clean expired tokens method
UserSchema.methods.cleanExpiredTokens = async function() {
    const now = new Date();
    this.refreshTokens = this.refreshTokens.filter(rt => rt.expiresAt > now);
    return await this.save();
};

// Remove password from JSON response
UserSchema.methods.toJSON = function() {
    const user = this.toObject();
    delete user.password;
    delete user.refreshTokens;
    return user;
};

// Check daily usage limit
UserSchema.methods.checkDailyLimit = function() {
    const today = new Date().toISOString().split('T')[0];
    
    // Reset count if it's a new day
    if (this.dailyUsage.date !== today) {
        this.dailyUsage.date = today;
        this.dailyUsage.count = 0;
    }
    
    return this.dailyUsage.count < this.promptLimit;
};

// Increment daily usage
UserSchema.methods.incrementDailyUsage = async function() {
    const today = new Date().toISOString().split('T')[0];
    
    // Reset count if it's a new day
    if (this.dailyUsage.date !== today) {
        this.dailyUsage.date = today;
        this.dailyUsage.count = 0;
    }
    
    this.dailyUsage.count += 1;
    this.promptCount += 1;
    this.lastPromptAt = new Date();
    
    return await this.save();
};

module.exports = mongoose.model('User', UserSchema);