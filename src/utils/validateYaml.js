import { parseYaml } from './yaml.js';
import Ajv2019 from 'ajv/dist/2019.js';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { getCompatibility } from './compatibility.js';

const validators = new Map();

async function getValidator(schemaUrl) {
  if (validators.has(schemaUrl)) {
    return validators.get(schemaUrl);
  }

  const response = await fetch(schemaUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch schema: HTTP ${response.status}`);
  }

  const schema = await response.json();
  const Ajv = schema.$schema?.includes('2020-12') ? Ajv2020 : Ajv2019;
  const ajv = new Ajv({
    allErrors: true,
    strict: false,
    validateFormats: false,
  });
  addFormats(ajv);
  const validate = ajv.compile(schema);
  validators.set(schemaUrl, validate);
  return validate;
}

export async function validateYaml(yamlString) {
  let parsed;
  try {
    parsed = parseYaml(yamlString);
  } catch (error) {
    return {
      isValid: false,
      errors: [{
        type: 'syntax',
        severity: 'error',
        message: `YAML syntax error: ${error.message}`,
        line: error.linePos?.[0]?.line,
      }],
      parsed: null,
    };
  }

  const compatibility = getCompatibility(parsed);
  if (!compatibility.schemaUrl) {
    return {
      isValid: false,
      errors: [{
        type: 'compatibility',
        severity: 'warning',
        message: `No registered schema or form adapter for version '${compatibility.version || 'unknown'}'. The document is preserved for YAML editing.`,
      }],
      parsed,
      version: compatibility.version,
    };
  }

  try {
    const validate = await getValidator(compatibility.schemaUrl);
    const valid = validate(parsed);
    const errors = (valid ? [] : validate.errors || [])
      .map((error) => ({
        type: 'schema',
        severity: 'error',
        message: formatAjvError(error),
        path: error.instancePath,
        keyword: error.keyword,
      }))
      .filter((error) => error.message);

    return { isValid: errors.length === 0, errors, parsed, version: compatibility.version };
  } catch (error) {
    return {
      isValid: false,
      errors: [{
        type: 'schema-unavailable',
        severity: 'error',
        message: `Unable to validate version '${compatibility.version}': ${error.message}`,
      }],
      parsed,
      version: compatibility.version,
    };
  }
}

function formatAjvError(error) {
  const path = error.instancePath || 'root';
  switch (error.keyword) {
    case 'required':
      return `${path}: missing required field '${error.params.missingProperty}'`;
    case 'type':
      return `${path}: expected ${error.params.type}`;
    case 'enum':
      return `${path}: must be one of ${error.params.allowedValues?.join(', ')}`;
    case 'additionalProperties':
      return `${path}: unknown field '${error.params.additionalProperty}'`;
    case 'if':
      return null;
    default:
      return `${path}: ${error.message}`;
  }
}
