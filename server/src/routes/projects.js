const router = require('express').Router();
const crypto = require('crypto');
const Project = require('../models/Project');
const Endpoint = require('../models/Endpoint');
const RequestLog = require('../models/RequestLog');
const DriftEvent = require('../models/DriftEvent');
const wrap = require('../utils/wrap');
const { ownedProject } = require('../utils/access');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

const slugify = (s) =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'project';
const DAY_AGO = () => new Date(Date.now() - 24 * 60 * 60 * 1000);
const isError = { $cond: [{ $gte: ['$status', 400] }, 1, 0] };

// Dashboard summary across all of the user's projects.
router.get(
  '/overview',
  wrap(async (req, res) => {
    const projects = await Project.find({ owner: req.userId }).sort({ createdAt: -1 }).lean();
    const ids = projects.map((p) => p._id);
    const since = DAY_AGO();

    const [epCounts, reqCounts, driftCounts, recent] = await Promise.all([
      Endpoint.aggregate([{ $match: { project: { $in: ids } } }, { $group: { _id: '$project', count: { $sum: 1 } } }]),
      RequestLog.aggregate([
        { $match: { project: { $in: ids }, createdAt: { $gte: since } } },
        { $group: { _id: '$project', count: { $sum: 1 }, errors: { $sum: isError } } },
      ]),
      DriftEvent.aggregate([
        { $match: { project: { $in: ids }, status: 'open' } },
        { $group: { _id: '$project', count: { $sum: 1 } } },
      ]),
      DriftEvent.find({ project: { $in: ids }, status: 'open' }).sort({ lastSeenAt: -1 }).limit(6).lean(),
    ]);

    const by = (arr) => Object.fromEntries(arr.map((a) => [a._id.toString(), a]));
    const E = by(epCounts);
    const R = by(reqCounts);
    const D = by(driftCounts);
    const names = Object.fromEntries(projects.map((p) => [p._id.toString(), p.name]));

    const list = projects.map((p) => {
      const k = p._id.toString();
      return {
        ...p,
        endpoints: E[k]?.count || 0,
        requests24h: R[k]?.count || 0,
        errors24h: R[k]?.errors || 0,
        openDrift: D[k]?.count || 0,
      };
    });

    res.json({
      projects: list,
      totals: {
        projects: list.length,
        endpoints: list.reduce((s, p) => s + p.endpoints, 0),
        requests24h: list.reduce((s, p) => s + p.requests24h, 0),
        openDrift: list.reduce((s, p) => s + p.openDrift, 0),
      },
      recentDrift: recent.map((e) => ({ ...e, projectName: names[e.project.toString()] || 'Project' })),
    });
  })
);

router.get(
  '/',
  wrap(async (req, res) => {
    const projects = await Project.find({ owner: req.userId }).sort({ createdAt: -1 }).lean();
    const counts = await Endpoint.aggregate([
      { $match: { project: { $in: projects.map((p) => p._id) } } },
      { $group: { _id: '$project', count: { $sum: 1 } } },
    ]);
    const map = Object.fromEntries(counts.map((c) => [c._id.toString(), c.count]));
    res.json({ projects: projects.map((p) => ({ ...p, endpointCount: map[p._id.toString()] || 0 })) });
  })
);

router.post(
  '/',
  wrap(async (req, res) => {
    const name = (req.body?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Give the project a name' });
    const slug = `${slugify(name)}-${crypto.randomBytes(3).toString('hex')}`;
    const project = await Project.create({
      owner: req.userId,
      name,
      slug,
      description: (req.body?.description || '').slice(0, 300),
    });
    res.status(201).json({ project });
  })
);

router.get(
  '/:id',
  wrap(async (req, res) => {
    const project = await ownedProject(req.params.id, req.userId);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    res.json({ project });
  })
);

router.patch(
  '/:id',
  wrap(async (req, res) => {
    const project = await ownedProject(req.params.id, req.userId);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    const b = req.body || {};
    if (b.name !== undefined) {
      if (!String(b.name).trim()) return res.status(400).json({ error: 'Name cannot be empty' });
      project.name = String(b.name).trim();
    }
    if (b.description !== undefined) project.description = String(b.description).slice(0, 300);
    if (b.baseDelayMs !== undefined) project.baseDelayMs = Math.max(0, Math.min(10000, Number(b.baseDelayMs) || 0));
    if (b.errorRate !== undefined) project.errorRate = Math.max(0, Math.min(100, Number(b.errorRate) || 0));
    if (b.upstreamUrl !== undefined) project.upstreamUrl = String(b.upstreamUrl).trim();
    await project.save();
    res.json({ project });
  })
);

router.delete(
  '/:id',
  wrap(async (req, res) => {
    const project = await ownedProject(req.params.id, req.userId);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    await Promise.all([
      Endpoint.deleteMany({ project: project._id }),
      RequestLog.deleteMany({ project: project._id }),
      DriftEvent.deleteMany({ project: project._id }),
      project.deleteOne(),
    ]);
    res.status(204).end();
  })
);

router.get(
  '/:id/stats',
  wrap(async (req, res) => {
    const project = await ownedProject(req.params.id, req.userId);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const match = { project: project._id, createdAt: { $gte: DAY_AGO() } };
    const [totals] = await RequestLog.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          requests: { $sum: 1 },
          errors: { $sum: isError },
          avgLatency: { $avg: '$latencyMs' },
          drift: { $sum: '$driftCount' },
        },
      },
    ]);
    const series = await RequestLog.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d %H:00', date: '$createdAt' } },
          count: { $sum: 1 },
          errors: { $sum: isError },
        },
      },
      { $sort: { _id: 1 } },
    ]);
    const [openDrift, endpoints] = await Promise.all([
      DriftEvent.countDocuments({ project: project._id, status: 'open' }),
      Endpoint.countDocuments({ project: project._id }),
    ]);

    const requests = totals?.requests || 0;
    const errors = totals?.errors || 0;
    res.json({
      requests,
      errors,
      errorRate: requests ? Math.round((errors / requests) * 1000) / 10 : 0,
      avgLatency: Math.round(totals?.avgLatency || 0),
      driftDetected: totals?.drift || 0,
      openDrift,
      endpoints,
      series: series.map((s) => ({ hour: s._id, count: s.count, errors: s.errors })),
    });
  })
);

module.exports = router;
