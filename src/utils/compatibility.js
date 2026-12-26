export const OSSIE_03_SCHEMA_URL =
  'https://raw.githubusercontent.com/apache/ossie/refs/heads/main/core-spec/ossie-schema.json';
export const OSI_01_SCHEMA_URL =
  'https://raw.githubusercontent.com/open-semantic-interchange/OSI/refs/heads/main/core-spec/osi-schema.json';

const PORTABLE_SQL_DIALECT = 'OSSIE_SQL_2026';

function mapExpressions(value, mapper) {
  if (Array.isArray(value)) {
    return value.map((item) => mapExpressions(item, mapper));
  }
  if (!value || typeof value !== 'object') {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [
      key,
      key === 'expression' && child && typeof child === 'object' && !Array.isArray(child)
        ? mapper(child)
        : mapExpressions(child, mapper),
    ])
  );
}

function ossie03ToInternalExpression(expression) {
  const { sql, nonportable_dialects, ...rest } = expression;
  const dialects = [];
  if (typeof sql === 'string') {
    dialects.push({ dialect: PORTABLE_SQL_DIALECT, expression: sql });
  }
  if (Array.isArray(nonportable_dialects)) {
    dialects.push(...nonportable_dialects);
  }
  return { ...rest, ...(dialects.length ? { dialects } : {}) };
}

function internalToOssie03Expression(expression) {
  const { dialects, sql: existingSql, nonportable_dialects, ...rest } = expression;
  const result = { ...rest };
  const portable = typeof existingSql === 'string' ? existingSql : undefined;
  const preservedDialects = Array.isArray(nonportable_dialects) ? [...nonportable_dialects] : [];

  for (const entry of Array.isArray(dialects) ? dialects : []) {
    if (entry?.dialect === PORTABLE_SQL_DIALECT && portable === undefined) {
      result.sql = entry.expression;
    } else {
      preservedDialects.push(entry);
    }
  }

  if (portable !== undefined) {
    result.sql = portable;
  }
  if (preservedDialects.length) {
    result.nonportable_dialects = preservedDialects;
  }
  return result;
}

function extensionsToOssie03(extensions) {
  if (!Array.isArray(extensions)) {
    return extensions;
  }
  return extensions.map((extension) => {
    if (typeof extension?.data !== 'string') {
      return extension;
    }
    try {
      const data = JSON.parse(extension.data);
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        return { ...extension, data };
      }
    } catch {
      // Keep unparsed legacy data intact for the user to correct.
    }
    return extension;
  });
}

function ossie03ToInternal(document) {
  const { version, ...model } = document;
  const {
    nonportable_extensions: extensions,
    ...remainingModel
  } = model;
  return {
    version,
    semantic_model: [
      mapExpressions(
        {
          ...remainingModel,
          ...(extensions !== undefined ? { custom_extensions: extensions } : {}),
        },
        ossie03ToInternalExpression
      ),
    ],
  };
}

function internalToOssie03(document) {
  const { version, semantic_model, ...rest } = document;
  const model = semantic_model?.[0] || {};
  const {
    custom_extensions: extensions,
    ...remainingModel
  } = model;
  return {
    version,
    ...rest,
    ...mapExpressions(
      {
        ...remainingModel,
        ...(extensions !== undefined ? { nonportable_extensions: extensionsToOssie03(extensions) } : {}),
      },
      internalToOssie03Expression
    ),
  };
}

export const COMPATIBILITY_REGISTRY = [
  {
    family: 'ossie-0.3',
    matches: (document) => document?.version === '0.3.0.dev0',
    supportsForm: true,
    schemaUrl: OSSIE_03_SCHEMA_URL,
    normalize: ossie03ToInternal,
    serialize: internalToOssie03,
  },
  {
    family: 'ossie-0.1',
    matches: (document) =>
      /^0\.1\.\d+(?:[-+].*)?$/.test(document?.version || '') ||
      (!document?.version && Array.isArray(document?.semantic_model)),
    supportsForm: true,
    schemaUrl: OSI_01_SCHEMA_URL,
    normalize: (document) => document,
    serialize: (document) => document,
  },
];

export function getCompatibility(document) {
  const version = typeof document?.version === 'string' ? document.version : null;
  const adapter = COMPATIBILITY_REGISTRY.find((entry) => entry.matches(document));
  if (adapter) {
    return {
      version,
      family: adapter.family,
      supportsForm: adapter.supportsForm,
      schemaUrl: adapter.schemaUrl,
    };
  }
  return {
    version,
    family: 'future',
    supportsForm: false,
    schemaUrl: null,
  };
}

export function normalizeDocument(document) {
  const adapter = COMPATIBILITY_REGISTRY.find((entry) => entry.matches(document));
  return {
    document: adapter ? adapter.normalize(document) : document,
    compatibility: getCompatibility(document),
  };
}

export function serializeDocument(document) {
  const adapter = COMPATIBILITY_REGISTRY.find((entry) => entry.matches(document));
  return adapter ? adapter.serialize(document) : document;
}

export function getSemanticModel(document) {
  return document?.semantic_model?.[0] || (
    document?.version === '0.3.0.dev0' ? document : null
  );
}

export function getSchemaUrl(versionOrDocument) {
  const document = typeof versionOrDocument === 'string'
    ? { version: versionOrDocument }
    : versionOrDocument;
  return getCompatibility(document).schemaUrl;
}
