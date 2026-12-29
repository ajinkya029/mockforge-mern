// In-memory registry of open Server-Sent Event connections, grouped by project.
const clients = new Map();

function subscribe(projectId, res) {
  if (!clients.has(projectId)) clients.set(projectId, new Set());
  clients.get(projectId).add(res);
}

function unsubscribe(projectId, res) {
  const set = clients.get(projectId);
  if (!set) return;
  set.delete(res);
  if (!set.size) clients.delete(projectId);
}

function broadcast(projectId, event) {
  const set = clients.get(projectId);
  if (!set) return;
  const message = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of set) res.write(message);
}

module.exports = { subscribe, unsubscribe, broadcast };
