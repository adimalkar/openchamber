import { describe, expect, it } from 'vitest';

import { modelDiscoveryInternals } from './model-discovery.js';

const { normalizeProviderResponse } = modelDiscoveryInternals;

describe('provider model discovery: gateway limit fields', () => {
  it('reads OpenAI-compatible context_length and max_completion_tokens', () => {
    const [model] = normalizeProviderResponse({
      data: [{
        id: 'Ollasurf-vision',
        context_length: 1_000_000,
        max_completion_tokens: 131_072,
      }],
    });

    expect(model?.limit?.context).toBe(1_000_000);
    expect(model?.limit?.output).toBe(131_072);
  });

  it('keeps existing field names working', () => {
    const [model] = normalizeProviderResponse({ data: [{ id: 'm', limit: { context: 200_000, output: 32_000 } }] });
    expect(model?.limit).toEqual({ context: 200_000, output: 32_000 });
  });
});

describe('provider model discovery: gateway prices', () => {
  it('keeps a declared cost in USD per 1M tokens, reading each cache spelling', () => {
    const models = normalizeProviderResponse({
      data: [
        { id: 'camel', cost: { input: 0.15, output: 0.47, cacheRead: 0.016, cacheWrite: 0.2 } },
        { id: 'snake', cost: { input: 1, output: 2, cache_read: 0.1, cache_write: 1.25 } },
        { id: 'nested', cost: { input: 3, output: 15, cache: { read: 0.3, write: 3.75 } } },
        { id: 'base', cost: { input: 0, output: 0, cacheRead: null, cache: null } },
      ],
    });

    expect(Object.fromEntries(models.map((model) => [model.id, model.cost]))).toEqual({
      base: { input: 0, output: 0 },
      camel: { input: 0.15, output: 0.47, cache: { read: 0.016, write: 0.2 } },
      nested: { input: 3, output: 15, cache: { read: 0.3, write: 3.75 } },
      snake: { input: 1, output: 2, cache: { read: 0.1, write: 1.25 } },
    });
  });

  it('drops a malformed cost and keeps the model', () => {
    const models = normalizeProviderResponse({
      data: [
        { id: 'no-output', cost: { input: 1 } },
        { id: 'negative', cost: { input: -1, output: 2 } },
        { id: 'text', cost: { input: '1', output: '2' } },
        { id: 'bad-cache', cost: { input: 1, output: 2, cacheRead: 'free' } },
        { id: 'per-token', pricing: { prompt: '0.000001', completion: '0.000002' } },
      ],
    });

    expect(models.map((model) => model.id)).toEqual(['bad-cache', 'negative', 'no-output', 'per-token', 'text']);
    expect(models.every((model) => model.cost === undefined)).toBe(true);
  });
});
