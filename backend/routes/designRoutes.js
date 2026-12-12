const express = require('express');
const router = express.Router();
const {
    listDesigns,
    getDesignById,
    createDesign,
    updateDesign,
    trashDesign,
    deleteDesignPermanently,
    uploadDesignAsset,
} = require('../controllers/designController');
const { protect } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');

router.post('/assets', protect, upload.single('image'), uploadDesignAsset);

router.route('/')
    .get(protect, listDesigns)
    .post(protect, createDesign);

router.put('/:id/trash', protect, trashDesign);

router.route('/:id')
    .get(protect, getDesignById)
    .put(protect, updateDesign)
    .delete(protect, deleteDesignPermanently);

module.exports = router;
