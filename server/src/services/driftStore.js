const DriftEvent = require('../models/DriftEvent');

// Upserts drift issues. The same problem seen repeatedly becomes one open event with a rising
// occurrence count, rather than thousands of duplicate rows.
async function saveDriftIssues({ projectId, endpoint, method, path, issues, source = 'manual' }) {
  if (!issues || !issues.length) return 0;
  const now = new Date();
  await DriftEvent.bulkWrite(
    issues.map((i) => {
      const src = i.source || source;
      return {
        updateOne: {
          filter: {
            project: projectId,
            endpoint: endpoint._id,
            kind: i.kind,
            jsonPath: i.jsonPath,
            source: src,
            status: 'open',
          },
          update: {
            $set: {
              method,
              path,
              expected: i.expected,
              actual: i.actual,
              severity: i.severity,
              lastSeenAt: now,
            },
            $inc: { occurrences: 1 },
            $setOnInsert: { createdAt: now },
          },
          upsert: true,
        },
      };
    })
  );
  return issues.length;
}

module.exports = { saveDriftIssues };
