'use client';

import {
    useCallback,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type KeyboardEvent,
    type MouseEvent,
    type ReactNode,
} from 'react';
import { LuCalendarDays, LuChevronLeft, LuChevronRight, LuX } from 'react-icons/lu';

import { useOrcestrUiLocale } from '../../locale/LocaleProvider.js';
import { Button } from '../Button/Button.js';
import { Flex } from '../Flex/Flex.js';
import { IconButton } from '../IconButton/IconButton.js';
import { Popover } from '../Popover/Popover.js';
import { TextField } from '../TextField/TextField.js';
import {
    calendarMonthState,
    clampDate,
    formatDateLabel,
    formatMonthLabel,
    isDateSelectable,
    isValidCalendarDate,
    localTodayIsoDate,
    monthCursorForDate,
    shiftDate,
    shiftDateByMonth,
    shiftMonth,
    weekdayLabels,
    type DatePickerDisabledDate,
} from './DatePickerState.js';

type CalendarCursor = { open: boolean; month: string; date?: string };

export type DatePickerProps = {
    value: string;
    onValueChange: (value: string) => void;
    min?: string;
    max?: string;
    disabledDate?: DatePickerDisabledDate;
    placeholder?: string;
    clearable?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    openCalendarLabel?: string;
    previousMonthLabel?: string;
    nextMonthLabel?: string;
    todayLabel?: ReactNode;
    locale?: string;
    testId?: string;
    trigger?: ReactNode;
    footer?: ReactNode;
    closeOnSelect?: boolean;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
};

