const authService = require('../services/authService');
const validators = require('../utils/validators');

const login = async (req, res, next) => {
  try {
    const cleanEmail = (req.body.email || '').trim();
    const { password } = req.body;

    if (!cleanEmail || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide both email and password.'
      });
    }

    if (!validators.isValidEmail(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.'
      });
    }

    const data = await authService.login({ email: cleanEmail, password });
    res.status(200).json({
      success: true,
      message: 'Login successful.',
      data
    });
  } catch (error) {
    const status = error.statusCode || 400;
    res.status(status).json({
      success: false,
      message: error.message || 'Authentication failed.'
    });
  }
};

const register = async (req, res, next) => {
  try {
    const cleanName = (req.body.name || '').trim();
    const cleanEmail = (req.body.email || '').trim();
    const cleanRoll = (req.body.rollNumber || '').trim();
    const { password, role } = req.body;

    if (!cleanName || !cleanEmail || !password || !role) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required registration fields.'
      });
    }

    if (!['student', 'mentor'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Role must be either student or mentor.'
      });
    }

    if (!cleanRoll) {
      return res.status(400).json({
        success: false,
        message: 'University Roll Number is mandatory to register.'
      });
    }

    if (!validators.isValidEmail(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid email address.'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.'
      });
    }

    const data = await authService.register({
      ...req.body,
      name: cleanName,
      email: cleanEmail,
      rollNumber: cleanRoll
    });
    res.status(201).json({
      success: true,
      message: 'Registration successful.',
      data
    });
  } catch (error) {
    const status = error.statusCode || 400;
    res.status(status).json({
      success: false,
      message: error.message || 'Registration failed.'
    });
  }
};

const updateProfile = async (req, res, next) => {
  try {
    const cleanName = req.body.name !== undefined ? String(req.body.name).trim() : undefined;
    if (cleanName !== undefined && !cleanName) {
      return res.status(400).json({
        success: false,
        message: 'Name field cannot be left blank.'
      });
    }

    const updatedUser = await authService.updateProfile(req.user.id, {
      ...req.body,
      ...(cleanName !== undefined ? { name: cleanName } : {})
    });

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      data: updatedUser
    });
  } catch (error) {
    const status = error.statusCode || 400;
    res.status(status).json({
      success: false,
      message: error.message || 'Failed to update profile.'
    });
  }
};

module.exports = {
  login,
  register,
  updateProfile
};
