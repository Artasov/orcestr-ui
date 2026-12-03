import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveDateRangePreset } from './DateRangePresetPickerState.ts';

test('resolveDateRangePreset resolves today', () => {
    assert.deepEqual(resolveDateRangePreset('today', '2026-06-29'), {
        from: '2026-06-29',
        to: '2026-06-29',
    });
});

test('resolveDateRangePreset resolves last seven days inclusively', () => {
    assert.deepEqual(resolveDateRangePreset('week', '2026-06-29'), {
        from: '2026-06-23',
        to: '2026-06-29',
    });
});

test('resolveDateRangePreset resolves current month to today', () => {
    assert.deepEqual(resolveDateRangePreset('month', '2026-06-29'), {
        from: '2026-06-01',
        to: '2026-06-29',
    });
});

test('built-in presets advance on local midnight rather than the UTC date boundary', (t) => {
    const previousTimeZone = process.env.TZ;
    t.after(() => {
        if (previousTimeZone === undefined) delete process.env.TZ;
        else process.env.TZ = previousTimeZone;
    });
    process.env.TZ = 'America/New_York';
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-07-01T02:00:00Z') });

    assert.deepEqual(resolveDateRangePreset('today'), { from: '2026-06-30', to: '2026-06-30' });
    assert.deepEqual(resolveDateRangePreset('month'), { from: '2026-06-01', to: '2026-06-30' });
    t.mock.timers.tick(2 * 60 * 60 * 1000);
    assert.deepEqual(resolveDateRangePreset('week'), { from: '2026-06-25', to: '2026-07-01' });
});
