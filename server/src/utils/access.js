const mongoose = require('mongoose');
const Project = require('../models/Project');
const Endpoint = require('../models/Endpoint');

// Returns the project only if it belongs to the user. Otherwise null, so callers respond 404
// and never reveal whether another user's project exists.
async function ownedProject(id, userId) {
  if (!mongoose.isValidObjectId(id)) return null;
  return Project.findOne({ _id: id, owner: userId });
}

async function ownedEndpoint(eid, userId) {
  if (!mongoose.isValidObjectId(eid)) return null;
  const endpoint = await Endpoint.findById(eid);
  if (!endpoint) return null;
  const project = await ownedProject(endpoint.project, userId);
  return project ? { endpoint, project } : null;
}

module.exports = { ownedProject, ownedEndpoint };
