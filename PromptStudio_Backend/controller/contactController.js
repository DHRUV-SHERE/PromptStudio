const Contact = require('../models/Contact');
const emailService = require('../services/emailService');
const templates = require('../services/emailTemplates');
const { logActivity } = require('../services/activityService');

// Send without blocking the request; failures are logged to the console and the admin activity feed.
const sendInBackground = (label, message) => {
    emailService.send(message)
        .then(() => console.log(`✅ ${label} email sent`))
        .catch((error) => {
            console.error(`❌ ${label} email failed:`, error.message);
            logActivity('system.email_failed', { message: `${label} email failed`, meta: { error: error.message } });
        });
};

// @desc    Submit contact form
// @route   POST /api/contact
// @access  Public
const submitContactForm = async (req, res) => {
    try {
        const { name, email, subject, message } = req.body;

        // Validation
        if (!name || !email || !subject || !message) {
            return res.status(400).json({
                success: false,
                message: 'Please fill in all required fields'
            });
        }

        // Email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return res.status(400).json({
                success: false,
                message: 'Please provide a valid email address'
            });
        }

        // Message length validation
        if (message.length < 10) {
            return res.status(400).json({
                success: false,
                message: 'Message should be at least 10 characters long'
            });
        }

        // Create contact submission
        const contact = await Contact.create({
            name,
            email,
            subject,
            message,
            ipAddress: req.ip || req.connection.remoteAddress,
            userAgent: req.headers['user-agent'] || 'Unknown'
        });

        logActivity('contact.submit', { req, message: `Contact message from ${name}`, meta: { subject } });

        console.log(`📧 Contact form submitted by ${name} (${email})`);

        // Emails are sent in the background via Brevo
        sendConfirmationEmail(email, name, subject);
        sendAdminNotification(contact);

        res.status(201).json({
            success: true,
            message: 'Thank you for contacting us! We\'ll get back to you soon.',
            data: {
                id: contact._id,
                name: contact.name,
                email: contact.email,
                subject: contact.subject,
                createdAt: contact.createdAt
            }
        });

    } catch (error) {
        console.error('Contact submission error:', error);
        
        // Handle validation errors
        if (error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map(err => err.message);
            return res.status(400).json({
                success: false,
                message: messages.join(', ')
            });
        }
        
        // Handle duplicate email submissions (optional)
        if (error.code === 11000) {
            return res.status(400).json({
                success: false,
                message: 'You have already submitted a message recently. Please wait before sending another.'
            });
        }
        
        res.status(500).json({
            success: false,
            message: 'Something went wrong. Please try again later.'
        });
    }
};

// @desc    Get all contact submissions (Admin only)
// @route   GET /api/contact
// @access  Private/Admin
const getContactSubmissions = async (req, res) => {
    try {
        const { page = 1, limit = 20, status, search, startDate, endDate } = req.query;
        
        const query = { isArchived: false };
        
        // Filter by status
        if (status && ['pending', 'read', 'replied', 'closed'].includes(status)) {
            query.status = status;
        }
        
        // Search by name, email, or subject
        if (search) {
            const safe = String(search).slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            query.$or = [
                { name: { $regex: safe, $options: 'i' } },
                { email: { $regex: safe, $options: 'i' } },
                { subject: { $regex: safe, $options: 'i' } },
                { message: { $regex: safe, $options: 'i' } }
            ];
        }
        
        // Filter by date range
        if (startDate || endDate) {
            query.createdAt = {};
            if (startDate) {
                query.createdAt.$gte = new Date(startDate);
            }
            if (endDate) {
                query.createdAt.$lte = new Date(endDate);
            }
        }
        
        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
        const skip = (pageNum - 1) * limitNum;
        
        // Execute queries in parallel for better performance
        const [contacts, total] = await Promise.all([
            Contact.find(query)
                .sort({ createdAt: -1 })
                .limit(limitNum)
                .skip(skip)
                .select('-__v')
                .lean(),
            Contact.countDocuments(query)
        ]);
        
        res.status(200).json({
            success: true,
            count: contacts.length,
            total,
            totalPages: Math.ceil(total / limitNum),
            currentPage: pageNum,
            data: contacts
        });
        
    } catch (error) {
        console.error('Get contacts error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error while fetching contacts'
        });
    }
};

