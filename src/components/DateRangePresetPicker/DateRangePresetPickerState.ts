import { localTodayIsoDate, shiftDate } from '../DatePicker/DatePickerState.js';
import type { DateRangePickerValue } from '../DateRangePicker/DateRangePicker.js';

import type { DateRangePreset } from './DateRangePresetPicker.js';

export function resolveDateRangePreset(
    preset: DateRangePreset,
    today = localTodayIsoDate(),
): DateRangePickerValue {
    if (preset === 'today') return { from: today, to: today };

    if (preset === 'week') {
        return {
            from: shiftDate(today, -6),
            to: today,
        };
    }

    return {
        from: `${today.slice(0, 8)}01`,
        to: today,
    };
}
