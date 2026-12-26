import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IMAGE_MODEL,
  DEFAULT_VIDEO_MODEL,
  IMAGE_MODELS,
  IMAGE_MODEL_KEYS,
  VIDEO_MODELS,
  VIDEO_MODEL_KEYS,
  videoEndpoints,
} from './media-models.js';

// The same list, in the same order, as the /chat page: a change there is a change here.
describe('media models', () => {
  it('defaults to the first model of each kind, as /chat does', () => {
    expect(DEFAULT_IMAGE_MODEL).toBe('seedream-5-5');
    expect(DEFAULT_VIDEO_MODEL).toBe('happywan');
    expect(IMAGE_MODEL_KEYS).toEqual(['seedream-5-5', 'seedream-5-pro', 'nano-banana-3', 'nano-banana-2.1', 'nano-banana-2', 'nano-banana-pro', 'gpt-image-2.6', 'gpt-image-2.5', 'gpt-image-2']);
    expect(VIDEO_MODEL_KEYS).toHaveLength(17);
    expect(VIDEO_MODEL_KEYS.slice(0, 10)).toEqual(['happywan', 'happywan-prime', 'wan-3.0', 'wan-3.0-prime', 'seedance-2.6', 'seedance-2.6-flash', 'seedance-2.5', 'seedance-2.5-turbo', 'seedance-2.5-flash', 'seedance-2.5-flash-turbo']);
  });

  it('names the endpoints each model runs on', () => {
    expect(IMAGE_MODELS['seedream-5-5'].generate).toBe('bytedance/seedream-v5.5');
    expect(IMAGE_MODELS['seedream-5-5'].edit).toBe('bytedance/seedream-v5.5/edit');
    expect(IMAGE_MODELS['seedream-5-pro'].generate).toBe('bytedance/seedream-v5.0-pro');
    expect(IMAGE_MODELS['seedream-5-pro'].edit).toBe('bytedance/seedream-v5.0-pro/edit');
    expect(IMAGE_MODELS['gpt-image-2.6'].generate).toBe('openai/gpt-image-2.6-sunburst/text-to-image');
    expect(IMAGE_MODELS['gpt-image-2.6'].edit).toBe('openai/gpt-image-2.6-sunburst/edit');
    expect(IMAGE_MODELS['gpt-image-2.5'].generate).toBe('openai/gpt-image-2.5-sunburst/text-to-image');
    expect(videoEndpoints(VIDEO_MODELS['seedance-2.5-turbo'])).toEqual({
      text: 'bytedance/seedance-2.5/text-to-video-turbo',
      image: 'bytedance/seedance-2.5/image-to-video-turbo',
      reference: 'bytedance/seedance-2.5/reference-to-video-turbo',
      edit: 'bytedance/seedance-2.5/video-edit-turbo',
    });
    expect(videoEndpoints(VIDEO_MODELS['seedance-2.5-flash'])).toEqual({
      text: 'bytedance/seedance-2.5-flash/text-to-video',
      image: 'bytedance/seedance-2.5-flash/image-to-video',
      reference: 'bytedance/seedance-2.5-flash/reference-to-video',
      edit: 'bytedance/seedance-2.5-flash/video-edit',
      extend: 'bytedance/seedance-2.5-flash/video-extend',
    });
    // Flash extends; its turbo tier has no extend endpoint and is the -turbo suffix on the same prefix, at 720p / 1080p.
    expect(videoEndpoints(VIDEO_MODELS['seedance-2.5-flash-turbo'])).toEqual({
      text: 'bytedance/seedance-2.5-flash/text-to-video-turbo',
      image: 'bytedance/seedance-2.5-flash/image-to-video-turbo',
      reference: 'bytedance/seedance-2.5-flash/reference-to-video-turbo',
      edit: 'bytedance/seedance-2.5-flash/video-edit-turbo',
    });
    expect(videoEndpoints(VIDEO_MODELS['seedance-2.6-flash'])).toEqual({
      text: 'bytedance/seedance-2.6-flash/text-to-video',
      image: 'bytedance/seedance-2.6-flash/image-to-video',
      reference: 'bytedance/seedance-2.6-flash/reference-to-video',
      edit: 'bytedance/seedance-2.6-flash/video-edit',
      extend: 'bytedance/seedance-2.6-flash/video-extend',
    });
    expect(VIDEO_MODELS['seedance-2.6'].resolutions).toEqual(['720p', '1080p', '4k']);
    expect(VIDEO_MODELS['seedance-2.6-flash'].resolutions).toEqual(['480p', '720p', '1080p']);
    expect(VIDEO_MODELS['seedance-2.5-flash'].resolutions).toEqual(['480p', '720p', '1080p', '4k']);
    expect(VIDEO_MODELS['seedance-2.5-flash-turbo'].resolutions).toEqual(['720p', '1080p']);
    expect(videoEndpoints(VIDEO_MODELS['minimax-h3']).reference).toBe('wavespeed-ai/minimax-h3/reference-to-video');
    expect(videoEndpoints(VIDEO_MODELS['seedance-2.0']).reference).toBe('bytedance/seedance-2.0/reference-to-video');
  });
});
