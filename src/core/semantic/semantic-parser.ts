import defaultEnglishLexicon from '../../content/lexicons/en.json';
import type {
  CanonicalModifierInstance,
  ElementId,
  InputMode,
  MagicAxisVector,
  ModifierId,
  RawSpellIntent,
} from '../types';
import type { SemanticLexicon } from './lexicon-types';
import {
  createZeroAxisVector,
  mergeAxisDeltas,
  OPEN_CONCEPT_AXES,
} from './magic-axes';
import { getCandidateLemmas, normalizeText, tokenize } from './text-normalizer';

export interface MatchedSemanticToken {
  readonly rawText: string;
  readonly kind: 'ELEMENT' | 'FUSION' | 'MODIFIER' | 'CONCEPT_AXIS' | 'TRIGGER';
  readonly canonicalId: string;
  readonly intensity?: number;
}

export interface SemanticParseResult {
  readonly normalizedText: string;
  readonly elements: readonly ElementId[];
  readonly modifiers: readonly CanonicalModifierInstance[];
  readonly axisDeltas: Readonly<MagicAxisVector>;
  readonly matchedTokens: readonly MatchedSemanticToken[];
  readonly unrecognizedTokens: readonly string[];
  readonly hasCastTrigger: boolean;
  toSpellIntent(options?: {
    fallbackElements?: readonly ElementId[];
    extraModifiers?: readonly CanonicalModifierInstance[];
    extraAxisDeltas?: Partial<MagicAxisVector>;
    sourceMode?: InputMode;
    seed?: number;
  }): RawSpellIntent;
}

interface PhraseRule {
  readonly tokens: readonly string[];
  readonly kind: 'ELEMENT' | 'MODIFIER';
  readonly canonicalId: string;
}

interface ModifierLookupEntry {
  readonly id: ModifierId;
  readonly intensity: number;
}

const MAX_INTENSITY = 2.0;

export class SemanticParser {
  private readonly elementWordMap = new Map<string, ElementId>();
  private readonly fusionShortcutMap = new Map<string, readonly [ElementId, ElementId]>();
  private readonly modifierWordMap = new Map<string, ModifierLookupEntry>();
  private readonly conceptAxisMap = new Map<string, Partial<MagicAxisVector>>();
  private readonly phraseRules: PhraseRule[] = [];
  private readonly globalIntensifiers = new Map<string, number>();
  private readonly castTriggers = new Set<string>();
  private readonly stopWords = new Set<string>();

  public constructor(lexicon: SemanticLexicon = defaultEnglishLexicon) {
    for (const [concept, deltas] of Object.entries(OPEN_CONCEPT_AXES)) {
      this.conceptAxisMap.set(normalizeText(concept), deltas);
    }
    this.loadLexicon(lexicon);
  }

  public loadLexicon(lexicon: SemanticLexicon): void {
    for (const [elementId, entry] of Object.entries(lexicon.elements)) {
      const normalizedId = elementId.toUpperCase();
      this.elementWordMap.set(normalizedId.toLowerCase(), normalizedId);

      for (const word of entry.words) {
        this.elementWordMap.set(normalizeText(word), normalizedId);
      }
      for (const phrase of entry.phrases ?? []) {
        const phraseTokens = tokenize(normalizeText(phrase));
        if (phraseTokens.length >= 2) {
          this.phraseRules.push({
            tokens: phraseTokens,
            kind: 'ELEMENT',
            canonicalId: normalizedId,
          });
        }
      }
    }

    for (const [word, pair] of Object.entries(lexicon.fusionShortcuts)) {
      const first = pair[0];
      const second = pair[1];
      if (first && second) {
        this.fusionShortcutMap.set(normalizeText(word), [
          first.toUpperCase(),
          second.toUpperCase(),
        ]);
      }
    }

    for (const [modifierId, entry] of Object.entries(lexicon.modifiers)) {
      const normalizedId = modifierId.toUpperCase();
      this.modifierWordMap.set(normalizedId.toLowerCase(), { id: normalizedId, intensity: 1.0 });

      for (const word of entry.words) {
        this.modifierWordMap.set(normalizeText(word), { id: normalizedId, intensity: 1.0 });
      }
      for (const [boosterWord, boostIntensity] of Object.entries(entry.intensityBoosters ?? {})) {
        this.modifierWordMap.set(normalizeText(boosterWord), {
          id: normalizedId,
          intensity: boostIntensity,
        });
      }
      for (const phrase of entry.phrases ?? []) {
        const phraseTokens = tokenize(normalizeText(phrase));
        if (phraseTokens.length >= 2) {
          this.phraseRules.push({
            tokens: phraseTokens,
            kind: 'MODIFIER',
            canonicalId: normalizedId,
          });
        }
      }
    }

    this.phraseRules.sort((a, b) => b.tokens.length - a.tokens.length);

    for (const [word, boost] of Object.entries(lexicon.globalIntensifiers)) {
      this.globalIntensifiers.set(normalizeText(word), boost);
    }
    for (const trigger of lexicon.castTriggers) {
      this.castTriggers.add(normalizeText(trigger));
    }
    for (const stop of lexicon.stopWords) {
      this.stopWords.add(normalizeText(stop));
    }
  }

