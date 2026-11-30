export const statuses = ['unmarked', 'present', 'absent', 'cancelled'] as const;
export type Status = typeof statuses[number];

export function summarize(sessions: readonly { status: Status }[], target: number) {
  const present = sessions.filter(session => session.status === 'present').length;
  const held = present + sessions.filter(session => session.status === 'absent').length;
  const remaining = target * held - 100 * present;
  const needed = !held ? null
    : remaining <= 0 ? 0
    : target === 100 ? null
    : Math.ceil(remaining / (100 - target));
  return { present, held, percent: held ? 100 * present / held : null, needed };
}

export function indiaPeriod(value: string) {
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(value)) return null;
  const time = new Date(value.replace(' ', 'T') + ':00+05:30');
  if (!Number.isFinite(time.getTime())) return null;
  const local = new Date(time.getTime() + 330 * 60_000).toISOString();
  return local.slice(0, 16).replace('T', ' ') === value ? time.toISOString() : null;
}
