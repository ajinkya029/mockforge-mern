const { Router } = require('express');
const RequestLog = require('../models/RequestLog');
const wrap = require('../utils/wrap');
const { ownedProject } = require('../utils/access');
const { requireAuth } = require('../middleware/auth');

const router = Router({ mergeParams: true }); // /api/projects/:projectId/logs
router.use(requireAuth);

router.get(
  '/',
  wrap(async (req, res) => {
    const project = await ownedProject(req.params.projectId, req.userId);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const q = { project: project._id };
    if (req.query.method) q.method = req.query.method;
    if (req.query.errors === 'true') q.status = { $gte: 400 };
    if (req.query.matched === 'false') q.matched = false;

    const logs = await RequestLog.find(q).sort({ createdAt: -1 }).limit(limit).lean();
    res.json({ logs });
  })
);

router.delete(
  '/',
  wrap(async (req, res) => {
    const project = await ownedProject(req.params.projectId, req.userId);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    const result = await RequestLog.deleteMany({ project: project._id });
    res.json({ deleted: result.deletedCount });
  })
);

module.exports = router;
