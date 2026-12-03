export type CalendarDayState = {
    date: string;
    day: number;
    outsideMonth: boolean;
    selected: boolean;
    today: boolean;
    disabled: boolean;
};

export type CalendarMonthState = {
    month: string;
    year: number;
    monthIndex: number;
    weeks: CalendarDayState[][];
};

export type DatePickerDisabledDate = (date: string) => boolean;

export function calendarMonthState({
    cursorMonth,
    selectedDate,
    today,
    min,
    max,
    disabledDate,
}: {
    cursorMonth: string;
    selectedDate?: string | null;
    today?: string;
    min?: string;
    max?: string;
    disabledDate?: DatePickerDisabledDate;
}): CalendarMonthState {
    const cursor = parseDateParts(cursorMonth) ?? requiredDateParts(localTodayIsoDate());
    const monthStart = new Date(Date.UTC(cursor.year, cursor.monthIndex, 1));
    const gridStart = new Date(monthStart);
    const startOffset = (monthStart.getUTCDay() + 6) % 7;
    gridStart.setUTCDate(monthStart.getUTCDate() - startOffset);

    const normalizedToday = today ?? localTodayIsoDate();
    const days = Array.from({ length: 42 }, (_, index) => {
        const date = new Date(gridStart);
        date.setUTCDate(gridStart.getUTCDate() + index);
        const dateValue = formatDate(date);
        return {
            date: dateValue,
            day: date.getUTCDate(),
            outsideMonth: date.getUTCMonth() !== cursor.monthIndex,
            selected: selectedDate === dateValue,
            today: normalizedToday === dateValue,
            disabled: !isDateSelectable(dateValue, min, max, disabledDate),
        };
    });

    return {
        month: formatMonth(cursor.year, cursor.monthIndex),
        year: cursor.year,
        monthIndex: cursor.monthIndex,
        weeks: chunk(days, 7),
    };
}

export function monthCursorForDate(value?: string | null, fallback?: string): string {
    const parts =
        parseDateParts(value ?? '') ??
        parseDateParts(fallback ?? '') ??
        requiredDateParts(localTodayIsoDate());
    return formatMonth(parts.year, parts.monthIndex);
}

export function shiftMonth(cursorMonth: string, offset: number): string {
    const parts = parseDateParts(cursorMonth) ?? requiredDateParts(localTodayIsoDate());
    return formatMonth(parts.year, parts.monthIndex + offset);
}

export function clampDate(value: string, min?: string, max?: string): string {
    if (min !== undefined && value < min) return min;
    if (max !== undefined && value > max) return max;
    return value;
}

export function isValidCalendarDate(value: string): boolean {
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && parseDateParts(value) !== null;
}

export function isDateSelectable(
    date: string,
    min?: string,
    max?: string,
    disabledDate?: DatePickerDisabledDate,
): boolean {
    return isValidCalendarDate(date)
        && (min === undefined || date >= min)
        && (max === undefined || date <= max)
        && !disabledDate?.(date);
}

export function shiftDate(value: string, offset: number): string {
    const parts = parseDateParts(value);
    if (!parts || !isValidCalendarDate(value)) return value;
    const date = new Date(Date.UTC(parts.year, parts.monthIndex, parts.day + offset));
    return formatDate(date);
}

export function shiftDateByMonth(value: string, offset: number): string {
    const parts = parseDateParts(value);
    if (!parts || !isValidCalendarDate(value)) return value;
    const targetMonth = parts.monthIndex + offset;
    const targetYear = parts.year + Math.floor(targetMonth / 12);
    const normalizedMonth = ((targetMonth % 12) + 12) % 12;
    const day = Math.min(parts.day, daysInMonth(targetYear, normalizedMonth + 1));
    return `${targetYear}-${pad(normalizedMonth + 1)}-${pad(day)}`;
}

export function localTodayIsoDate(now = new Date()): string {
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function formatDateLabel(value: string, locale: string): string {
    const parts = parseDateParts(value);
    if (!parts) return value;
    return new Intl.DateTimeFormat(locale, {
        timeZone: 'UTC',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    }).format(new Date(Date.UTC(parts.year, parts.monthIndex, parts.day)));
}

export function formatMonthLabel(cursorMonth: string, locale: string): string {
    const parts = parseDateParts(cursorMonth);
    if (!parts) return cursorMonth;
    return new Intl.DateTimeFormat(locale, {
        timeZone: 'UTC',
        month: 'long',
        year: 'numeric',
    }).format(new Date(Date.UTC(parts.year, parts.monthIndex, 1)));
}

export function weekdayLabels(locale: string): string[] {
    const formatter = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
    return Array.from({ length: 7 }, (_, index) => {
        const day = new Date(Date.UTC(2026, 5, 29 + index));
        return formatter.format(day);
    });
}

function parseDateParts(value: string): { year: number; monthIndex: number; day: number } | null {
    const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3] ?? '01');
    if (
        !Number.isInteger(year) ||
        month < 1 ||
        month > 12 ||
        day < 1 ||
        day > daysInMonth(year, month)
    ) {
        return null;
    }
    return { year, monthIndex: month - 1, day };
}

function requiredDateParts(value: string): { year: number; monthIndex: number; day: number } {
    const parts = parseDateParts(value);
    if (!parts) return { year: 1970, monthIndex: 0, day: 1 };
    return parts;
}

function formatMonth(year: number, monthIndex: number): string {
    const date = new Date(Date.UTC(year, monthIndex, 1));
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`;
}

function formatDate(date: Date): string {
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function pad(value: number): string {
    return String(value).padStart(2, '0');
}

function daysInMonth(year: number, month: number) {
    if (month === 2) {
        const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
        return leap ? 29 : 28;
    }
    return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function chunk<T>(items: T[], size: number): T[][] {
    const result: T[][] = [];
    for (let index = 0; index < items.length; index += size) {
        result.push(items.slice(index, index + size));
    }
    return result;
}
