const mongoose = require('mongoose');

const requestLogSchema = new mongoose.Schema({
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
  endpoint: { type: mongoose.Schema.Types.ObjectId, ref: 'Endpoint', default: null },
  method: { type: String, required: true },
  path: { type: String, required: true },
  status: { type: Number, required: true },
  latencyMs: { type: Number, default: 0 },
  requestBody: { type: mongoose.Schema.Types.Mixed, default: null },
  responseBody: { type: mongoose.Schema.Types.Mixed, default: null },
  query: { type: mongoose.Schema.Types.Mixed, default: {} },
  params: { type: mongoose.Schema.Types.Mixed, default: {} },
  driftCount: { type: Number, default: 0 },
  matched: { type: Boolean, default: true },
  injected: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

requestLogSchema.index({ project: 1, createdAt: -1 });
// Keep raw traffic for 7 days.
requestLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 7 });

module.exports = mongoose.model('RequestLog', requestLogSchema);
