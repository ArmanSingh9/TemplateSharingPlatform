const mongoose = require('mongoose');

const designSchema = new mongoose.Schema({
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true,
    },
    title: {
        type: String,
        required: true,
        default: 'Untitled Design',
    },
    documentVersion: {
        type: Number,
        default: 1,
    },
    revision: {
        type: Number,
        default: 1,
    },
    width: {
        type: Number,
        default: 1200,
    },
    height: {
        type: Number,
        default: 800,
    },
    thumb: {
        type: String,
        default: '',
    },
    pages: {
        type: [mongoose.Schema.Types.Mixed],
        default: [],
    },
    activePageIndex: {
        type: Number,
        default: 0,
    },
    assets: {
        type: [{
            assetId: String,
            name: String,
            url: String,
            width: Number,
            height: Number,
        }],
        default: [],
    },
    campaign: {
        type: mongoose.Schema.Types.Mixed,
        default: null,
    },
    trashedAt: {
        type: Date,
        default: null,
    },
}, { timestamps: true });

module.exports = mongoose.model('Design', designSchema);
