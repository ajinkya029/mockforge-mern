const mongoose = require('mongoose');

const responseSchema = new mongoose.Schema(
  {
    name: { type: String, default: 'Response', maxlength: 60 },
    status: { type: Number, default: 200, min: 100, max: 599 },
    body: { type: mongoose.Schema.Types.Mixed, default: null },
    headers: { type: mongoose.Schema.Types.Mixed, default: {} },
    delayMs: { type: Number, default: 0, min: 0, max: 10000 },
  },
  { _id: true }
);

const endpointSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    method: { type: String, enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], required: true },
    path: { type: String, required: true, trim: true },
    description: { type: String, default: '', maxlength: 300 },
    responses: { type: [responseSchema], default: [] },
    activeResponse: { type: Number, default: 0, min: 0 },
    // contract = { request: schema|null, response: schema|null }
    contract: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({ request: null, response: null }),
    },
    enabled: { type: Boolean, default: true },
    requestCount: { type: Number, default: 0 },
    lastSample: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

endpointSchema.index({ project: 1, method: 1, path: 1 }, { unique: true });

module.exports = mongoose.model('Endpoint', endpointSchema);
