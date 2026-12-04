const express = require('express');
const router = express.Router();
const {
    getOverview,
    getActivity,
    getUsers,
    updateUser,
    getSettings,
    updateSettings,
    testProvider,
    testEmail,
    getRecentPrompts
} = require('../controller/adminController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/authrizeMiddleware');

// Every admin route requires a signed-in admin
router.use(protect, authorize('admin'));

router.get('/overview', getOverview);
router.get('/activity', getActivity);
router.get('/users', getUsers);
router.patch('/users/:id', updateUser);
router.get('/prompts', getRecentPrompts);
router.get('/settings', getSettings);
router.put('/settings', updateSettings);
router.post('/settings/test', testProvider);
router.post('/settings/test-email', testEmail);

module.exports = router;
