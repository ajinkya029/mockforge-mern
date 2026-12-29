const { Router } = require('express');
const Project = require('../models/Project');
const Endpoint = require('../models/Endpoint');
const RequestLog = require('../models/RequestLog');
const wrap = require('../utils/wrap');
const { matchEndpoint } = require('../services/matcher');
const { render } = require('../services/template');
const { detectDrift, inferSchema } = require('../services/schema');
const { saveDriftIssues } = require('../services/driftStore');
const { broadcast } = require('../services/realtime');

const router = Router(); // mounted at /mock

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const hasBody = (b) => b && typeof b === 'object' && !Array.isArray(b) && Object.keys(b).length > 0;

// Checks what the client sent against the request contract, and what we served against the response contract.
async function analyzeTraffic({ project, endpoint, path, method, requestBody, responseBody }) {
  const c = endpoint.contract || {};
  const issues = [];
  if (hasBody(requestBody) && c.request) {
    issues.push(...detectDrift(c.request, requestBody).map((i) => ({ ...i, source: 'mock_request' })));
  }
  if (responseBody && typeof responseBody === 'object' && c.response) {
    issues.push(...detectDrift(c.response, responseBody).map((i) => ({ ...i, source: 'mock_response' })));
  }
  await saveDriftIssues({ projectId: project._id, endpoint, method, path, issues });
  return issues;
}

router.all(
  ['/:slug', '/:slug/*'],
  wrap(async (req, res) => {
    const project = await Project.findOne({ slug: req.params.slug }).lean();
    if (!project) return res.status(404).json({ error: `No project with slug "${req.params.slug}"` });

    const started = Date.now();
    const path = '/' + (req.params[0] || '');
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const candidates = await Endpoint.find({ project: project._id, method: req.method, enabled: true }).lean();
    const match = matchEndpoint(candidates, req.method, path);
    const endpoint = match?.endpoint || null;
    const ctx = { params: match?.params || {}, query: req.query, body };

    let status = 404;
    let payload = {
      error: 'No mock endpoint matches this request',
      method: req.method,
      path,
      hint: 'Create an endpoint for this method and path in MockForge',
    };
    let headers = {};
    let delay = project.baseDelayMs || 0;
    let injected = false;

    if (project.errorRate > 0 && Math.random() * 100 < project.errorRate) {
      status = 500;
      payload = { error: 'Injected failure (chaos mode)' };
      injected = true;
    } else if (endpoint) {
      const chosen = endpoint.responses[endpoint.activeResponse] || endpoint.responses[0];
      status = chosen?.status || 200;
      payload = chosen ? render(chosen.body, ctx) : null;
      headers = chosen?.headers || {};
      delay += chosen?.delayMs || 0;
    }

    if (delay > 0) await sleep(Math.min(delay, 10000));

    let issues = [];
    if (endpoint && !injected) {
      issues = await analyzeTraffic({
        project,
        endpoint,
        path,
        method: req.method,
        requestBody: body,
        responseBody: payload,
      });

      // Learn the contract from the first real traffic, and keep the latest sample for the editor.
      const $set = { lastSample: { request: body, response: payload, at: new Date() } };
      if (!endpoint.contract?.request && hasBody(body)) $set['contract.request'] = inferSchema(body);
      if (!endpoint.contract?.response && payload && typeof payload === 'object') {
        $set['contract.response'] = inferSchema(payload);
      }
      await Endpoint.updateOne({ _id: endpoint._id }, { $set, $inc: { requestCount: 1 } });
    }

    const log = await RequestLog.create({
      project: project._id,
      endpoint: endpoint?._id || null,
      method: req.method,
      path,
      status,
      latencyMs: Date.now() - started,
      requestBody: body,
      responseBody: payload,
      query: req.query,
      params: ctx.params,
      driftCount: issues.length,
      matched: !!endpoint,
      injected,
    });

    const pid = project._id.toString();
    broadcast(pid, { type: 'request', data: log });
    if (issues.length) {
      broadcast(pid, {
        type: 'drift',
        data: { endpoint: endpoint ? `${req.method} ${endpoint.path}` : '', count: issues.length, issues },
      });
    }

    res.set({ ...headers, 'X-MockForge-Drift': String(issues.length) });
    if (status === 204 || payload === null || payload === undefined) return res.status(status).end();
    if (typeof payload === 'string') return res.status(status).send(payload);
    res.status(status).json(payload);
  })
);

module.exports = router;
