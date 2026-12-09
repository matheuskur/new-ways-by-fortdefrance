import { describe, expect, it } from 'vitest';
import { currentActor, runAsActor } from '../../../src/shared/authorship/actor-context.js';

describe('Contexto de autor', () => {
  it('vale só dentro da operação, inclusive após esperas assíncronas', async () => {
    expect(currentActor()).toBeUndefined();
    const seen = await runAsActor('su-1', async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return currentActor();
    });
    expect(seen).toBe('su-1');
    expect(currentActor()).toBeUndefined();
  });

  it('não vaza entre operações simultâneas', async () => {
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const results = await Promise.all([
      runAsActor('a', async () => {
        await wait(10);
        return currentActor();
      }),
      runAsActor('b', async () => {
        await wait(1);
        return currentActor();
      }),
      (async () => {
        await wait(5);
        return currentActor();
      })(),
    ]);
    expect(results).toEqual(['a', 'b', undefined]);
  });

  it('libera o contexto mesmo quando a operação falha', async () => {
    await expect(
      runAsActor('su-1', async () => {
        throw new Error('falha');
      }),
    ).rejects.toThrow('falha');
    expect(currentActor()).toBeUndefined();
  });
});
