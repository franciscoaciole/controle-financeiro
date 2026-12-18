const express = require('express');
const { status, join, leave } = require('../controllers/premiumController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();
router.use(authMiddleware);

router.get('/', status);
router.post('/waitlist', join);
router.delete('/waitlist', leave);

module.exports = router;
