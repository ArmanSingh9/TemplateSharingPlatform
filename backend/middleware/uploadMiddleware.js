const multer = require('multer');
const path = require('path');
const { mixedStorage, getImageUrl, useCloudinary } = require('../storage/mediaStorage');

const fileFilter = function (req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    if (['.exe', '.sh', '.bat', '.cmd', '.msi', '.src'].includes(ext)) {
        return cb(new Error('Executable files are not allowed for security reasons.'));
    }
    cb(null, true);
};

const upload = multer({
    storage: mixedStorage,
    limits: { fileSize: 50 * 1024 * 1024 },
    fileFilter,
});

module.exports = { upload, getImageUrl, useCloudinary };
