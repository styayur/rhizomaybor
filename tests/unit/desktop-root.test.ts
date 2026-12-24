import { describe, expect, it, vi } from 'vitest';
import { resolveDesktopRoot } from '../../lib/desktop';

describe('desktop project directory reuse', () => {
  it('writes into the directory the editor already knows', async () => {
    const choose = vi.fn(async () => 'C:/picked');
    await expect(resolveDesktopRoot('D:/garden', choose)).resolves.toBe('D:/garden');
    expect(choose).not.toHaveBeenCalled();
  });

  it('opens the picker only when no directory is known', async () => {
    const choose = vi.fn(async () => 'D:/garden');
    await expect(resolveDesktopRoot(null, choose)).resolves.toBe('D:/garden');
    expect(choose).toHaveBeenCalledTimes(1);
  });

  it('reports a cancelled picker instead of inventing a target', async () => {
    await expect(resolveDesktopRoot(undefined, async () => null)).resolves.toBeNull();
  });
});
