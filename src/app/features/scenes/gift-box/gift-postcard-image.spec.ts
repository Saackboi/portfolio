import { describe, expect, it, vi } from 'vitest';
import { loadPostcardImage } from './gift-postcard-image';

describe('postcard preload', () => {
  it('keeps the image detached and waits for decode before making it available', async () => {
    let finishDecode!: () => void;
    const decode = vi.fn(() => new Promise<void>(resolve => { finishDecode = resolve; }));
    const image = document.createElement('img');
    image.decode = decode;
    const createElement = vi.spyOn(document, 'createElement').mockReturnValueOnce(image);
    const decoded = vi.fn();

    const load = loadPostcardImage(document, 'assets/postcard.png', 'Postal de Koji').then(decoded);
    await Promise.resolve();
    expect(decode).toHaveBeenCalledOnce();
    expect(decoded).not.toHaveBeenCalled();
    expect(image.isConnected).toBe(false);

    finishDecode();
    await load;
    expect(decoded).toHaveBeenCalledWith(image);
    expect(image.alt).toBe('Postal de Koji');
    createElement.mockRestore();
  });

  it('rejects a failed decode without attaching a broken image', async () => {
    const image = document.createElement('img');
    image.decode = vi.fn().mockRejectedValue(new Error('Decode failed'));
    const createElement = vi.spyOn(document, 'createElement').mockReturnValueOnce(image);

    await expect(loadPostcardImage(document, 'assets/postcard.png', 'Postal de Koji')).rejects.toThrow('Decode failed');
    expect(image.isConnected).toBe(false);
    createElement.mockRestore();
  });
});
