import { beforeEach, describe, expect, it } from 'vitest';
import { SemanticAxisProjector, type EmbeddingProvider } from '../../src/core/semantic/magic-axes';
import { SemanticParser } from '../../src/core/semantic/semantic-parser';
import { createCoreSpellEngine } from '../../src/core/spell-engine/create-engine';
import type { SpellEngine } from '../../src/core/spell-engine/spell-engine';

describe('Sub-Phase 2.5A — Open-Vocabulary Semantic Parser & Embedding Projector', () => {
  let parser: SemanticParser;
  let engine: SpellEngine;

  beforeEach(() => {
    parser = new SemanticParser();
    engine = createCoreSpellEngine();
  });

  it('preserves spoken element order (fire water !== water fire) and deduplicates synonyms', () => {
    const fw = parser.parse('fire water');
    const wf = parser.parse('water fire');
    expect(fw.elements).toEqual(['FIRE', 'WATER']);
    expect(wf.elements).toEqual(['WATER', 'FIRE']);

    const dedup = parser.parse('spin and twirl and rotate');
    expect(dedup.modifiers).toHaveLength(1);
    expect(dedup.modifiers[0]?.id).toBe('ROTATE');
  });

  it('generalizes expressive non-modifier words via the 16-axis concept engine (vampiric, boomerang, levitating)', () => {
    const parsed = parser.parse('vampiric boomerang levitating fire');
    expect(parsed.elements).toEqual(['FIRE']);
    expect(parsed.axisDeltas.vitalityShift).toBeLessThan(-0.5);
    expect(parsed.axisDeltas.bounciness).toBeGreaterThan(0.5);
    expect(parsed.axisDeltas.liftForce).toBeGreaterThan(0.5);

    const bp = engine.compile(parsed.toSpellIntent());
    expect(bp.vitalityMode).toBe('DRAIN');
    expect(bp.stats.bounceCount).toBeGreaterThan(0);
    expect(bp.stats.liftImpulse).toBeGreaterThan(0);
  });

  it('supports fusion shortcut words like overgrowth -> EARTH + LIGHT', () => {
    const parsed = parser.parse('giant overgrowth');
    expect(parsed.elements).toEqual(['EARTH', 'LIGHT']);
    const bp = engine.compile(parsed.toSpellIntent());
    expect(bp.displayName).toContain('Overgrowth Ring');
    expect(bp.archetype).toBe('RING_AOE');
  });

  it('projects unseen words onto the 16 Magic Axes via pluggable Tier-2 EmbeddingProvider (Model2Vec)', async () => {
    // Mock deterministic unit-vector embeddings representing a Model2Vec worker
    const mockProvider: EmbeddingProvider = {
      async embed(text: string): Promise<Float32Array> {
        const t = text.toLowerCase();
        // [scalePos, speedPos, vitalityNeg/Drain, mobilityPos]
        if (t.includes('giant')) return new Float32Array([1, 0, 0, 0]);
        if (t.includes('tiny')) return new Float32Array([-1, 0, 0, 0]);
        if (t.includes('drain') || t.includes('vampire')) return new Float32Array([0, 0, -1, 0]);
        if (t.includes('heal') || t.includes('restore')) return new Float32Array([0, 0, 1, 0]);
        if (t.includes('bloodthirsty')) return new Float32Array([0.4, 0, -0.9, 0]);
        return new Float32Array([0, 0, 0, 0]);
      },
    };

    const projector = new SemanticAxisProjector(mockProvider);
    const deltas = await projector.projectWord('bloodthirsty');
    expect(deltas.vitalityShift).toBeLessThan(-0.5);
    expect(deltas.scale).toBeGreaterThan(0.2);
  });
});
