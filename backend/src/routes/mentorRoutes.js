const express = require('express');
const mentorController = require('../controllers/mentorController');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');
const router = express.Router();

router.get('/', mentorController.getMentors);
router.get('/:id', mentorController.getMentorById);
router.put('/:id', authMiddleware, roleMiddleware(['mentor', 'admin']), mentorController.updateMentorProfile);

module.exports = router;
