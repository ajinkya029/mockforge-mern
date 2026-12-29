const mongoose = require('mongoose');

const driftEventSchema = new mongoose.Schema({
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  endpoint: { type: mongoose.Schema.Types.ObjectId, ref: 'Endpoint', required: true, index: true },
  method: { type: String, required: true },
  path: { type: String, required: true },
  kind: {
    type: String,
    required: true,
    enum: ['missing_field', 'type_mismatch', 'null_violation', 'extra_field', 'status_mismatch'],
  },
  jsonPath: { type: String, required: true },
  expected: { type: mongoose.Schema.Types.Mixed, default: null },
  actual: { type: mongoose.Schema.Types.Mixed, default: null },
  severity: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
  source: { type: String, enum: ['mock_request', 'mock_response', 'probe', 'manual'], required: true },
  // Status and counters are set explicitly on write (no schema defaults),
  // which keeps upserts from creating $setOnInsert conflicts.
  status: { type: String, enum: ['open', 'resolved'] },
  occurrences: { type: Number },
  lastSeenAt: { type: Date },
  createdAt: { type: Date },
  resolvedAt: { type: Date },
});

driftEventSchema.index({ project: 1, status: 1, lastSeenAt: -1 });

module.exports = mongoose.model('DriftEvent', driftEventSchema);
