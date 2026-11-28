const STOPWORDS = new Set(['use', 'when', 'the', 'a', 'an', 'or', 'and', 'in', 'of', 'to', 'for', 'any', 'at', 'all', 'is', 'it', 'on', 'with', 'this', 'that']);

function tokens(text: string): Set<string> {
  return new Set(text.toLowerCase().split(/[^a-z0-9/]+/).filter((word) => word.length > 2 && !STOPWORDS.has(word)));
}

export function scoreTrigger(description: string, prompt: string): number {
  const descriptionTokens = tokens(description);
  const promptTokens = tokens(prompt);
  if (descriptionTokens.size === 0 || promptTokens.size === 0) return 0;
  let overlap = 0;
  for (const token of promptTokens) if (descriptionTokens.has(token)) overlap++;
  return Math.min(1, overlap / Math.max(3, promptTokens.size));
}
