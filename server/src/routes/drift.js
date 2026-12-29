const { Router } = require('express');
const DriftEvent = require('../models/DriftEvent');
const Endpoint = require('../models/Endpoint');
const wrap = require('../utils/wrap');
const { ownedProject } = require('../utils/access');
const { requireAuth } = require('../middleware/auth');
const { detectDrift } = require('../services/schema');
const { saveDriftIssues } = require('../services/driftStore');

const nested = Router({ mergeParams: true }); // /api/projects/:projectId/drift
const direct = Router(); // /api/drift/:id

nested.use(requireAuth);
direct.use(requireAuth);

nested.get(
  '/',
  wrap(async (req, res) => {
    const project = await ownedProject(req.params.projectId, req.userId);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    const status = req.query.status || 'open';
    const q = { project: project._id };
    if (status !== 'all') q.status = status;
    const events = await DriftEvent.find(q).sort({ lastSeenAt: -1 }).limit(300).lean();
    res.json({ events });
  })
);

nested.post(
  '/resolve-all',
  wrap(async (req, res) => {
    const project = await ownedProject(req.params.projectId, req.userId);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    const result = await DriftEvent.updateMany(
      { project: project._id, status: 'open' },
      { $set: { status: 'resolved', resolvedAt: new Date() } }
    );
    res.json({ resolved: result.modifiedCount });
  })
);

// Checks a payload against an endpoint's learned contract without touching live traffic.
nested.post(
  '/check',
  wrap(async (req, res) => {
    const project = await ownedProject(req.params.projectId, req.userId);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const { endpointId, direction = 'request', body, store = false } = req.body || {};
    if (!['request', 'response'].includes(direction)) return res.status(400).json({ error: 'Direction must be request or response' });
    const endpoint = await Endpoint.findOne({ _id: endpointId, project: project._id });
    if (!endpoint) return res.status(404).json({ error: 'Endpoint not found in this project' });

    const schema = endpoint.contract?.[direction];
    if (!schema) {
      return res.json({ issues: [], contract: null, stored: 0, note: 'No contract for this direction yet. Learn one from traffic first.' });
    }
    const issues = detectDrift(schema, body);
    let stored = 0;
    if (store) {
      stored = await saveDriftIssues({
        projectId: project._id,
        endpoint,
        method: endpoint.method,
        path: endpoint.path,
        issues: issues.map((i) => ({ ...i, source: 'manual' })),
      });
    }
    res.json({ issues, contract: schema, stored });
  })
);

direct.patch(
  '/:id',
  wrap(async (req, res) => {
    const event = await DriftEvent.findById(req.params.id);
    if (!event) return res.status(404).json({ error: 'Drift event not found' });
    const project = await ownedProject(event.project, req.userId);
    if (!project) return res.status(404).json({ error: 'Drift event not found' });

    const status = req.body?.status;
    if (!['open', 'resolved'].includes(status)) return res.status(400).json({ error: 'Status must be open or resolved' });
    event.status = status;
    event.resolvedAt = status === 'resolved' ? new Date() : undefined;
    await event.save();
    res.json({ event });
  })
);

module.exports = { nested, direct };
