const Design = require('../models/Design');
const { getImageUrl } = require('../middleware/uploadMiddleware');

// @desc    List signed-in user's private designs (active or trashed)
// @route   GET /api/designs
const listDesigns = async (req, res) => {
    try {
        const trashed = req.query.trashed === 'true';
        const filter = {
            owner: req.user._id,
            trashedAt: trashed ? { $ne: null } : null,
        };
        const designs = await Design.find(filter)
            .select('title documentVersion revision width height thumb activePageIndex trashedAt createdAt updatedAt pages')
            .sort({ updatedAt: -1 });

        const summaries = designs.map((d) => ({
            _id: d._id,
            title: d.title,
            documentVersion: d.documentVersion,
            revision: d.revision,
            width: d.width,
            height: d.height,
            thumb: d.thumb,
            pagesCount: Array.isArray(d.pages) && d.pages.length > 0 ? d.pages.length : 1,
            trashedAt: d.trashedAt,
            createdAt: d.createdAt,
            updatedAt: d.updatedAt,
        }));

        res.json(summaries);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Get single private design (owner only)
// @route   GET /api/designs/:id
const getDesignById = async (req, res) => {
    try {
        const design = await Design.findById(req.params.id);
        if (!design) {
            return res.status(404).json({ message: 'Design not found' });
        }
        if (design.owner.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized to access this private design' });
        }
        res.json(design);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Create a new private design
// @route   POST /api/designs
const createDesign = async (req, res) => {
    try {
        const { title, documentVersion, width, height, thumb, pages, activePageIndex, assets } = req.body;
        const design = await Design.create({
            owner: req.user._id,
            title: (title || 'Untitled Design').trim() || 'Untitled Design',
            documentVersion: documentVersion || 1,
            revision: 1,
            width: width || 1200,
            height: height || 800,
            thumb: thumb || '',
            pages: Array.isArray(pages) ? pages : [],
            activePageIndex: activePageIndex || 0,
            assets: Array.isArray(assets) ? assets : [],
            trashedAt: null,
        });
        res.status(201).json(design);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Update private design with revision concurrency check
// @route   PUT /api/designs/:id
const updateDesign = async (req, res) => {
    try {
        const design = await Design.findById(req.params.id);
        if (!design) {
            return res.status(404).json({ message: 'Design not found' });
        }
        if (design.owner.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized to update this private design' });
        }

        const {
            title, width, height, thumb, pages, activePageIndex, assets,
            expectedRevision, forceOverwrite,
        } = req.body;

        if (
            !forceOverwrite &&
            expectedRevision !== undefined &&
            expectedRevision !== null &&
            design.revision > Number(expectedRevision)
        ) {
            return res.status(409).json({
                message: 'Revision conflict: another tab or device saved a newer version.',
                latestDesign: design,
            });
        }

        if (title !== undefined) design.title = title.trim() || 'Untitled Design';
        if (width !== undefined) design.width = width;
        if (height !== undefined) design.height = height;
        if (thumb !== undefined) design.thumb = thumb;
        if (Array.isArray(pages)) design.pages = pages;
        if (activePageIndex !== undefined) design.activePageIndex = activePageIndex;
        if (Array.isArray(assets)) design.assets = assets;
        design.revision += 1;

        const updated = await design.save();
        res.json(updated);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Move design to trash or restore
// @route   PUT /api/designs/:id/trash
const trashDesign = async (req, res) => {
    try {
        const design = await Design.findById(req.params.id);
        if (!design) return res.status(404).json({ message: 'Design not found' });
        if (design.owner.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized' });
        }
        const restore = req.body?.restore === true;
        design.trashedAt = restore ? null : new Date();
        const updated = await design.save();
        res.json(updated);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Delete design permanently
// @route   DELETE /api/designs/:id
const deleteDesignPermanently = async (req, res) => {
    try {
        const design = await Design.findById(req.params.id);
        if (!design) return res.status(404).json({ message: 'Design not found' });
        if (design.owner.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized' });
        }
        await design.deleteOne();
        res.json({ message: 'Design deleted permanently' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Upload a design image asset for cloud sync
// @route   POST /api/designs/assets
const uploadDesignAsset = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: 'Please provide an image file' });
        }
        res.status(201).json({
            url: getImageUrl(req.file),
            name: req.file.originalname,
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports = {
    listDesigns,
    getDesignById,
    createDesign,
    updateDesign,
    trashDesign,
    deleteDesignPermanently,
    uploadDesignAsset,
};
