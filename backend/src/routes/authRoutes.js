const express = require('express');
const authController = require('../controllers/authController');
const validationMiddleware = require('../middleware/validationMiddleware');
const authMiddleware = require('../middleware/authMiddleware');
const router = express.Router();

router.post('/login', validationMiddleware(['email', 'password']), authController.login);
router.post('/register', validationMiddleware(['name', 'email', 'password', 'role', 'rollNumber']), authController.register);
router.put('/profile', authMiddleware, authController.updateProfile);

module.exports = router;
