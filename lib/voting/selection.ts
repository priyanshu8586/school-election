/**
 * Pure selection rules for one position. `max` is the position's max_votes_per_voter.
 * With max = 1 choosing another candidate replaces the choice; with max > 1 a new pick
 * is ignored once the limit is reached (the UI tells the student to deselect first).
 */
export function toggleSelection(current: readonly string[], id: string, max: number): string[] {
  if (current.includes(id)) return current.filter((c) => c !== id);
  if (max <= 1) return [id];
  if (current.length >= max) return [...current];
  return [...current, id];
}

export const canConfirm = (selected: readonly string[], max: number) => selected.length >= 1 && selected.length <= max;
