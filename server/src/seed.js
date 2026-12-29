require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./models/User');
const Project = require('./models/Project');
const Endpoint = require('./models/Endpoint');
const RequestLog = require('./models/RequestLog');
const DriftEvent = require('./models/DriftEvent');
const { inferSchema } = require('./services/schema');

const EMAIL = 'demo@mockforge.dev';
const PASSWORD = 'demo1234';
const rnd = Math.random;
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

const USERS = [
  { id: 'usr_1001', name: 'Ada Lovelace', email: 'ada@acme.dev', plan: 'pro' },
  { id: 'usr_1002', name: 'Grace Hopper', email: 'grace@acme.dev', plan: 'team' },
  { id: 'usr_1003', name: 'Alan Turing', email: 'alan@acme.dev', plan: 'free' },
];

const ENDPOINT_DEFS = [
  {
    method: 'GET',
    path: '/users',
    description: 'List users, paginated',
    responses: [
      { name: 'Success', status: 200, body: { data: USERS, total: 3, page: 1 } },
      { name: 'Empty', status: 200, body: { data: [], total: 0, page: 1 } },
      { name: 'Rate limited', status: 429, body: { error: 'rate_limited', retryAfter: 30 }, headers: { 'Retry-After': '30' } },
    ],
  },
  {
    method: 'GET',
    path: '/users/:id',
    description: 'Fetch one user',
    responses: [
      {
        name: 'Found',
        status: 200,
        body: { id: '{{params.id}}', name: 'Ada Lovelace', email: 'ada@acme.dev', plan: 'pro', createdAt: '{{$now}}' },
      },
      { name: 'Not found', status: 404, body: { error: 'user_not_found', id: '{{params.id}}' } },
    ],
  },
  {
    method: 'POST',
    path: '/orders',
    description: 'Create an order',
    requestContract: {
      type: 'object',
      required: ['customerId', 'items', 'currency'],
      properties: {
        customerId: { type: 'string' },
        items: { type: 'array', items: { type: 'object', required: ['sku', 'qty'], properties: { sku: { type: 'string' }, qty: { type: 'number' } } } },
        currency: { type: 'string' },
      },
    },
    responses: [
      { name: 'Created', status: 201, body: { orderId: '{{$uuid}}', status: 'pending', total: 4999, currency: 'USD' }, delayMs: 250 },
      { name: 'Validation error', status: 422, body: { error: 'validation_failed', fields: ['items'] } },
    ],
  },
  {
    method: 'POST',
    path: '/payments',
    description: 'Charge a payment method',
    requestContract: {
      type: 'object',
      required: ['amount', 'currency', 'source'],
      properties: { amount: { type: 'number' }, currency: { type: 'string' }, source: { type: 'string' } },
    },
    responses: [
      { name: 'Approved', status: 200, body: { paymentId: '{{$uuid}}', status: 'succeeded', amount: 4999 }, delayMs: 400 },
      { name: 'Declined', status: 402, body: { error: 'card_declined', code: 'insufficient_funds' } },
      { name: 'Processor down', status: 503, body: { error: 'processor_unavailable' } },
    ],
  },
];

