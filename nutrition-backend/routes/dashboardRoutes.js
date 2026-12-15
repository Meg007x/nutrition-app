const express = require('express');
const router = express.Router();
const { getDashboardData } = require('../controllers/dashboardController');
const { getWeeklySummary } = require('../controllers/weeklySummaryController');

// เมื่อมีคนเรียก /api/dashboard/:userId ให้ไปรันฟังก์ชัน getDashboardData
router.get('/:userId/weekly', getWeeklySummary);
router.get('/:userId', getDashboardData);

module.exports = router;