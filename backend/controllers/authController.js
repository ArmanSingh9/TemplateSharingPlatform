const User = require('../models/User');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { env } = require('../config/env');
const { sendPasswordResetEmail, getEmailPreviewHtml } = require('../services/emailService');

const generateToken = (id) => {
    return jwt.sign({ id }, env.jwtSecret, { expiresIn: '30d' });
};

// @desc    Register a new user
// @route   POST /api/auth/register
const registerUser = async (req, res) => {
    try {
        const { name, email, password } = req.body;
        
        const userExists = await User.findOne({ email });
        if (userExists) {
            return res.status(400).json({ message: 'User already exists' });
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const user = await User.create({
            name,
            email,
            password: hashedPassword,
        });

        if (user) {
            res.status(201).json({
                _id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                token: generateToken(user._id),
            });
        } else {
            res.status(400).json({ message: 'Invalid user data' });
        }
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Auth user & get token
// @route   POST /api/auth/login
const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body;

        const user = await User.findOne({ email });

        if (user && (await bcrypt.compare(password, user.password))) {
            res.json({
                _id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                token: generateToken(user._id),
            });
        } else {
            res.status(401).json({ message: 'Invalid email or password' });
        }
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Get user profile (includes user uploads)
// @route   GET /api/auth/profile
const getUserProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user._id).select('-password');
        if (user) {
            res.json(user);
        } else {
            res.status(404).json({ message: 'User not found' });
        }
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Get all users (admin only)
// @route   GET /api/auth/users
const getUsers = async (req, res) => {
    try {
        const users = await User.find({}).select('-password');
        res.json(users);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Forgot Password (Generates token and returns it for development)
// @route   POST /api/auth/forgotpassword
const forgotPassword = async (req, res) => {
    try {
        const user = await User.findOne({ email: req.body.email });
        if (!user) {
            return res.status(404).json({ message: 'There is no user with that email' });
        }

        // Generate token
        const resetToken = crypto.randomBytes(20).toString('hex');

        // Hash and set to resetPasswordToken
        user.resetPasswordToken = crypto.createHash('sha256').update(resetToken).digest('hex');
        user.resetPasswordExpire = Date.now() + 10 * 60 * 1000; // 10 minutes

        await user.save();

        const apiBaseUrl = `${req.protocol}://${req.get('host')}`;
        const emailResult = await sendPasswordResetEmail({
            to: user.email,
            name: user.name,
            resetToken,
            apiBaseUrl,
        });

        const responsePayload = {
            success: true,
            message: emailResult.provider === 'local-preview'
                ? 'Password reset preview generated locally.'
                : 'Password reset email sent.',
        };

        if (!env.isProd) {
            responsePayload.resetToken = resetToken;
            responsePayload.resetUrl = emailResult.resetUrl;
            responsePayload.previewUrl = emailResult.previewUrl;
        }

        res.status(200).json(responsePayload);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Reset password
// @route   PUT /api/auth/resetpassword/:resettoken
const resetPassword = async (req, res) => {
    try {
        // Get hashed token
        const resetPasswordToken = crypto.createHash('sha256').update(req.params.resettoken).digest('hex');

        const user = await User.findOne({
            resetPasswordToken,
            resetPasswordExpire: { $gt: Date.now() }
        });

        if (!user) {
            return res.status(400).json({ message: 'Invalid or expired token' });
        }

        // Set new password
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(req.body.password, salt);
        user.resetPasswordToken = undefined;
        user.resetPasswordExpire = undefined;

        await user.save();
        res.status(200).json({ success: true, message: 'Password reset successfully' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Local-only password reset email preview
// @route   GET /api/auth/email-preview/:id
const previewResetEmail = (req, res) => {
    if (env.isProd) {
        return res.status(404).json({ message: 'Not found' });
    }
    const html = getEmailPreviewHtml(req.params.id);
    if (!html) {
        return res.status(404).send('Email preview not found.');
    }
    res.type('html').send(html);
};

// @desc    Google Sign In
// @route   POST /api/auth/google
const googleSignIn = async (req, res) => {
    try {
        if (!env.googleClientId) {
            return res.status(503).json({ message: 'Google Sign-In is not configured in this environment.' });
        }

        const { credential } = req.body;
        
        if (!credential) {
            return res.status(400).json({ message: 'Missing Google credential' });
        }

        // Verify the token with Google
        const { OAuth2Client } = require('google-auth-library');
        const googleClient = new OAuth2Client(env.googleClientId);
        
        const ticket = await googleClient.verifyIdToken({
            idToken: credential,
            audience: env.googleClientId,
        });

        const payload = ticket.getPayload();
        const { email, name } = payload;

        // Check if user already exists
        let user = await User.findOne({ email });

        if (!user) {
            // Register them automatically with a completely random password
            const crypto = require('crypto');
            const randomPassword = crypto.randomBytes(32).toString('hex');
            
            const salt = await bcrypt.genSalt(10);
            const hashedPassword = await bcrypt.hash(randomPassword, salt);

            user = await User.create({
                name,
                email,
                password: hashedPassword,
            });
        }

        // Return JWT
        res.json({
            _id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            token: generateToken(user._id),
        });

    } catch (error) {
        console.error('Google Sign-In Error:', error.message);
        res.status(401).json({ message: 'Google authentication failed' });
    }
};

// @desc    Apple Sign In Stub
// @route   POST /api/auth/apple
const appleSignIn = async (req, res) => {
    // This is a stub. Real implementation requires OAuth verification.
    res.status(200).json({ message: 'Apple Sign In endpoint ready for API Keys.' });
};

module.exports = { 
    registerUser, 
    loginUser, 
    getUserProfile, 
    getUsers, 
    forgotPassword, 
    resetPassword,
    previewResetEmail,
    googleSignIn,
    appleSignIn
};
