const { Router } = require('express');
const Endpoint = require('../models/Endpoint');
const RequestLog = require('../models/RequestLog');
const DriftEvent = require('../models/DriftEvent');
const wrap = require('../utils/wrap');
const { ownedProject, ownedEndpoint } = require('../utils/access');
const { requireAuth } = require('../middleware/auth');
const { inferSchema, detectDrift } = require('../services/schema');
const { saveDriftIssues } = require('../services/driftStore');

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

const cleanResponses = (list) =>
  list.map((r) => ({
    name: String(r.name || 'Response').slice(0, 60),
    status: Number(r.status) || 200,
    body: r.body ?? null,
    headers: r.headers && typeof r.headers === 'object' ? r.headers : {},
    delayMs: Math.max(0, Math.min(10000, Number(r.delayMs) || 0)),
  }));

const nested = Router({ mergeParams: true }); // /api/projects/:projectId/endpoints
const direct = Router(); // /api/endpoints/:eid

nested.use(requireAuth);
direct.use(requireAuth);

nested.get(
  '/',
  wrap(async (req, res) => {
    const project = await ownedProject(req.params.projectId, req.userId);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    const endpoints = await Endpoint.find({ project: project._id }).sort({ path: 1, method: 1 }).lean();
    res.json({ endpoints });
  })
);

nested.post(
  '/',
  wrap(async (req, res) => {
    const project = await ownedProject(req.params.projectId, req.userId);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const { method = 'GET', path, description = '', responses } = req.body || {};
    if (!METHODS.includes(method)) return res.status(400).json({ error: 'Choose a valid HTTP method' });
    if (typeof path !== 'string' || !path.startsWith('/')) return res.status(400).json({ error: 'Path must start with /' });
    if (await Endpoint.exists({ project: project._id, method, path: path.trim() })) {
      return res.status(409).json({ error: `${method} ${path} already exists in this project` });
    }

    const rs = cleanResponses(
      Array.isArray(responses) && responses.length ? responses : [{ name: 'Success', status: 200, body: { ok: true } }]
    );
    const endpoint = await Endpoint.create({
      project: project._id,
      method,
      path: path.trim(),
      description: String(description).slice(0, 300),
      responses: rs,
      contract: { request: null, response: null },
    });
    res.status(201).json({ endpoint });
  })
);

direct.get(
  '/:eid',
  wrap(async (req, res) => {
    const r = await ownedEndpoint(req.params.eid, req.userId);
    if (!r) return res.status(404).json({ error: 'Endpoint not found' });
    res.json({ endpoint: r.endpoint });
  })
);

direct.patch(
  '/:eid',
  wrap(async (req, res) => {
    const r = await ownedEndpoint(req.params.eid, req.userId);
    if (!r) return res.status(404).json({ error: 'Endpoint not found' });
    const { endpoint } = r;
    const b = req.body || {};

    if (b.method !== undefined) {
      if (!METHODS.includes(b.method)) return res.status(400).json({ error: 'Choose a valid HTTP method' });
      endpoint.method = b.method;
    }
    if (b.path !== undefined) {
      if (typeof b.path !== 'string' || !b.path.startsWith('/')) return res.status(400).json({ error: 'Path must start with /' });
      endpoint.path = b.path.trim();
    }
    if (b.method !== undefined || b.path !== undefined) {
      const dup = await Endpoint.exists({
        project: endpoint.project,
        method: endpoint.method,
        path: endpoint.path,
        _id: { $ne: endpoint._id },
      });
      if (dup) return res.status(409).json({ error: `${endpoint.method} ${endpoint.path} already exists` });
    }
    if (b.description !== undefined) endpoint.description = String(b.description).slice(0, 300);
    if (b.enabled !== undefined) endpoint.enabled = !!b.enabled;
    if (b.responses !== undefined) {
      if (!Array.isArray(b.responses) || !b.responses.length) {
        return res.status(400).json({ error: 'An endpoint needs at least one response' });
      }
      endpoint.responses = cleanResponses(b.responses);
    }
    if (b.activeResponse !== undefined) {
      endpoint.activeResponse = Math.max(0, Math.min(Number(b.activeResponse) || 0, endpoint.responses.length - 1));
    }
    if (b.contract !== undefined) {
      const c = b.contract || {};
      endpoint.contract = { request: c.request || null, response: c.response || null };
    }
    await endpoint.save();
    res.json({ endpoint });
  })
);