  public addElementSynonym(elementId: ElementId, synonym: string): void {
    this.elementWordMap.set(normalizeText(synonym), elementId.toUpperCase());
  }

  public addModifierSynonym(modifierId: ModifierId, synonym: string, intensity = 1.0): void {
    this.modifierWordMap.set(normalizeText(synonym), {
      id: modifierId.toUpperCase(),
      intensity,
    });
  }

  /**
   * Registers any generalized word (from user mods or Tier-2 Model2Vec projection)
   * directly into the continuous 16-axis semantic space.
   */
  public addConceptAxes(word: string, deltas: Partial<MagicAxisVector>): void {
    this.conceptAxisMap.set(normalizeText(word), deltas);
  }

  public parse(rawInput: string): SemanticParseResult {
    const normalizedText = normalizeText(rawInput);
    const tokens = tokenize(normalizedText);

    const elements: ElementId[] = [];
    const modifierMap = new Map<string, CanonicalModifierInstance>();
    let axisDeltas = createZeroAxisVector();
    const matchedTokens: MatchedSemanticToken[] = [];
    const unrecognizedTokens: string[] = [];

    let hasCastTrigger = false;
    let pendingIntensityBoost = 0;

    // Preserve exact order & allow intentional X + X (e.g. "fire fire") up to 2 elements
    const addElement = (id: ElementId): void => {
      if (elements.length >= 2) return;
      elements.push(id);
    };

    const addModifier = (id: ModifierId, baseIntensity: number): number => {
      const finalIntensity = Math.min(
        MAX_INTENSITY,
        Math.round((baseIntensity + pendingIntensityBoost) * 100) / 100
      );
      pendingIntensityBoost = 0;

      const existing = modifierMap.get(id);
      if (!existing || finalIntensity > existing.intensity) {
        modifierMap.set(id, { id, intensity: finalIntensity });
      }
      return finalIntensity;
    };

    let idx = 0;
    while (idx < tokens.length) {
      const phraseMatch = this.matchPhraseAt(tokens, idx);
      if (phraseMatch) {
        const rawText = tokens.slice(idx, idx + phraseMatch.tokens.length).join(' ');
        if (phraseMatch.kind === 'ELEMENT') {
          addElement(phraseMatch.canonicalId);
          matchedTokens.push({ rawText, kind: 'ELEMENT', canonicalId: phraseMatch.canonicalId });
        } else {
          const appliedIntensity = addModifier(phraseMatch.canonicalId, 1.0);
          matchedTokens.push({
            rawText,
            kind: 'MODIFIER',
            canonicalId: phraseMatch.canonicalId,
            intensity: appliedIntensity,
          });
        }
        idx += phraseMatch.tokens.length;
        continue;
      }

      const token = tokens[idx];
      if (!token) {
        idx += 1;
        continue;
      }

      const globalBoost = this.globalIntensifiers.get(token);
      if (globalBoost !== undefined) {
        pendingIntensityBoost = Math.min(0.8, pendingIntensityBoost + globalBoost);
        idx += 1;
        continue;
      }

      if (this.castTriggers.has(token)) {
        hasCastTrigger = true;
        matchedTokens.push({ rawText: token, kind: 'TRIGGER', canonicalId: token.toUpperCase() });
        idx += 1;
        continue;
      }

      const candidates = getCandidateLemmas(token);

      const fusionHit = this.findFusionShortcut(candidates);
      if (fusionHit) {
        addElement(fusionHit[0]);
        addElement(fusionHit[1]);
        matchedTokens.push({
          rawText: token,
          kind: 'FUSION',
          canonicalId: `${fusionHit[0]}>${fusionHit[1]}`,
        });
        idx += 1;
        continue;
      }

      const elementHit = this.findElementWord(candidates);
      if (elementHit) {
        addElement(elementHit);
        matchedTokens.push({ rawText: token, kind: 'ELEMENT', canonicalId: elementHit });
        idx += 1;
        continue;
      }

      const modifierHit = this.findModifierWord(candidates);
      if (modifierHit) {
        const appliedIntensity = addModifier(modifierHit.id, modifierHit.intensity);
        matchedTokens.push({
          rawText: token,
          kind: 'MODIFIER',
          canonicalId: modifierHit.id,
          intensity: appliedIntensity,
        });
        idx += 1;
        continue;
      }

      // Open-vocabulary 16-axis concept lookup (generalizes words beyond the 14 modifiers!)
      const conceptHit = this.findConceptAxes(candidates);
      if (conceptHit) {
        const scaleMult = 1 + pendingIntensityBoost;
        pendingIntensityBoost = 0;
        const scaled: Partial<MagicAxisVector> = {};
        for (const [k, v] of Object.entries(conceptHit) as [keyof MagicAxisVector, number][]) {
          scaled[k] = v * scaleMult;
        }
        axisDeltas = mergeAxisDeltas(axisDeltas, scaled);
        matchedTokens.push({
          rawText: token,
          kind: 'CONCEPT_AXIS',
          canonicalId: token.toUpperCase(),
        });
        idx += 1;
        continue;
      }

      if (!this.stopWords.has(token)) {
        unrecognizedTokens.push(token);
      }
      pendingIntensityBoost = 0;
      idx += 1;
    }

    const modifiers = Array.from(modifierMap.values());

    return {
      normalizedText,
      elements,
      modifiers,
      axisDeltas,
      matchedTokens,
      unrecognizedTokens,
      hasCastTrigger,
      toSpellIntent(options = {}): RawSpellIntent {
        const mergedElements =
          elements.length > 0 ? elements : (options.fallbackElements ?? []);
        const mergedModifiers = [...(options.extraModifiers ?? []), ...modifiers];
        const mergedAxes = mergeAxisDeltas(axisDeltas, options.extraAxisDeltas);
        return {
          elements: mergedElements,
          modifiers: mergedModifiers,
          axisDeltas: mergedAxes,
          sourceMode: options.sourceMode ?? 'INCANTATION',
          rawInput,
          seed: options.seed,
        };
      },
    };
  }