// @desc    Get single contact submission
// @route   GET /api/contact/:id
// @access  Private/Admin
const getContactById = async (req, res) => {
    try {
        const { id } = req.params;
        
        const contact = await Contact.findById(id).select('-__v');
        
        if (!contact) {
            return res.status(404).json({
                success: false,
                message: 'Contact submission not found'
            });
        }
        
        // Update last read time
        contact.lastReadAt = new Date();
        await contact.save();
        
        res.status(200).json({
            success: true,
            data: contact
        });
        
    } catch (error) {
        console.error('Get contact by ID error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
};

// @desc    Update contact status (Admin only)
// @route   PUT /api/contact/:id
// @access  Private/Admin
const updateContactStatus = async (req, res) => {
    try {
        const { status, replyMessage, notes } = req.body;
        const { id } = req.params;
        const userId = req.userId;
        
        const contact = await Contact.findById(id);
        
        if (!contact) {
            return res.status(404).json({
                success: false,
                message: 'Contact submission not found'
            });
        }
        
        // Replying sends an email first; the status only changes if Brevo accepted it
        let emailSent = false;
        if (status === 'replied' && typeof replyMessage === 'string' && replyMessage.trim()) {
            if (replyMessage.length > 10000) {
                return res.status(400).json({ success: false, message: 'Reply must be 10,000 characters or fewer' });
            }
            try {
                const t = templates.contactReply({
                    name: contact.name,
                    replyMessage: replyMessage.trim(),
                    originalSubject: contact.subject
                });
                await emailService.send({
                    to: { email: contact.email, name: contact.name },
                    ...t,
                    senderName: 'PromptStudio Support',
                    replyTo: emailService.config.notifyEmail ? { email: emailService.config.notifyEmail } : undefined
                });
                emailSent = true;
            } catch (error) {
                logActivity('system.email_failed', { req, message: 'Reply email failed', meta: { error: error.message } });
                return res.status(502).json({
                    success: false,
                    message: `The reply wasn't sent: ${error.message}. Check the email settings in the admin console.`
                });
            }
            contact.repliedAt = new Date();
            contact.repliedBy = userId;
            contact.replyMessage = replyMessage.trim();
        }

        if (status && ['pending', 'read', 'replied', 'closed'].includes(status)) {
            contact.status = status;
            contact.updatedBy = userId;
        }
        
        // Add notes if provided
        if (notes) {
            contact.adminNotes = notes;
        }
        
        await contact.save();
        
        res.status(200).json({
            success: true,
            message: emailSent ? `Reply sent to ${contact.email}` : 'Contact updated successfully',
            emailSent,
            data: contact
        });
        
    } catch (error) {
        console.error('Update contact error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error while updating contact'
        });
    }
};

// @desc    Archive contact (Admin only)
// @route   DELETE /api/contact/:id
// @access  Private/Admin
const archiveContact = async (req, res) => {
    try {
        const { id } = req.params;
        
        const contact = await Contact.findById(id);
        
        if (!contact) {
            return res.status(404).json({
                success: false,
                message: 'Contact submission not found'
            });
        }
        
        contact.isArchived = true;
        contact.archivedAt = new Date();
        contact.archivedBy = req.userId;
        await contact.save();
        
        res.status(200).json({
            success: true,
            message: 'Contact archived successfully'
        });
        
    } catch (error) {
        console.error('Archive contact error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error while archiving contact'
        });
    }
};

// @desc    Get contact statistics (Admin only)
// @route   GET /api/contact/stats/overview
// @access  Private/Admin
const getContactStats = async (req, res) => {
    try {
        const stats = await Contact.aggregate([
            {
                $facet: {
                    totalSubmissions: [
                        { $count: "count" }
                    ],
                    submissionsByStatus: [
                        {
                            $group: {
                                _id: "$status",
                                count: { $sum: 1 }
                            }
                        }
                    ],
                    submissionsByDay: [
                        {
                            $group: {
                                _id: {
                                    $dateToString: {
                                        format: "%Y-%m-%d",
                                        date: "$createdAt"
                                    }
                                },
                                count: { $sum: 1 }
                            }
                        },
                        { $sort: { _id: -1 } },
                        { $limit: 7 }
                    ],
                    recentActivity: [
                        { $sort: { createdAt: -1 } },
                        { $limit: 10 },
                        {
                            $project: {
                                name: 1,
                                email: 1,
                                subject: 1,
                                status: 1,
                                createdAt: 1
                            }
                        }
                    ]
                }
            }
        ]);
        
        res.status(200).json({
            success: true,
            data: stats[0]
        });
        
    } catch (error) {
        console.error('Get contact stats error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error while fetching statistics'
        });
    }
};

// Email Functions

const sendConfirmationEmail = (toEmail, name, subject) => {
    const t = templates.contactConfirmation({ name, subject });
    sendInBackground('Contact confirmation', { to: { email: toEmail, name }, ...t });
};

const sendAdminNotification = (contact) => {
    const to = emailService.config.notifyEmail;
    if (!to) return;
    const t = templates.contactAdminNotification({ contact });
    sendInBackground('Admin notification', {
        to,
        ...t,
        senderName: 'PromptStudio Notifications',
        replyTo: { email: contact.email, name: contact.name }
    });
};

module.exports = {
    submitContactForm,
    getContactSubmissions,
    getContactById,
    updateContactStatus,
    archiveContact,
    getContactStats
};