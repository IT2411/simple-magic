import defaultEnglishLexicon from '../../content/lexicons/en.json';
import type {
  CanonicalModifierInstance,
  ElementId,
  InputMode,
  ModifierId,
  RawSpellIntent,
} from '../types';
import type { SemanticLexicon } from './lexicon-types';
import { getCandidateLemmas, normalizeText, tokenize } from './text-normalizer';

export interface MatchedSemanticToken {
  readonly rawText: string;
  readonly kind: 'ELEMENT' | 'FUSION' | 'MODIFIER' | 'TRIGGER';
  readonly canonicalId: string;
  readonly intensity?: number;
}

export interface SemanticParseResult {
  readonly normalizedText: string;
  readonly elements: readonly ElementId[];
  readonly modifiers: readonly CanonicalModifierInstance[];
  readonly matchedTokens: readonly MatchedSemanticToken[];
  readonly unrecognizedTokens: readonly string[];
  readonly hasCastTrigger: boolean;
  toSpellIntent(options?: {
    fallbackElements?: readonly ElementId[];
    extraModifiers?: readonly CanonicalModifierInstance[];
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
  private readonly phraseRules: PhraseRule[] = [];
  private readonly globalIntensifiers = new Map<string, number>();
  private readonly castTriggers = new Set<string>();
  private readonly stopWords = new Set<string>();

  public constructor(lexicon: SemanticLexicon = defaultEnglishLexicon) {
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
      this.modifierWordMap.set(normalizedId.toLowerCase(), {
        id: normalizedId,
        intensity: 1.0,
      });

      for (const word of entry.words) {
        this.modifierWordMap.set(normalizeText(word), {
          id: normalizedId,
          intensity: 1.0,
        });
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

    // Match longest multi-word phrases first for deterministic precedence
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

  /**
   * Runtime extensibility hooks: add new synonyms without changing core code.
   */
  public addElementSynonym(elementId: ElementId, synonym: string): void {
    this.elementWordMap.set(normalizeText(synonym), elementId.toUpperCase());
  }

  public addModifierSynonym(modifierId: ModifierId, synonym: string, intensity = 1.0): void {
    this.modifierWordMap.set(normalizeText(synonym), {
      id: modifierId.toUpperCase(),
      intensity,
    });
  }

  public parse(rawInput: string): SemanticParseResult {
    const normalizedText = normalizeText(rawInput);
    const tokens = tokenize(normalizedText);

    const elements: ElementId[] = [];
    const seenElements = new Set<string>();
    const modifierMap = new Map<string, CanonicalModifierInstance>();
    const matchedTokens: MatchedSemanticToken[] = [];
    const unrecognizedTokens: string[] = [];

    let hasCastTrigger = false;
    let pendingIntensityBoost = 0;

    const addElement = (id: ElementId): void => {
      if (seenElements.has(id) || elements.length >= 2) return;
      seenElements.add(id);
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
      // 1. Check multi-word phrase rules first
      const phraseMatch = this.matchPhraseAt(tokens, idx);
      if (phraseMatch) {
        const rawText = tokens.slice(idx, idx + phraseMatch.tokens.length).join(' ');
        if (phraseMatch.kind === 'ELEMENT') {
          addElement(phraseMatch.canonicalId);
          matchedTokens.push({
            rawText,
            kind: 'ELEMENT',
            canonicalId: phraseMatch.canonicalId,
          });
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

      // 2. Check global prefix intensifiers (e.g., "super", "very", "mega")
      const globalBoost = this.globalIntensifiers.get(token);
      if (globalBoost !== undefined) {
        pendingIntensityBoost = Math.min(0.8, pendingIntensityBoost + globalBoost);
        idx += 1;
        continue;
      }

      // 3. Check cast triggers (e.g., "cast", "unleash", "strike")
      if (this.castTriggers.has(token)) {
        hasCastTrigger = true;
        matchedTokens.push({ rawText: token, kind: 'TRIGGER', canonicalId: token.toUpperCase() });
        idx += 1;
        continue;
      }

      const candidates = getCandidateLemmas(token);

      // 4. Check dual-element fusion shortcuts (e.g., "magma", "lava", "blizzard")
      const fusionHit = this.findFusionShortcut(candidates);
      if (fusionHit) {
        addElement(fusionHit[0]);
        addElement(fusionHit[1]);
        matchedTokens.push({
          rawText: token,
          kind: 'FUSION',
          canonicalId: `${fusionHit[0]}+${fusionHit[1]}`,
        });
        idx += 1;
        continue;
      }

      // 5. Check element & modifier word dictionaries (supporting compound matches cleanly)
      const elementHit = this.findElementWord(candidates);
      const modifierHit = this.findModifierWord(candidates);

      if (elementHit) {
        addElement(elementHit);
        matchedTokens.push({ rawText: token, kind: 'ELEMENT', canonicalId: elementHit });
        idx += 1;
        continue;
      }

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

      // 6. Ignore grammar filler / stop words; record genuinely unknown words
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
      matchedTokens,
      unrecognizedTokens,
      hasCastTrigger,
      toSpellIntent(options = {}): RawSpellIntent {
        const mergedElements =
          elements.length > 0 ? elements : (options.fallbackElements ?? []);
        const mergedModifiers = [
          ...(options.extraModifiers ?? []),
          ...modifiers,
        ];
        return {
          elements: mergedElements,
          modifiers: mergedModifiers,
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
        if (!expected || !actual) {
          allMatch = false;
          break;
        }
        const lemmas = getCandidateLemmas(actual);
        if (!lemmas.includes(expected)) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) {
        return rule;
      }
    }
    return undefined;
  }

  private findFusionShortcut(
    candidates: readonly string[]
  ): readonly [ElementId, ElementId] | undefined {
    for (const candidate of candidates) {
      const hit = this.fusionShortcutMap.get(candidate);
      if (hit) return hit;
    }
    return undefined;
  }

  private findElementWord(candidates: readonly string[]): ElementId | undefined {
    for (const candidate of candidates) {
      const hit = this.elementWordMap.get(candidate);
      if (hit) return hit;
    }
    return undefined;
  }

  private findModifierWord(candidates: readonly string[]): ModifierLookupEntry | undefined {
    for (const candidate of candidates) {
      const hit = this.modifierWordMap.get(candidate);
      if (hit) return hit;
    }
    return undefined;
  }
}
