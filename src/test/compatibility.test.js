import { describe, expect, it } from 'vitest';
import {
  getCompatibility,
  normalizeDocument,
  serializeDocument,
} from '../utils/compatibility.js';
import { validateYaml } from '../utils/validateYaml.js';
import { vi } from 'vitest';

const ossie03Document = {
  version: '0.3.0.dev0',
  name: 'sales',
  description: 'Sales model',
  datasets: [{
    name: 'orders',
    source: { kind: 'table', identifier: ['warehouse', 'orders'] },
    fields: [{
      name: 'amount',
      expression: {
        sql: 'amount',
        nonportable_dialects: [{ dialect: 'spark', expression: 'amount' }],
      },
      datatype: 'Decimal',
    }],
    metrics: [{
      name: 'gross_sales',
      expression: { sql: 'SUM(amount)' },
    }],
  }],
  nonportable_extensions: [{
    vendor_name: 'example',
    data: { enabled: true },
  }],
};

describe('Ossie compatibility', () => {
  it('normalizes Ossie 0.3 documents for the legacy editor model and serializes them back', () => {
    const { document: normalized, compatibility } = normalizeDocument(ossie03Document);

    expect(compatibility.family).toBe('ossie-0.3');
    expect(normalized.semantic_model[0].name).toBe('sales');
    expect(normalized.semantic_model[0].datasets[0].fields[0].expression.dialects).toEqual([
      { dialect: 'OSSIE_SQL_2026', expression: 'amount' },
      { dialect: 'spark', expression: 'amount' },
    ]);
    expect(normalized.semantic_model[0].custom_extensions).toEqual(ossie03Document.nonportable_extensions);
    expect(serializeDocument(normalized)).toEqual(ossie03Document);
  });

  it('serializes form edits using the selected Ossie 0.3 format', () => {
    const { document: normalized } = normalizeDocument(ossie03Document);
    normalized.semantic_model[0].datasets[0].fields[0].expression.dialects[0].expression = 'net_amount';

    const serialized = serializeDocument(normalized);
    expect(serialized.datasets[0].fields[0].expression.sql).toBe('net_amount');
    expect(serialized.semantic_model).toBeUndefined();
  });

  it('converts legacy JSON extension payloads into Ossie 0.3 objects', () => {
    const legacy = {
      version: '0.1.1',
      semantic_model: [{
        name: 'legacy',
        datasets: [],
        custom_extensions: [{ vendor_name: 'example', data: '{"enabled":true}' }],
      }],
    };
    const { document: normalized } = normalizeDocument(legacy);
    normalized.version = '0.3.0.dev0';

    expect(serializeDocument(normalized).nonportable_extensions[0].data).toEqual({ enabled: true });
  });

  it('validates Ossie 0.3 YAML using its 2020-12 schema registry entry', async () => {
    const schema = {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'object',
      required: ['version', 'name', 'datasets'],
      properties: {
        version: { const: '0.3.0.dev0' },
        name: { type: 'string' },
        datasets: { type: 'array' },
      },
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => schema,
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const result = await validateYaml(
        'version: 0.3.0.dev0\nname: sales\ndatasets: []\n'
      );
      expect(fetchMock).toHaveBeenCalledWith(
        'https://raw.githubusercontent.com/apache/ossie/refs/heads/main/core-spec/ossie-schema.json'
      );
      expect(result.isValid).toBe(true);
      expect(result.version).toBe('0.3.0.dev0');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('leaves unregistered future versions unchanged and disables form compatibility', () => {
    const futureDocument = {
      version: '0.4.0',
      semantic_model: [{ name: 'preserve-me', datasets: [] }],
    };
    const { document, compatibility } = normalizeDocument(futureDocument);

    expect(compatibility.supportsForm).toBe(false);
    expect(compatibility.family).toBe('future');
    expect(serializeDocument(document)).toEqual(futureDocument);
  });

  it('retains the legacy 0.1.x representation', () => {
    const legacyDocument = {
      version: '0.1.1',
      semantic_model: [{ name: 'legacy', datasets: [] }],
    };

    expect(normalizeDocument(legacyDocument).document).toBe(legacyDocument);
    expect(getCompatibility(legacyDocument).family).toBe('ossie-0.1');
  });
});