direct.delete(
  '/:eid',
  wrap(async (req, res) => {
    const r = await ownedEndpoint(req.params.eid, req.userId);
    if (!r) return res.status(404).json({ error: 'Endpoint not found' });
    await Promise.all([
      r.endpoint.deleteOne(),
      RequestLog.deleteMany({ endpoint: r.endpoint._id }),
      DriftEvent.deleteMany({ endpoint: r.endpoint._id }),
    ]);
    res.status(204).end();
  })
);

// Learn a contract from the most recent live request and response.
direct.post(
  '/:eid/learn',
  wrap(async (req, res) => {
    const r = await ownedEndpoint(req.params.eid, req.userId);
    if (!r) return res.status(404).json({ error: 'Endpoint not found' });
    const { endpoint } = r;
    const target = req.body?.target || 'both';
    const sample = endpoint.lastSample;
    if (!sample?.at) return res.status(400).json({ error: 'No traffic yet. Send a request to the mock first.' });

    const contract = { request: endpoint.contract?.request || null, response: endpoint.contract?.response || null };
    if ((target === 'both' || target === 'request') && sample.request && Object.keys(sample.request).length) {
      contract.request = inferSchema(sample.request);
    }
    if ((target === 'both' || target === 'response') && sample.response && typeof sample.response === 'object') {
      contract.response = inferSchema(sample.response);
    }
    endpoint.contract = contract;
    await endpoint.save();

    const result = await DriftEvent.updateMany(
      { endpoint: endpoint._id, status: 'open' },
      { $set: { status: 'resolved', resolvedAt: new Date() } }
    );
    res.json({ endpoint, resolved: result.modifiedCount });
  })
);

// Calls the real upstream API and compares its status and shape with the contract.
direct.post(
  '/:eid/probe',
  wrap(async (req, res) => {
    const r = await ownedEndpoint(req.params.eid, req.userId);
    if (!r) return res.status(404).json({ error: 'Endpoint not found' });
    const { endpoint, project } = r;

    let target = (req.body?.url || '').trim();
    if (!target) {
      if (!project.upstreamUrl) return res.status(400).json({ error: 'Set an upstream URL in project settings, or pass a URL' });
      target = project.upstreamUrl.replace(/\/$/, '') + endpoint.path;
    }
    if (/:\w+/.test(target)) return res.status(400).json({ error: 'Replace :params with a concrete value to probe' });

    const started = Date.now();
    let upstream;
    try {
      upstream = await fetch(target, {
        method: endpoint.method,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: ['GET', 'DELETE'].includes(endpoint.method) ? undefined : JSON.stringify(endpoint.lastSample?.request || {}),
        signal: AbortSignal.timeout(8000),
      });
    } catch (e) {
      return res.status(502).json({ error: `Upstream unreachable: ${e.message}` });
    }

    const text = await upstream.text();
    let body = text;
    try {
      body = JSON.parse(text);
    } catch {
      /* non-JSON upstream */
    }

    const active = endpoint.responses[endpoint.activeResponse] || endpoint.responses[0];
    const issues = [];
    if (active && upstream.status !== active.status) {
      issues.push({ kind: 'status_mismatch', jsonPath: '$status', expected: active.status, actual: upstream.status, severity: 'high' });
    }
    if (endpoint.contract?.response && body && typeof body === 'object') {
      issues.push(...detectDrift(endpoint.contract.response, body));
    }
    await saveDriftIssues({
      projectId: project._id,
      endpoint,
      method: endpoint.method,
      path: endpoint.path,
      issues: issues.map((i) => ({ ...i, source: 'probe' })),
    });

    res.json({
      target,
      upstreamStatus: upstream.status,
      expectedStatus: active?.status ?? null,
      latencyMs: Date.now() - started,
      body,
      issues,
      stored: issues.length,
    });
  })
);

module.exports = { nested, direct };
