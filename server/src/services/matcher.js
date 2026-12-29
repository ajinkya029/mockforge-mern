// Finds the endpoint that best matches a method and request path.
// Routes with more static segments win, so /users/me beats /users/:id.
function matchEndpoint(endpoints, method, requestPath) {
  const reqSegs = requestPath.split('/').filter(Boolean);
  let best = null;

  for (const endpoint of endpoints) {
    if (endpoint.method !== method) continue;
    const segs = endpoint.path.split('/').filter(Boolean);
    if (segs.length !== reqSegs.length) continue;

    const params = {};
    let statics = 0;
    let ok = true;
    for (let i = 0; i < segs.length && ok; i++) {
      if (segs[i].startsWith(':')) params[segs[i].slice(1)] = reqSegs[i];
      else if (segs[i] === reqSegs[i]) statics++;
      else ok = false;
    }
    if (ok && (!best || statics > best.statics)) best = { endpoint, params, statics };
  }
  return best;
}

module.exports = { matchEndpoint };
