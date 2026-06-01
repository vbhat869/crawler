/**
 * Tiny localStorage-backed store for the comparison selection, so a product can
 * be added from the detail page and reviewed on the Compare board.
 */
const KEY = 'rubick:compareIds';
const MAX = 5;

export function getCompareIds(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function save(ids: string[]): void {
  localStorage.setItem(KEY, JSON.stringify(ids));
  window.dispatchEvent(new Event('compare-change'));
}

export function addCompareId(id: string): string[] {
  const ids = getCompareIds();
  if (ids.includes(id)) return ids;
  if (ids.length >= MAX) return ids;
  const next = [...ids, id];
  save(next);
  return next;
}

export function removeCompareId(id: string): string[] {
  const next = getCompareIds().filter((x) => x !== id);
  save(next);
  return next;
}

export function setCompareIds(ids: string[]): void {
  save(ids.slice(0, MAX));
}
