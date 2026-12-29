const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true, index: true },
    description: { type: String, default: '', maxlength: 300 },
    baseDelayMs: { type: Number, default: 0, min: 0, max: 10000 },
    errorRate: { type: Number, default: 0, min: 0, max: 100 },
    upstreamUrl: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Project', projectSchema);
