export function referencedPaths(text: string): string[] {
  const links = [...text.matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1] as string);
  const ticks = [...text.matchAll(/`([^`]+\/[^`]+)`/g)].map((match) => match[1] as string);
  return [...links, ...ticks].filter((path) => !/^https?:/.test(path) && !/\s/.test(path));
}
