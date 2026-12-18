const express = require('express');
const { metrics } = require('../controllers/adminController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();
router.use(authMiddleware);

router.get('/metrics', metrics);

module.exports = router;