async function main() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/mockforge');
  console.log('Connected to MongoDB');

  // Idempotent: wipe the demo user's previous data before reseeding.
  const existing = await User.findOne({ email: EMAIL });
  if (existing) {
    const ids = (await Project.find({ owner: existing._id })).map((p) => p._id);
    await Promise.all([
      Endpoint.deleteMany({ project: { $in: ids } }),
      RequestLog.deleteMany({ project: { $in: ids } }),
      DriftEvent.deleteMany({ project: { $in: ids } }),
      Project.deleteMany({ _id: { $in: ids } }),
      User.deleteOne({ _id: existing._id }),
    ]);
    console.log('Removed previous demo data');
  }

  const user = await User.create({
    name: 'Demo Developer',
    email: EMAIL,
    passwordHash: await bcrypt.hash(PASSWORD, 12),
  });

  const project = await Project.create({
    owner: user._id,
    name: 'Acme Payments',
    slug: 'acme-payments',
    description: "Mock of Acme's public users and payments API while the backend team ships v2.",
    baseDelayMs: 80,
    errorRate: 2,
    upstreamUrl: 'https://jsonplaceholder.typicode.com',
  });

  // Endpoints with contracts. The response contract is inferred from the first response body.
  const endpoints = {};
  for (const def of ENDPOINT_DEFS) {
    const first = def.responses[0].body;
    const endpoint = await Endpoint.create({
      project: project._id,
      method: def.method,
      path: def.path,
      description: def.description,
      responses: def.responses.map((r) => ({
        name: r.name,
        status: r.status,
        body: r.body,
        headers: r.headers || {},
        delayMs: r.delayMs || 0,
      })),
      activeResponse: 0,
      contract: { request: def.requestContract || null, response: inferSchema(first) },
      requestCount: 0,
    });
    endpoints[`${def.method} ${def.path}`] = endpoint;
  }

  // Sample traffic reflects what the last request looked like.
  const orderEp = endpoints['POST /orders'];
  orderEp.lastSample = {
    request: { customerId: 'cus_9', items: [{ sku: 'SKU-1', qty: '2' }], currency: 'USD' },
    response: { orderId: 'a1', status: 'pending', total: 4999, currency: 'USD' },
    at: new Date(),
  };
  await orderEp.save();

  // Synthetic traffic over the last 24 hours, weighted toward healthy responses.
  const statusFor = {
    'GET /users': () => (rnd() < 0.93 ? 200 : pick([429, 500])),
    'GET /users/:id': () => (rnd() < 0.9 ? 200 : 404),
    'POST /orders': () => (rnd() < 0.95 ? 201 : 422),
    'POST /payments': () => {
      const r = rnd();
      return r < 0.8 ? 200 : r < 0.95 ? 402 : 503;
    },
  };
  const concretePath = (p) => p.replace(':id', pick(USERS).id);
  const logs = [];
  const counts = {};
  const now = Date.now();
  for (let i = 0; i < 260; i++) {
    const def = pick(ENDPOINT_DEFS);
    const key = `${def.method} ${def.path}`;
    const ep = endpoints[key];
    const status = statusFor[key]();
    counts[key] = (counts[key] || 0) + 1;
    logs.push({
      project: project._id,
      endpoint: ep._id,
      method: def.method,
      path: concretePath(def.path),
      status,
      latencyMs: Math.round(40 + rnd() * (status >= 500 ? 900 : 260)),
      requestBody: def.method === 'GET' ? {} : { customerId: 'cus_9', items: [{ sku: 'SKU-1', qty: 2 }], currency: 'USD' },
      responseBody: status < 400 ? { ok: true } : { error: 'simulated' },
      query: {},
      params: {},
      driftCount: status >= 500 ? 1 : 0,
      matched: true,
      injected: status === 500 && key === 'GET /users',
      createdAt: new Date(now - rnd() * 24 * 60 * 60 * 1000),
    });
  }
  await RequestLog.insertMany(logs);
  for (const [key, n] of Object.entries(counts)) {
    await Endpoint.updateOne({ _id: endpoints[key]._id }, { $inc: { requestCount: n } });
  }

  // Drift events that mirror real-world changes.
  const minsAgo = (m) => new Date(now - m * 60 * 1000);
  const drift = [
    { ep: 'POST /orders', kind: 'missing_field', jsonPath: '$.currency', expected: 'string', actual: 'absent', severity: 'high', source: 'probe', occurrences: 6, lastSeenAt: minsAgo(9) },
    { ep: 'GET /users', kind: 'type_mismatch', jsonPath: '$.data[0].id', expected: 'string', actual: 'number', severity: 'high', source: 'probe', occurrences: 3, lastSeenAt: minsAgo(35) },
    { ep: 'POST /payments', kind: 'status_mismatch', jsonPath: '$status', expected: 200, actual: 503, severity: 'high', source: 'probe', occurrences: 2, lastSeenAt: minsAgo(120) },
    { ep: 'GET /users/:id', kind: 'extra_field', jsonPath: '$.locale', expected: 'absent', actual: 'string', severity: 'low', source: 'probe', occurrences: 1, lastSeenAt: minsAgo(260) },
    { ep: 'GET /users', kind: 'null_violation', jsonPath: '$.data[1].plan', expected: 'string', actual: 'null', severity: 'medium', source: 'mock_response', occurrences: 1, lastSeenAt: minsAgo(600) },
    { ep: 'POST /orders', kind: 'type_mismatch', jsonPath: '$.items[0].qty', expected: 'number', actual: 'string', severity: 'high', source: 'mock_request', occurrences: 4, lastSeenAt: minsAgo(1440 / 2), status: 'resolved', resolvedAt: minsAgo(60) },
  ];
  for (const d of drift) {
    const [method, path] = d.ep.split(' ');
    await DriftEvent.create({
      project: project._id,
      endpoint: endpoints[d.ep]._id,
      method,
      path,
      kind: d.kind,
      jsonPath: d.jsonPath,
      expected: d.expected,
      actual: d.actual,
      severity: d.severity,
      source: d.source,
      status: d.status || 'open',
      occurrences: d.occurrences,
      lastSeenAt: d.lastSeenAt,
      createdAt: d.lastSeenAt,
      resolvedAt: d.resolvedAt,
    });
  }

  console.log('\nSeed complete.');
  console.log(`  Login:      ${EMAIL}`);
  console.log(`  Password:   ${PASSWORD}`);
  console.log(`  Project:    Acme Payments (slug: acme-payments)`);
  console.log(`  Try:        curl http://localhost:5000/mock/acme-payments/users`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('Seed failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
