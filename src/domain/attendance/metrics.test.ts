import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { indiaPeriod, summarize } from './metrics.ts';

test('weights held classes and excludes cancelled or unmarked periods', () => {
  const records = [
    ...Array.from({ length: 8 }, () => ({ status: 'present' as const })),
    { status: 'absent' as const }, { status: 'absent' as const },
    { status: 'cancelled' as const }, { status: 'unmarked' as const },
  ];
  assert.deepEqual(summarize(records, 85), { present: 8, held: 10, percent: 80, needed: 4 });
  assert.equal(summarize(records, 100).needed, null);
  assert.equal(summarize(records, 80).needed, 0);
  assert.equal(summarize([], 85).percent, null);
});

test('validates and converts India class times', () => {
  assert.equal(indiaPeriod('2026-11-30 09:30'), '2026-11-30T04:00:00.000Z');
  assert.equal(indiaPeriod('2026-02-30 09:30'), null);
  assert.equal(indiaPeriod('2026-11-30 24:00'), null);
});
