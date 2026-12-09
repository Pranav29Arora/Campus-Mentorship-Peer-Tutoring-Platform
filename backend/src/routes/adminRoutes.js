const express = require('express');
const adminController = require('../controllers/adminController');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');
const router = express.Router();

router.use(authMiddleware);
router.use(roleMiddleware(['admin']));

router.get('/statistics', adminController.getStatistics);
router.get('/activity', adminController.getActivity);
router.get('/users', adminController.getUsers);
router.put('/users/:id/status', adminController.updateUserStatus);
router.put('/users/:id', adminController.updateUser);
router.delete('/users/:id', adminController.deleteUser);
router.get('/availability', adminController.getAllAvailability);
router.delete('/availability/:id', adminController.deleteAvailabilitySlot);

module.exports = router;
