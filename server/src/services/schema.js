// A small schema dialect. Each node is one of:
//   { type: 'string' | 'number' | 'boolean' | 'null' }
//   { type: 'object', required: [keys], properties: { key: node } }
//   { type: 'array', items: node }
// Contracts are inferred from sample payloads and can also be hand-written.

function typeOf(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value; // string | number | boolean | object | undefined
}

function inferSchema(value) {
  const type = typeOf(value);
  if (type === 'array') {
    return { type: 'array', items: value.length ? inferSchema(value[0]) : {} };
  }
  if (type === 'object') {
    const properties = {};
    for (const key of Object.keys(value)) properties[key] = inferSchema(value[key]);
    return { type: 'object', required: Object.keys(value), properties };
  }
  return { type };
}

// Compares a live value against a schema node and returns a list of drift issues.
// Each issue: { kind, jsonPath, expected, actual, severity }.
function detectDrift(schema, value, path = '$', opts = {}) {
  const issues = [];
  if (!schema || !schema.type) return issues;

  const actual = typeOf(value);

  if (actual === 'null') {
    if (schema.type === 'null' || schema.nullable) return issues;
    issues.push({ kind: 'null_violation', jsonPath: path, expected: schema.type, actual: 'null', severity: 'medium' });
    return issues;
  }

  if (schema.type !== actual) {
    issues.push({ kind: 'type_mismatch', jsonPath: path, expected: schema.type, actual, severity: 'high' });
    return issues;
  }

  if (schema.type === 'object') {
    const props = schema.properties || {};
    const required = schema.required || Object.keys(props);

    for (const key of required) {
      if (!(key in value)) {
        issues.push({
          kind: 'missing_field',
          jsonPath: `${path}.${key}`,
          expected: props[key]?.type || 'any',
          actual: 'absent',
          severity: 'high',
        });
      }
    }
    for (const key of Object.keys(props)) {
      if (key in value) issues.push(...detectDrift(props[key], value[key], `${path}.${key}`, opts));
    }
    for (const key of Object.keys(value)) {
      if (!(key in props)) {
        issues.push({
          kind: 'extra_field',
          jsonPath: `${path}.${key}`,
          expected: 'absent',
          actual: typeOf(value[key]),
          severity: opts.strict ? 'medium' : 'low',
        });
      }
    }
  }

  if (schema.type === 'array' && schema.items) {
    value.slice(0, 5).forEach((item, i) => {
      issues.push(...detectDrift(schema.items, item, `${path}[${i}]`, opts));
    });
  }

  return issues;
}

module.exports = { typeOf, inferSchema, detectDrift };
