const { Router } = require('express');
const wrap = require('../utils/wrap');
const { ownedProject } = require('../utils/access');
const { requireAuth } = require('../middleware/auth');
const { subscribe, unsubscribe } = require('../services/realtime');

const router = Router();

router.get(
  '/projects/:id/stream',
  requireAuth,
  wrap(async (req, res) => {
    const project = await ownedProject(req.params.id, req.userId);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();

    const pid = project._id.toString();
    subscribe(pid, res);
    res.write(`data: ${JSON.stringify({ type: 'ready', projectId: pid })}\n\n`);

    const ping = setInterval(() => res.write(': ping\n\n'), 20000);
    req.on('close', () => {
      clearInterval(ping);
      unsubscribe(pid, res);
    });
  })
);

module.exports = router;
