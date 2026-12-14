import type { ElementId, ModifierId } from '../types';

export interface ElementLexiconEntry {
  readonly words: readonly string[];
  readonly phrases?: readonly string[];
}

export interface ModifierLexiconEntry {
  readonly words: readonly string[];
  readonly phrases?: readonly string[];
  readonly intensityBoosters?: Readonly<Record<string, number>>;
}

export interface SemanticLexicon {
  readonly locale: string;
  readonly elements: Readonly<Record<ElementId, ElementLexiconEntry>>;
  readonly fusionShortcuts: Readonly<Record<string, readonly ElementId[]>>;
  readonly modifiers: Readonly<Record<ModifierId, ModifierLexiconEntry>>;
  readonly globalIntensifiers: Readonly<Record<string, number>>;
  readonly castTriggers: readonly string[];
  readonly stopWords: readonly string[];
}
