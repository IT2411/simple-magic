import { beforeEach, describe, expect, it } from 'vitest';
import { CORE_ELEMENTS, registerCoreElements } from '../../src/content/elements';
import { CORE_FUSIONS, registerCoreFusions } from '../../src/content/fusions';
import { blendElements, blendHexColors } from '../../src/core/registries/element-blender';
import { ElementRegistry } from '../../src/core/registries/element-registry';
import { FusionRegistry } from '../../src/core/registries/fusion-registry';
import type { ElementDefinition } from '../../src/core/types';

describe('Sub-Phase 1.2 — Element & Fusion Registries', () => {
  let elementRegistry: ElementRegistry;
  let fusionRegistry: FusionRegistry;

  beforeEach(() => {
    elementRegistry = new ElementRegistry();
    fusionRegistry = new FusionRegistry();
    registerCoreElements(elementRegistry);
    registerCoreFusions(fusionRegistry);
  });

  it('registers all 8 core elements with unique IDs and unique keyboard defaults', () => {
    const elements = elementRegistry.list();
    expect(elements).toHaveLength(8);

    const ids = new Set(elements.map((e) => e.id));
    const keys = new Set(elements.map((e) => e.defaultKey.toUpperCase()));
    expect(ids.size).toBe(8);
    expect(keys.size).toBe(8);
  });

  it('resolves keyboard default mappings accurately', () => {
    expect(elementRegistry.getByKey('q')?.id).toBe('SUN');
    expect(elementRegistry.getByKey('W')?.id).toBe('FIRE');
    expect(elementRegistry.getByKey('e')?.id).toBe('ICE');
    expect(elementRegistry.getByKey('r')?.id).toBe('WIND');
    expect(elementRegistry.getByKey('t')?.id).toBe('STORM');
    expect(elementRegistry.getByKey('y')?.id).toBe('VOID');
    expect(elementRegistry.getByKey('u')?.id).toBe('LIFE');
    expect(elementRegistry.getByKey('i')?.id).toBe('EARTH');
  });

  it('matches the SRS element inversion table exactly', () => {
    const expected: Record<string, string> = {
      SUN: 'VOID',
      FIRE: 'ICE',
      ICE: 'FIRE',
      WIND: 'EARTH',
      STORM: 'LIFE',
      LIFE: 'VOID',
      EARTH: 'WIND',
      VOID: 'SUN',
    };

    for (const [source, inverted] of Object.entries(expected)) {
      expect(elementRegistry.resolveInversion(source).id).toBe(inverted);
    }
  });

  it('rejects duplicate element registration to prevent silent overwrites', () => {
    const fire = elementRegistry.getOrThrow('FIRE');
    expect(() => elementRegistry.register(fire)).toThrow(/already registered/i);
  });

  it('allows registering future custom elements without touching core code', () => {
    const water: ElementDefinition = {
      id: 'WATER',
      displayName: 'Water',
      domain: 'Fluid currents and tides',
      defaultKey: 'O',
      invertTo: 'FIRE',
      defaultShape: 'GUST',
      tags: ['WET', 'CONDUCTIVE'],
      baseStats: {
        speed: 30,
        radius: 0.7,
        mass: 1.2,
        damage: 16,
        lifetime: 4.0,
        gravityScale: 0.35,
        forceImpulse: 20,
      },
      vfx: {
        primaryColor: '#29B6F6',
        secondaryColor: '#0277BD',
        coreColor: '#E1F5FE',
        emissiveIntensity: 1.2,
        shaderPreset: 'water_flow',
        particlePreset: 'droplets',
        distortionStrength: 0.2,
      },
      audio: {
        baseFrequencyHz: 260,
        waveform: 'sine',
        filterCutoffHz: 1500,
        attackMs: 30,
        decayMs: 400,
      },
    };

    elementRegistry.register(water);
    expect(elementRegistry.has('WATER')).toBe(true);
    expect(elementRegistry.resolveInversion('WATER').id).toBe('FIRE');
  });

  it('matches named fusions regardless of element order', () => {
    expect(fusionRegistry.list()).toHaveLength(CORE_FUSIONS.length);

    const fireIce = fusionRegistry.find('FIRE', 'ICE');
    const iceFire = fusionRegistry.find('ICE', 'FIRE');
    expect(fireIce?.id).toBe('THERMAL_SHOCK');
    expect(iceFire?.id).toBe('THERMAL_SHOCK');

    const earthFire = fusionRegistry.find('EARTH', 'FIRE');
    expect(earthFire?.id).toBe('MAGMA');
  });

  it('blends hex colors deterministically', () => {
    expect(blendHexColors('#FF0000', '#0000FF', 0.5)).toBe('#800080');
    expect(blendHexColors('#000000', '#FFFFFF', 0.5)).toBe('#808080');
  });

  it('dynamically fuses all 28 unique pairs of the 8 core elements cleanly', () => {
    let pairCount = 0;

    for (let i = 0; i < CORE_ELEMENTS.length; i++) {
      for (let j = i + 1; j < CORE_ELEMENTS.length; j++) {
        const primary = CORE_ELEMENTS[i];
        const secondary = CORE_ELEMENTS[j];
        if (!primary || !secondary) continue;

        const fusion = fusionRegistry.find(primary.id, secondary.id);
        const blended = blendElements(primary, secondary, fusion);

        expect(blended.displayName.length).toBeGreaterThan(0);
        expect(Number.isFinite(blended.stats.speed)).toBe(true);
        expect(blended.stats.speed).toBeGreaterThan(0);
        expect(blended.stats.radius).toBeGreaterThan(0);
        expect(blended.vfx.primaryColor).toMatch(/^#[0-9A-F]{6}$/);
        expect(blended.vfx.coreColor).toMatch(/^#[0-9A-F]{6}$/);

        // All primary & secondary tags must be preserved without duplicates
        for (const tag of primary.tags) {
          expect(blended.tags).toContain(tag);
        }
        for (const tag of secondary.tags) {
          expect(blended.tags).toContain(tag);
        }
        expect(new Set(blended.tags).size).toBe(blended.tags.length);

        pairCount++;
      }
    }

    expect(pairCount).toBe(28);
  });
});
