import { Flex } from '../Flex/Flex.js';
import { DatePicker, type DatePickerProps } from '../DatePicker/DatePicker.js';

export type DateRangePickerValue = { from: string; to: string };

export function DateRangePicker({
    value,
    onValueChange,
    min,
    max,
    disabledDate,
    fromPlaceholder,
    toPlaceholder,
    clearable,
    disabled,
    readOnly,
    testId,
}: {
    value: DateRangePickerValue;
    onValueChange: (value: DateRangePickerValue) => void;
    min?: string;
    max?: string;
    disabledDate?: DatePickerProps['disabledDate'];
    fromPlaceholder?: string;
    toPlaceholder?: string;
    clearable?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    testId?: string;
}) {
    const startMax = value.to && (!max || value.to < max) ? value.to : max;
    const endMin = value.from && (!min || value.from > min) ? value.from : min;

    return (
        <Flex g={2} testId={testId}>
            <DatePicker
                value={value.from}
                min={min}
                max={startMax}
                disabledDate={disabledDate}
                placeholder={fromPlaceholder}
                clearable={clearable}
                disabled={disabled}
                readOnly={readOnly}
                testId={testId ? `${testId}-from` : undefined}
                onValueChange={(from) => onValueChange({ ...value, from })}
            />
            <DatePicker
                value={value.to}
                min={endMin}
                max={max}
                disabledDate={disabledDate}
                placeholder={toPlaceholder}
                clearable={clearable}
                disabled={disabled}
                readOnly={readOnly}
                testId={testId ? `${testId}-to` : undefined}
                onValueChange={(to) => onValueChange({ ...value, to })}
            />
        </Flex>
    );
}
