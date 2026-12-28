/** YYYY-MM-DD in local time, matching how sessions store their date. */
export function localDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Consecutive trained days ending today, or yesterday if today isn't
 * trained yet. `trainedDates` must hold the full history: a truncated
 * list silently caps the streak.
 */
export function computeStreak(
  trainedDates: ReadonlySet<string>,
  today: Date
): number {
  const cursor = new Date(today);
  if (!trainedDates.has(localDateStr(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let streak = 0;
  while (trainedDates.has(localDateStr(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
