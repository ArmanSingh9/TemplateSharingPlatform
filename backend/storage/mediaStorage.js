const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v2: cloudinary } = require('cloudinary');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const { env } = require('../config/env');

const useCloudinary = Boolean(
    env.cloudinary.cloudName &&
    env.cloudinary.apiKey &&
    env.cloudinary.apiSecret
);

if (useCloudinary) {
    cloudinary.config({
        cloud_name: env.cloudinary.cloudName,
        api_key: env.cloudinary.apiKey,
        api_secret: env.cloudinary.apiSecret,
    });
    console.log('☁️  Cloudinary storage: ENABLED');
} else {
    console.log('💾  Local disk storage: ENABLED (set CLOUDINARY_* env vars to switch)');
}

const cloudinaryImageStorage = useCloudinary
    ? new CloudinaryStorage({
        cloudinary,
        params: () => ({
            folder: 'templatehub/previews',
            allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
            transformation: [{ width: 1200, height: 800, crop: 'limit', quality: 'auto' }],
            public_id: `preview_${Date.now()}`,
        }),
    })
    : null;

const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const diskStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    },
});

function SmartStorage(cloud, disk) {
    this.cloud = cloud;
    this.disk = disk;
}

SmartStorage.prototype._handleFile = function _handleFile(req, file, cb) {
    if (file.fieldname === 'image' && this.cloud) {
        this.cloud._handleFile(req, file, cb);
    } else {
        this.disk._handleFile(req, file, cb);
    }
};

SmartStorage.prototype._removeFile = function _removeFile(req, file, cb) {
    if (file.fieldname === 'image' && this.cloud) {
        this.cloud._removeFile(req, file, cb);
    } else {
        this.disk._removeFile(req, file, cb);
    }
};

const mixedStorage = useCloudinary
    ? new SmartStorage(cloudinaryImageStorage, diskStorage)
    : diskStorage;

const getImageUrl = (file) => {
    if (!file) return null;
    if (file.path && file.path.startsWith('http')) return file.path;
    if (file.secure_url) return file.secure_url;
    return `/uploads/${file.filename}`;
};

module.exports = {
    useCloudinary,
    mixedStorage,
    getImageUrl,
    uploadDir,
};
