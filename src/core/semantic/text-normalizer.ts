/**
 * Normalizes spoken or typed text into clean lowercase space-separated tokens.
 */
export function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(normalized: string): string[] {
  if (!normalized) return [];
  return normalized.split(' ').filter((token) => token.length > 0);
}

/**
 * Generates ordered deterministic candidate lemmas for English inflections
 * (e.g., "spins" -> "spin", "spinning" -> "spin", "chases" -> "chase",
 * "piercing" -> "pierce", "slowly" -> "slow", "multiplying" -> "multiply").
 */
export function getCandidateLemmas(token: string): string[] {
  const candidates = new Set<string>([token]);

  if (token.length <= 3) {
    return Array.from(candidates);
  }

  // Plural / 3rd-person singular (-ies, -es, -s)
  if (token.endsWith('ies') && token.length > 4) {
    candidates.add(`${token.slice(0, -3)}y`);
  }
  if (token.endsWith('es') && token.length > 4) {
    candidates.add(token.slice(0, -2));
    candidates.add(token.slice(0, -1));
  } else if (token.endsWith('s') && !token.endsWith('ss')) {
    candidates.add(token.slice(0, -1));
  }

  // Gerund / present participle (-ing)
  if (token.endsWith('ing') && token.length > 5) {
    const stem = token.slice(0, -3);
    candidates.add(stem);
    candidates.add(`${stem}e`);
    // Double consonant reduction (e.g. spinning -> spinn -> spin)
    if (stem.length >= 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
      candidates.add(stem.slice(0, -1));
    }
  }

  // Past tense (-ied, -ed)
  if (token.endsWith('ied') && token.length > 4) {
    candidates.add(`${token.slice(0, -3)}y`);
  } else if (token.endsWith('ed') && token.length > 4) {
    const stem = token.slice(0, -2);
    candidates.add(stem);
    candidates.add(`${stem}e`);
    if (stem.length >= 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
      candidates.add(stem.slice(0, -1));
    }
  }

  // Adverbs (-ly)
  if (token.endsWith('ly') && token.length > 4) {
    candidates.add(token.slice(0, -2));
  }

  // Comparatives (-er)
  if (token.endsWith('er') && token.length > 4) {
    const stem = token.slice(0, -2);
    candidates.add(stem);
    candidates.add(`${stem}e`);
    if (stem.length >= 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
      candidates.add(stem.slice(0, -1));
    }
  }

  return Array.from(candidates);
}
