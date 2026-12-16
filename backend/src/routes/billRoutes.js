const express = require('express');
const { list, create, update, remove, pay, unpay } = require('../controllers/billController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

router.use(authMiddleware);

router.get('/', list);
router.post('/', create);
router.put('/:id', update);
router.delete('/:id', remove);
router.post('/:id/pay', pay);
router.delete('/:id/pay/:month', unpay);

module.exports = router;