export function DatePicker({
    value,
    onValueChange,
    min,
    max,
    disabledDate,
    placeholder,
    clearable = true,
    disabled = false,
    readOnly = false,
    openCalendarLabel,
    previousMonthLabel,
    nextMonthLabel,
    todayLabel,
    locale,
    testId,
    trigger,
    footer,
    closeOnSelect = true,
    open: controlledOpen,
    onOpenChange,
}: DatePickerProps) {
    const { copy, locale: contextLocale } = useOrcestrUiLocale();
    const actualLocale = locale ?? contextLocale;
    const [internalOpen, setInternalOpen] = useState(false);
    const open = controlledOpen ?? internalOpen;
    const setOpen = useCallback((next: boolean) => {
        if (controlledOpen === undefined) setInternalOpen(next);
        onOpenChange?.(next);
    }, [controlledOpen, onOpenChange]);
    const [cursor, setCursor] = useState<CalendarCursor>(() =>
        calendarCursor(open, value, min, max, disabledDate),
    );
    if (cursor.open !== open) {
        // A programmatic opening uses the current value and bounds as well.
        setCursor(open ? calendarCursor(open, value, min, max, disabledDate) : { ...cursor, open });
    }
    const cursorMonth = cursor.month;
    const activeDayRef = useRef<HTMLButtonElement | null>(null);
    const inputRef = useRef<HTMLInputElement | null>(null);
    const focusDayOnRender = useRef(false);
    const blocked = disabled || readOnly;
    const today = localTodayIsoDate();
    const canSelectToday = !blocked && isDateSelectable(today, min, max, disabledDate);
    const canClear = clearable && !blocked && Boolean(value);
    const monthState = useMemo(
        () =>
            calendarMonthState({
                cursorMonth,
                selectedDate: value,
                today,
                min,
                max,
                disabledDate,
            }),
        [cursorMonth, disabledDate, max, min, today, value],
    );
    const activeDate = useMemo(() => {
        if (blocked) return undefined;
        const days = monthState.weeks.flat();
        return (days.find((day) => !day.disabled && day.date === cursor.date)
            ?? days.find((day) => !day.disabled && !day.outsideMonth)
            ?? days.find((day) => !day.disabled))?.date;
    }, [blocked, cursor.date, monthState]);
    const weekdays = useMemo(() => weekdayLabels(actualLocale), [actualLocale]);
    const displayValue = value ? formatDateLabel(value, actualLocale) : '';

    useLayoutEffect(() => {
        if (!open || !focusDayOnRender.current) return;
        focusDayOnRender.current = false;
        activeDayRef.current?.focus({ preventScroll: true });
    }, [cursor, open]);

    const selectDate = (nextValue: string) => {
        if (blocked || !isDateSelectable(nextValue, min, max, disabledDate)) return;
        onValueChange(nextValue);
        if (closeOnSelect) setOpen(false);
    };
    const clearDate = () => {
        if (!canClear) return;
        onValueChange('');
        if (open) setOpen(false);
    };
    const openCalendar = (event: MouseEvent<HTMLButtonElement>) => {
        event.preventDefault();
        event.stopPropagation();
        if (blocked) return;
        setOpen(true);
    };
    const moveMonth = (direction: 1 | -1) => {
        setCursor((current) => ({ open, month: shiftMonth(current.month, direction) }));
    };
    const focusDate = useCallback(
        (candidate: string, direction: 1 | -1) => {
            const next = findEnabledDate(candidate, direction, min, max, disabledDate);
            if (!next) return;
            focusDayOnRender.current = true;
            setCursor((current) => ({ ...current, date: next, month: monthCursorForDate(next) }));
        },
        [disabledDate, max, min],
    );
    const handleDayKeyDown = useCallback(
        (event: KeyboardEvent<HTMLButtonElement>, date: string) => {
            let next: string | null = null;
            let direction: 1 | -1 = 1;
            switch (event.key) {
                case 'ArrowLeft':
                    next = shiftDate(date, -1);
                    direction = -1;
                    break;
                case 'ArrowRight':
                    next = shiftDate(date, 1);
                    break;
                case 'ArrowUp':
                    next = shiftDate(date, -7);
                    direction = -1;
                    break;
                case 'ArrowDown':
                    next = shiftDate(date, 7);
                    break;
                case 'Home': {
                    const day = utcWeekday(date);
                    next = shiftDate(date, -((day + 6) % 7));
                    break;
                }
                case 'End': {
                    const day = utcWeekday(date);
                    next = shiftDate(date, 6 - ((day + 6) % 7));
                    direction = -1;
                    break;
                }
                case 'PageUp':
                    next = shiftDateByMonth(date, event.shiftKey ? -12 : -1);
                    direction = -1;
                    break;
                case 'PageDown':
                    next = shiftDateByMonth(date, event.shiftKey ? 12 : 1);
                    break;
                case 'Enter':
                case ' ':
                    event.preventDefault();
                    selectDate(date);
                    return;
                default:
                    return;
            }
            event.preventDefault();
            if (next) focusDate(next, direction);
        },
        [focusDate, selectDate],
    );

    return (
        <Popover
            open={open}
            onOpenChange={(nextOpen) => {
                if (!nextOpen || !blocked) setOpen(nextOpen);
            }}
            disabled={blocked}
            matchTriggerWidth={false}
            sideOffset={6}
            testId={testId ? `${testId}-popover` : undefined}
            trigger={
                trigger ?? <TextField
                    ref={inputRef}
                    value={displayValue}
                    placeholder={placeholder}
                    readOnly
                    disabled={disabled}
                    testId={testId}
                    aria-label={openCalendarLabel ?? copy.common.openCalendar}
                    rightSlot={
                        <Flex as="span" inline g={2}>
                            {canClear ? (
                                <button
                                    type="button"
                                    className="oui-text-field-clear"
                                    aria-label={copy.common.clear}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={(event) => {
                                        event.preventDefault();
                                        event.stopPropagation();
                                        clearDate();
                                        inputRef.current?.focus({ preventScroll: true });
                                    }}
                                >
                                    <LuX size={14} />
                                </button>
                            ) : null}
                            <button
                                type="button"
                                className="oui-date-picker-trigger"
                                aria-label={openCalendarLabel ?? copy.common.openCalendar}
                                disabled={blocked}
                                onClick={openCalendar}
                            >
                                <LuCalendarDays size={16} />
                            </button>
                        </Flex>
                    }
                />
            }
            className="oui-date-picker-popover"
            onOpenAutoFocus={(event) => {
                const day = activeDayRef.current;
                if (!day) return;
                event.preventDefault();
                day.focus({ preventScroll: true });
            }}
        >
            <div className="oui-date-picker-panel">
                <div className="oui-date-picker-head">
                    <IconButton
                        size={1}
                        v="ghost"
                        type="button"
                        icon={<LuChevronLeft size={16} />}
                        aria-label={previousMonthLabel ?? copy.common.previous}
                        onClick={() => moveMonth(-1)}
                    />
                    <strong>{formatMonthLabel(cursorMonth, actualLocale)}</strong>
                    <IconButton
                        size={1}
                        v="ghost"
                        type="button"
                        icon={<LuChevronRight size={16} />}
                        aria-label={nextMonthLabel ?? copy.common.next}
                        onClick={() => moveMonth(1)}
                    />
                </div>
                <Flex
                    col
                    g="10px"
                    className="oui-date-picker-grid"
                    role="grid"
                    aria-label={formatMonthLabel(cursorMonth, actualLocale)}
                >
                    <div className="oui-date-picker-weekdays" role="row">
                        {weekdays.map((weekday, index) => (
                            <span key={index} role="columnheader">{weekday}</span>
                        ))}
                    </div>
                    <Flex col g={1} role="rowgroup">
                        {monthState.weeks.map((week) => (
                            <div key={week[0]?.date} className="oui-date-picker-week" role="row">
                                {week.map((day) => (
                                    <div key={day.date} role="gridcell" aria-selected={day.selected}>
                                        <button
                                            ref={day.date === activeDate ? activeDayRef : undefined}
                                            type="button"
                                            className="oui-date-picker-day"
                                            data-oui-date={day.date}
                                            data-outside={day.outsideMonth ? 'true' : undefined}
                                            data-selected={day.selected ? 'true' : undefined}
                                            data-today={day.today ? 'true' : undefined}
                                            disabled={blocked || day.disabled}
                                            aria-current={day.today ? 'date' : undefined}
                                            aria-label={formatDateLabel(day.date, actualLocale)}
                                            tabIndex={day.date === activeDate ? 0 : -1}
                                            onFocus={() => {
                                                setCursor((current) => current.date === day.date
                                                    ? current
                                                    : { ...current, date: day.date });
                                            }}
                                            onClick={() => selectDate(day.date)}
                                            onKeyDown={(event) => handleDayKeyDown(event, day.date)}
                                        >
                                            {day.day}
                                        </button>
                                    </div>
                                ))}
                            </div>
                        ))}
                    </Flex>
                </Flex>
                <div className="oui-date-picker-foot">
                    {footer !== undefined ? footer : <>
                    <Button
                        size={1}
                        v="ghost"
                        type="button"
                        disabled={!canSelectToday}
                        onClick={() => selectDate(today)}
                    >
                        {todayLabel ?? copy.dates.today}
                    </Button>
                    {clearable ? (
                        <Button
                            size={1}
                            v="ghost"
                            type="button"
                            disabled={!canClear}
                            onClick={clearDate}
                        >
                            {copy.common.clear}
                        </Button>
                    ) : null}
                    </>}
                </div>
            </div>
        </Popover>
    );
}

function calendarCursor(
    open: boolean,
    value: string,
    min?: string,
    max?: string,
    disabledDate?: DatePickerDisabledDate,
): CalendarCursor {
    const initial = clampDate(isValidCalendarDate(value) ? value : localTodayIsoDate(), min, max);
    const date = findEnabledDate(initial, 1, min, max, disabledDate)
        ?? findEnabledDate(initial, -1, min, max, disabledDate)
        ?? initial;
    return { open, month: monthCursorForDate(date), date };
}

function findEnabledDate(
    initial: string,
    direction: 1 | -1,
    min?: string,
    max?: string,
    disabledDate?: DatePickerDisabledDate,
) {
    if (min !== undefined && max !== undefined && min > max) return null;
    let candidate = initial;
    for (let index = 0; index < 3660; index += 1) {
        if (direction === 1 && max !== undefined && candidate > max) return null;
        if (direction === -1 && min !== undefined && candidate < min) return null;
        if (isDateSelectable(candidate, min, max, disabledDate)) return candidate;
        const nextDate = shiftDate(candidate, direction);
        if (nextDate === candidate) return null;
        candidate = nextDate;
    }
    return null;
}

function utcWeekday(value: string) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(Date.UTC(year!, month! - 1, day!)).getUTCDay();
}
