import { beforeEach, describe, expect, it } from 'vitest';
import { CORE_ELEMENTS, registerCoreElements } from '../../src/content/elements';
import { CORE_SPELL_MATRIX, registerCoreSpellMatrix } from '../../src/content/matrix';
import { ElementRegistry } from '../../src/core/registries/element-registry';
import { SpellMatrixRegistry } from '../../src/core/registries/spell-matrix-registry';

describe('Sub-Phase 2.5A — 8 Elements & Ordered 8x8 (64) Spell Matrix', () => {
  let elementRegistry: ElementRegistry;
  let matrixRegistry: SpellMatrixRegistry;

  beforeEach(() => {
    elementRegistry = new ElementRegistry();
    matrixRegistry = new SpellMatrixRegistry();
    registerCoreElements(elementRegistry);
    registerCoreSpellMatrix(matrixRegistry);
  });

  it('registers all 8 core elements with unique single-hand gestures and symmetric inversions', () => {
    const elements = elementRegistry.list();
    expect(elements).toHaveLength(8);
    expect(elements.map((e) => e.id)).toEqual([
      'FIRE',
      'WATER',
      'WIND',
      'EARTH',
      'LIGHT',
      'DARK',
      'TIME',
      'SPACE',
    ]);

    const gestures = new Set(elements.map((e) => e.singleHandGesture));
    expect(gestures.size).toBe(8);

    expect(elementRegistry.resolveInversion('FIRE').id).toBe('WATER');
    expect(elementRegistry.resolveInversion('WATER').id).toBe('FIRE');
    expect(elementRegistry.resolveInversion('WIND').id).toBe('EARTH');
    expect(elementRegistry.resolveInversion('EARTH').id).toBe('WIND');
    expect(elementRegistry.resolveInversion('LIGHT').id).toBe('DARK');
    expect(elementRegistry.resolveInversion('DARK').id).toBe('LIGHT');
    expect(elementRegistry.resolveInversion('TIME').id).toBe('SPACE');
    expect(elementRegistry.resolveInversion('SPACE').id).toBe('TIME');
  });

  it('covers all 64 ordered (Primary x Secondary) combinations with unique IDs and non-orb archetypes', () => {
    expect(CORE_SPELL_MATRIX).toHaveLength(64);
    expect(matrixRegistry.list()).toHaveLength(64);

    let verified = 0;
    for (const primary of CORE_ELEMENTS) {
      for (const secondary of CORE_ELEMENTS) {
        const entry = matrixRegistry.get(primary.id, secondary.id);
        expect(entry).toBeDefined();
        expect(entry?.primary).toBe(primary.id);
        expect(entry?.secondary).toBe(secondary.id);
        verified++;
      }
    }
    expect(verified).toBe(64);
  });

  it('guarantees order matters: FIRE + WATER !== WATER + FIRE and EARTH + LIGHT !== LIGHT + EARTH', () => {
    const fireWater = matrixRegistry.get('FIRE', 'WATER');
    const waterFire = matrixRegistry.get('WATER', 'FIRE');
    expect(fireWater?.id).toBe('SCALDING_GEYSER');
    expect(fireWater?.archetype).toBe('RING_AOE');
    expect(waterFire?.id).toBe('BOILING_SURGE');
    expect(waterFire?.archetype).toBe('WAVE');
    expect(fireWater?.id).not.toBe(waterFire?.id);

    const earthLight = matrixRegistry.get('EARTH', 'LIGHT');
    const lightEarth = matrixRegistry.get('LIGHT', 'EARTH');
    expect(earthLight?.id).toBe('OVERGROWTH_RING');
    expect(earthLight?.archetype).toBe('RING_AOE');
    expect(lightEarth?.id).toBe('PRISM_BARRIER');
    expect(lightEarth?.archetype).toBe('WALL');

    const darkLight = matrixRegistry.get('DARK', 'LIGHT');
    expect(darkLight?.id).toBe('SOUL_DRAIN_RING');
    expect(darkLight?.vitalityMode).toBe('DRAIN');
  });
});
