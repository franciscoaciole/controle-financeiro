const express = require('express');
const { list, upsert, remove } = require('../controllers/budgetController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

router.use(authMiddleware);

router.get('/', list);
router.put('/:categoryId', upsert);
router.delete('/:categoryId', remove);

module.exports = router;
