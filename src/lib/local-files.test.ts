import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { collectLocalFiles, isMediaField, resolveLocalFiles } from './local-files.js';

const onDisk = (...paths: string[]) => (p: string) => paths.includes(p);

// A model schema the way the API serves it: uploads declare their control.
const upload = (accept = 'image/*') => ({ type: 'string', 'x-ui-component': 'uploader', 'x-accept': accept });
const uploads = (accept = 'image/*') => ({
  type: 'array',
  items: { type: 'string' },
  'x-ui-component': 'uploaders',
  'x-accept': accept,
});
const props = {
  prompt: { type: 'string' },
  negative_prompt: { type: 'string' },
  image: upload(),
  reference_image: upload(),
  mask: { type: 'string', 'x-ui-component': 'mask' },
  image_urls: uploads(),
  video: upload('video/*'),
  seed: { type: 'integer' },
  a: { type: 'string' },
  opts: { type: 'object', properties: { mask: { type: 'string', 'x-ui-component': 'markup' } } },
  shots: {
    type: 'array',
    items: { type: 'object', properties: { first_frame: upload(), note: { type: 'string' } } },
  },
};

describe('collectLocalFiles', () => {
  it('picks up @-prefixed paths in declared upload fields', () => {
    expect(collectLocalFiles({ image: '@./cat.png' }, { props })).toEqual([{ path: './cat.png', at: 'image' }]);
  });

  // The core promise after dropping auto-detection: nothing leaves the
  // machine without the explicit @ marker, no matter how file-like it looks.
  it('never picks up bare paths, even existing media files', () => {
    expect(collectLocalFiles({ image: './cat.png', video: '/tmp/a.mp4' }, { props })).toEqual([]);
  });

  it('leaves URLs and plain strings alone', () => {
    const input = {
      a: 'https://cdn.example.test/cat.png',
      prompt: 'a photo of cat.png',
      seed: 42,
    };
    expect(collectLocalFiles(input, { props })).toEqual([]);
  });

  // Seedance, Kling and others take references written "@Image 1" in the prompt.
  it('never reads @ in a text field as a file', () => {
    expect(collectLocalFiles({ prompt: '@Image 1 waves at @Image 2', negative_prompt: '@x' }, { props })).toEqual([]);
    expect(collectLocalFiles({ prompt: '@Image 1 waves', image: '@a.png' }, { props })).toEqual([
      { path: 'a.png', at: 'image' },
    ]);
  });

  it('lets the declarations decide, never the name', () => {
    const declared = {
      first_frame: { 'x-ui-component': 'uploader' },
      note: { 'x-ui-component': 'textarea' },
      image: { enum: ['@a'] },
      video: { type: 'string' },
      markup_image: { 'x-ui-component': 'markup' },
    };
    expect(
      collectLocalFiles({ first_frame: '@f.png', note: '@n', image: '@a', video: '@v.mp4', markup_image: '@m.png' }, { props: declared }),
    ).toEqual([
      { path: 'f.png', at: 'first_frame' },
      { path: 'm.png', at: 'markup_image' },
    ]);
  });

  it('reads every string when the caller passes only media', () => {
    expect(collectLocalFiles({ anything: '@a.png' }, { allFields: true })).toEqual([{ path: 'a.png', at: 'anything' }]);
  });

  it('walks arrays and nested objects by their own schemas', () => {
    const input = {
      image_urls: ['@a.png', 'https://example.test/b.png', '@c.png'],
      opts: { mask: '@m.webp' },
      shots: [{ first_frame: '@s.png', note: '@not-a-file' }],
    };
    expect(collectLocalFiles(input, { props })).toEqual([
      { path: 'a.png', at: 'image_urls.0' },
      { path: 'c.png', at: 'image_urls.2' },
      { path: 'm.webp', at: 'opts.mask' },
      { path: 's.png', at: 'shots.0.first_frame' },
    ]);
  });

  // Without the schema no field is known to take files: an @path naming a local file is refused
  // (sending the literal path would fail at the model), while "@Image 1" prompts stay text.
  it('refuses a local @path when the schema could not be loaded', () => {
    expect(() => collectLocalFiles({ image: '@a.png' }, { exists: onDisk('a.png') })).toThrow(/input schema/);
    expect(collectLocalFiles({ prompt: '@Image 1 waves' }, { exists: onDisk('a.png') })).toEqual([]);
  });
});

describe('isMediaField', () => {
  // The cases api-server's pkg/openapi/field_class.go runs (synced by its
  // scripts/sync-field-classification-cases.sh): a file field here is an upload or a drawing there.
  const { cases } = JSON.parse(
    readFileSync(new URL('./testdata/field-classification-cases.json', import.meta.url), 'utf8'),
  ) as { cases: { note: string; schema: unknown; class: string }[] };
  it.each(cases.map((c) => [c.note, c] as const))('%s', (_note, c) => {
    expect(isMediaField(c.schema)).toBe(c.class !== '');
  });
});

describe('resolveLocalFiles', () => {
  it('replaces @paths with uploaded URLs without mutating the input', async () => {
    const input = { image: '@a.png', mask: '@b.png' };
    const upload = vi.fn(async (p: string) => `https://cdn.test/${path.basename(p)}`);

    const { input: out, uploaded } = await resolveLocalFiles(input, {
      props,
      exists: onDisk('a.png', 'b.png'),
      upload,
    });

    expect(out).toEqual({ image: 'https://cdn.test/a.png', mask: 'https://cdn.test/b.png' });
    expect(input).toEqual({ image: '@a.png', mask: '@b.png' });
    expect(uploaded).toBe(2);
  });

  it('uploads a repeated file once', async () => {
    const upload = vi.fn(async () => 'https://cdn.test/a.png');
    const { uploaded } = await resolveLocalFiles(
      { image: '@a.png', reference_image: '@./a.png' },
      { props, exists: onDisk('a.png', './a.png'), upload },
    );
    expect(upload).toHaveBeenCalledTimes(1);
    expect(uploaded).toBe(1);
  });

  it('fails loudly when an @ path is missing', async () => {
    await expect(
      resolveLocalFiles({ image: '@nope.png' }, { props, exists: () => false, upload: async () => 'x' }),
    ).rejects.toThrow(/File not found: nope\.png/);
  });

  it('is a no-op when nothing is marked for upload', async () => {
    const upload = vi.fn();
    const input = { prompt: 'a cat', image: './cat.png' };
    const { input: out, uploaded } = await resolveLocalFiles(input, {
      props,
      exists: () => true,
      upload,
    });
    expect(out).toBe(input);
    expect(uploaded).toBe(0);
    expect(upload).not.toHaveBeenCalled();
  });
});
