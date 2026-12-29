const crypto = require('crypto');

// Escapes a value so it can sit safely inside a JSON string literal.
const esc = (v) => JSON.stringify(String(v)).slice(1, -1);
const pick = (obj, key) => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

// Renders {{tokens}} inside any JSON body. Tokens live inside strings, so the output stays valid JSON.
function render(body, ctx) {
  if (body === null || body === undefined) return body;
  const out = JSON.stringify(body)
    .replace(/\{\{\s*\$uuid\s*\}\}/g, () => crypto.randomUUID())
    .replace(/\{\{\s*\$now\s*\}\}/g, () => new Date().toISOString())
    .replace(/\{\{\s*\$randomInt\s*\}\}/g, () => String(Math.floor(Math.random() * 9999) + 1))
    .replace(/\{\{\s*(params|query|body)\.([\w.-]+)\s*\}\}/g, (_, src, key) => {
      const v = pick(ctx[src], key);
      if (v === undefined || v === null) return '';
      return esc(typeof v === 'object' ? JSON.stringify(v) : v);
    });
  try {
    return JSON.parse(out);
  } catch {
    return body;
  }
}

module.exports = { render };
