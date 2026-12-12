const mongoose = require('mongoose');

const templateSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
    },
    description: {
        type: String,
        required: true,
    },
    category: {
        type: String,
        required: true,
    },
    subject: {
        type: String,
    },
    subcategory: {
        type: String,
    },
    color: {
        type: String,
    },
    orientation: {
        type: String,
        enum: ['portrait', 'landscape', 'square', ''],
        default: '',
    },
    fileFormat: {
        type: String,
    },
    isEditable: {
        type: Boolean,
        default: false,
    },
    fileUrl: {
        type: String,
        required: true,
    },
    previewImage: {
        type: String,
    },
    originalFileName: {
        type: String,
    },
    uploadedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    downloads: {
        type: Number,
        default: 0,
    },
    averageRating: {
        type: Number,
        default: 0,
    },
    ratingsCount: {
        type: Number,
        default: 0,
    }
}, { timestamps: true });

module.exports = mongoose.model('Template', templateSchema);