  private matchPhraseAt(tokens: readonly string[], startIndex: number): PhraseRule | undefined {
    for (const rule of this.phraseRules) {
      if (startIndex + rule.tokens.length > tokens.length) continue;
      let allMatch = true;
      for (let i = 0; i < rule.tokens.length; i++) {
        const expected = rule.tokens[i];
        const actual = tokens[startIndex + i];
        if (!expected || !actual || !getCandidateLemmas(actual).includes(expected)) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) return rule;
    }
    return undefined;
  }

  private findFusionShortcut(candidates: readonly string[]): readonly [ElementId, ElementId] | undefined {
    for (const c of candidates) {
      const hit = this.fusionShortcutMap.get(c);
      if (hit) return hit;
    }
    return undefined;
  }

  private findElementWord(candidates: readonly string[]): ElementId | undefined {
    for (const c of candidates) {
      const hit = this.elementWordMap.get(c);
      if (hit) return hit;
    }
    return undefined;
  }

  private findModifierWord(candidates: readonly string[]): ModifierLookupEntry | undefined {
    for (const c of candidates) {
      const hit = this.modifierWordMap.get(c);
      if (hit) return hit;
    }
    return undefined;
  }

  private findConceptAxes(candidates: readonly string[]): Partial<MagicAxisVector> | undefined {
    for (const c of candidates) {
      const hit = this.conceptAxisMap.get(c);
      if (hit) return hit;
    }
    return undefined;
  }
}
