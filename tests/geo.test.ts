import { roundedBoxGeometry } from '../miniprogram/src/render/geo';

describe('roundedBoxGeometry', () => {
  test('keeps V3 paper-thin case walls finite when requested bevel is larger than wall half-width', () => {
    const geo = roundedBoxGeometry(.014, .78, .205, .005);
    geo.computeBoundingBox();
    const box = geo.boundingBox;
    expect(box).not.toBeNull();
    if (!box) return;
    for (const value of [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]) {
      expect(Number.isFinite(value)).toBe(true);
    }
    expect(box.max.x - box.min.x).toBeGreaterThan(0);
    expect(box.max.y - box.min.y).toBeGreaterThan(0);
    expect(box.max.z - box.min.z).toBeGreaterThan(0);
  });
});
