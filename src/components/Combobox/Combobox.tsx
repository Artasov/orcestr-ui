'use client';

import { useId, useMemo, useState, type ReactNode } from 'react';
import { LuChevronsUpDown, LuX } from 'react-icons/lu';

import { useOrcestrUiLocale } from '../../locale/LocaleProvider.js';
import { Button } from '../Button/Button.js';
import { FloatingFieldDecoration } from '../Field/FloatingFieldDecoration.js';
import type { SelectionFieldProps } from '../Field/selectionFieldProps.js';
import { Listbox, type ListboxItem } from '../Listbox/Listbox.js';
import { Popover } from '../Popover/Popover.js';
import { TextField } from '../TextField/TextField.js';

export function Combobox({
    items,
    value,
    onValueChange,
    placeholder,
    selectedFallbackLabel,
    searchPlaceholder,
    emptyText,
    clearLabel,
    ariaLabel,
    id,
    required,
    'aria-label': nativeLabel,
    'aria-labelledby': labelledBy,
    'aria-describedby': describedBy,
    'aria-invalid': invalid,
    'aria-required': ariaRequired,
    disabled = false,
    clearable = true,
    showChevron = true,
    testId,
    floatingLabel,
    floatingColor,
    size = 3,
}: {
    items: ReadonlyArray<ListboxItem>;
    value: string | null;
    onValueChange: (value: string | null) => void;
    placeholder?: string;
    selectedFallbackLabel?: ReactNode;
    searchPlaceholder?: string;
    emptyText?: string;
    clearLabel?: string;
    ariaLabel?: string;
    disabled?: boolean;
    clearable?: boolean;
    showChevron?: boolean;
    testId?: string;
    floatingLabel?: ReactNode;
    floatingColor?: string;
    size?: import('../../theme/systemProps.js').UiSize;
} & SelectionFieldProps) {
    const { copy } = useOrcestrUiLocale();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const listboxId = useId();
    const selected = items.find((item) => item.value === value);
    const filtered = useMemo(
        () => items.filter((item) => item.label.toLowerCase().includes(query.toLowerCase())),
        [items, query],
    );
    const fieldAria = {
        'aria-labelledby': labelledBy,
        'aria-describedby': describedBy,
        'aria-invalid': invalid,
        'aria-required': ariaRequired ?? (required || undefined),
    };

    const changeOpen = (next: boolean) => {
        setOpen(next);
        if (!next) setQuery('');
    };
    const selectOption = (next: string) => {
        if (disabled) return;
        onValueChange(next);
        changeOpen(false);
    };

    return (
        <Popover
            open={open}
            onOpenChange={changeOpen}
            trigger={
                <Button
                    asChild
                    v="surface"
                    size={size}
                    fullWidth
                    disabled={disabled}
                    pressAnimation="none"
                    className={
                        floatingLabel !== undefined
                            ? 'oui-combobox-trigger oui-floating-field'
                            : 'oui-combobox-trigger'
                    }
                    data-state={open ? 'open' : 'closed'}
                    data-floating={
                        floatingLabel !== undefined &&
                        (open || Boolean(selected ?? selectedFallbackLabel))
                            ? 'true'
                            : undefined
                    }
                    data-focused={floatingLabel !== undefined && open ? 'true' : undefined}
                    testId={testId}
                >
                    <div
                        id={id}
                        {...fieldAria}
                        role="combobox"
                        tabIndex={disabled ? -1 : 0}
                        aria-haspopup="listbox"
                        aria-label={
                            ariaLabel ?? nativeLabel ??
                            reactNodeText(
                                selected?.label ??
                                    selectedFallbackLabel ??
                                    placeholder ??
                                    copy.common.selectValue,
                            )
                        }
                        aria-expanded={open}
                        aria-controls={open && filtered.length > 0 ? listboxId : undefined}
                        onKeyDown={(event) => {
                            if (disabled || event.defaultPrevented) return;
                            if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                changeOpen(!open);
                            } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                                event.preventDefault();
                                if (open) event.currentTarget.ownerDocument.getElementById(listboxId)?.focus();
                                else changeOpen(true);
                            }
                        }}
                    >
                        {floatingLabel !== undefined ? (
                            <FloatingFieldDecoration label={floatingLabel} color={floatingColor} />
                        ) : null}
                        <span className="oui-button-label">
                            <span
                                className={
                                    selected || selectedFallbackLabel
                                        ? 'oui-combobox-trigger-label'
                                        : 'oui-combobox-placeholder'
                                }
                            >
                                {selected?.label ??
                                    selectedFallbackLabel ??
                                    placeholder ??
                                    copy.common.selectValue}
                            </span>
                        </span>
                        <span className="oui-combobox-trigger-actions">
                            {clearable && selected && !disabled ? (
                                <button
                                    type="button"
                                    aria-label={clearLabel ?? copy.common.clear}
                                    className="oui-combobox-clear"
                                    onKeyDown={(event) => event.stopPropagation()}
                                    onPointerDown={(event) => {
                                        event.preventDefault();
                                        event.stopPropagation();
                                    }}
                                    onClick={(event) => {
                                        event.preventDefault();
                                        event.stopPropagation();
                                        onValueChange(null);
                                    }}
                                >
                                    <LuX size={14} />
                                </button>
                            ) : null}
                            {showChevron ? <LuChevronsUpDown size={15} /> : null}
                        </span>
                    </div>
                </Button>
            }
            className="oui-combobox-content"
            testId={testId ? `${testId}-popover` : undefined}
            align="start"
            sideOffset={4}
            matchTriggerWidth
            disabled={disabled}
        >
            <div className="oui-combobox-search-wrap">
                <TextField
                    {...fieldAria}
                    autoFocus
                    size={1}
                    disabled={disabled}
                    aria-label={ariaLabel ?? nativeLabel ?? searchPlaceholder ?? copy.common.search}
                    value={query}
                    testId={testId ? `${testId}-search` : undefined}
                    placeholder={searchPlaceholder ?? copy.common.search}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.nativeEvent.isComposing || disabled) return;
                        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                            const listbox = event.currentTarget.ownerDocument.getElementById(listboxId);
                            if (!listbox) return;
                            event.preventDefault();
                            listbox.focus();
                        } else if (event.key === 'Enter') {
                            const item = filtered.find((item) => !item.disabled && item.value === value)
                                ?? filtered.find((item) => !item.disabled);
                            if (!item) return;
                            event.preventDefault();
                            selectOption(item.value);
                        }
                    }}
                />
            </div>
            {filtered.length === 0 ? (
                <div className="oui-combobox-empty">{emptyText ?? copy.common.noOptions}</div>
            ) : (
                <Listbox
                    id={listboxId}
                    className="oui-combobox-options"
                    items={filtered}
                    value={value}
                    testId={testId ? `${testId}-listbox` : undefined}
                    onValueChange={selectOption}
                />
            )}
        </Popover>
    );
}

function reactNodeText(value: ReactNode): string {
    if (value === null || value === undefined || value === false) return '';
    if (typeof value === 'string' || typeof value === 'number') return String(value);
    if (Array.isArray(value)) return value.map(reactNodeText).join('');
    if (typeof value === 'object' && 'props' in value) {
        return reactNodeText((value.props as { children?: ReactNode }).children);
    }
    return '';
}
