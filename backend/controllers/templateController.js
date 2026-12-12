const mongoose = require('mongoose');
const Template = require('../models/Template');
const Rating = require('../models/Rating');
const fs = require('fs');
const path = require('path');
const { getImageUrl } = require('../middleware/uploadMiddleware');


// @desc    Get all templates (with search & filtering)
// @route   GET /api/templates
const getTemplates = async (req, res) => {
    try {
        const {
            search,
            category,
            subject,
            subcategory,
            color,
            orientation,
            format,
            editable,
            sort,
        } = req.query;
        let query = {};

        if (search) {
            query.$or = [
                { title: { $regex: search, $options: 'i' } },
                { description: { $regex: search, $options: 'i' } },
                { category: { $regex: search, $options: 'i' } },
                { subject: { $regex: search, $options: 'i' } },
            ];
        }
        if (category) query.category = category;
        if (subject) query.subject = subject;
        if (subcategory) query.subcategory = subcategory;
        if (color) query.color = color;
        if (orientation) query.orientation = orientation;
        if (format) {
            query.$and = query.$and || [];
            query.$and.push({
                $or: [
                    { fileFormat: { $regex: `^${format}$`, $options: 'i' } },
                    { originalFileName: { $regex: `\\.${format}$`, $options: 'i' } },
                ],
            });
        }
        if (editable === 'true') query.isEditable = true;

        let sortOption = { createdAt: -1 }; // default newest
        if (sort === 'popular') sortOption = { downloads: -1, averageRating: -1 };
        if (sort === 'rating') sortOption = { averageRating: -1, ratingsCount: -1 };

        const templates = await Template.find(query)
            .populate('uploadedBy', 'name')
            .sort(sortOption);

        res.json(templates);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Get single template
// @route   GET /api/templates/:id
const getTemplateById = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(404).json({ message: 'Template not found' });
        }
        const template = await Template.findById(req.params.id)
            .populate('uploadedBy', 'name email');
            
        if (template) {
            res.json(template);
        } else {
            res.status(404).json({ message: 'Template not found' });
        }
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Upload a template
// @route   POST /api/templates
const uploadTemplate = async (req, res) => {
    try {
        if (!req.files || !req.files['file']) {
            return res.status(400).json({ message: 'Please upload a template file' });
        }

        const templateFile = req.files['file'][0];
        const imageFile = req.files['image'] ? req.files['image'][0] : null;

        const { title, description, category, subject, subcategory, color, orientation, fileFormat, isEditable } = req.body;
        const ext = path.extname(templateFile.originalname || '').replace('.', '').toUpperCase();

        const template = new Template({
            title,
            description,
            category,
            subject: subject || '',
            subcategory: subcategory || '',
            color: color || '',
            orientation: orientation || '',
            fileFormat: fileFormat || ext || '',
            isEditable: isEditable === 'true' || isEditable === true,
            fileUrl: `/uploads/${templateFile.filename}`,
            originalFileName: templateFile.originalname,
            previewImage: imageFile ? getImageUrl(imageFile) : undefined,
            uploadedBy: req.user._id,
        });

        const createdTemplate = await template.save();
        res.status(201).json(createdTemplate);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Download a template (increments counter)
// @route   GET /api/templates/:id/download
const downloadTemplate = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(404).json({ message: 'Template not found' });
        }
        const template = await Template.findById(req.params.id);
        if (template) {
            // Increment download count
            template.downloads += 1;
            await template.save();

            // Send file
            const filePath = path.join(__dirname, '..', template.fileUrl);
            if (fs.existsSync(filePath)) {
                res.download(filePath, template.originalFileName || template.fileUrl.split('/').pop());
            } else {
                res.status(404).json({ message: 'File not found on server' });
            }
        } else {
            res.status(404).json({ message: 'Template not found' });
        }
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Rate a template
// @route   POST /api/templates/:id/rate
const rateTemplate = async (req, res) => {
    try {
        const { rating } = req.body;
        const templateId = req.params.id;
        const userId = req.user._id;

        if (rating < 1 || rating > 5) {
            return res.status(400).json({ message: 'Rating must be between 1 and 5' });
        }

        if (!mongoose.Types.ObjectId.isValid(templateId)) {
            return res.status(404).json({ message: 'Template not found' });
        }
        const template = await Template.findById(templateId);
        if (!template) {
            return res.status(404).json({ message: 'Template not found' });
        }

        // Check if already rated
        const existingRating = await Rating.findOne({ user: userId, template: templateId });
        if (existingRating) {
            // Update existing rating
            existingRating.rating = rating;
            await existingRating.save();
        } else {
            // Create new rating
            await Rating.create({ user: userId, template: templateId, rating });
            template.ratingsCount += 1;
        }

        // Calculate average
        const allRatings = await Rating.find({ template: templateId });
        const avg = allRatings.reduce((acc, item) => item.rating + acc, 0) / allRatings.length;
        template.averageRating = avg;
        await template.save();

        res.json({ message: 'Rating saved', averageRating: avg });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Delete a template (Admin or Owner)
// @route   DELETE /api/templates/:id
const deleteTemplate = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(404).json({ message: 'Template not found' });
        }
        const template = await Template.findById(req.params.id);

        if (!template) {
            return res.status(404).json({ message: 'Template not found' });
        }

        // Check if admin or owner
        if (template.uploadedBy.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
            return res.status(401).json({ message: 'Not authorized to delete this template' });
        }

        // Remove file from filesystem
        const filePath = path.join(__dirname, '..', template.fileUrl);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }

        await Template.findByIdAndDelete(req.params.id);
        // Also delete ratings
        await Rating.deleteMany({ template: req.params.id });

        res.json({ message: 'Template removed' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Get templates uploaded by current user
// @route   GET /api/templates/my/templates
const getMyTemplates = async (req, res) => {
    try {
        const templates = await Template.find({ uploadedBy: req.user._id }).sort({ createdAt: -1 });
        res.json(templates);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Get platform statistics
// @route   GET /api/templates/stats
const getPlatformStats = async (req, res) => {
    try {
        const templatesCount = await Template.countDocuments();
        
        const downloadsResult = await Template.aggregate([
            { $group: { _id: null, total: { $sum: "$downloads" } } }
        ]);
        const downloadsCount = downloadsResult.length > 0 ? downloadsResult[0].total : 0;
        
        const activeCreatorsCount = (await Template.distinct('uploadedBy')).length;

        res.json({
            templates: templatesCount,
            downloads: downloadsCount,
            creators: activeCreatorsCount
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports = {
    getTemplates,
    getTemplateById,
    uploadTemplate,
    downloadTemplate,
    rateTemplate,
    deleteTemplate,
    getMyTemplates,
    getPlatformStats
};
