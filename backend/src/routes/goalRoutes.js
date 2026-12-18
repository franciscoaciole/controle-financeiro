const express = require('express');
const ctrl = require('../controllers/goalController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

router.use(authMiddleware);
router.get('/', ctrl.list);
router.post('/', ctrl.create);
router.put('/:id', ctrl.update);
router.delete('/:id', ctrl.remove);
router.post('/:id/deposits', ctrl.addDeposit);
router.delete('/:id/deposits/:depositId', ctrl.removeDeposit);

module.exports = router;
