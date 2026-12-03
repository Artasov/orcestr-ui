'use client';

import {
    useCallback,
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
    Children,
    isValidElement,
    type CSSProperties,
    type KeyboardEvent,
    type ReactElement,
    type ReactNode,
} from 'react';
import { LuCheck, LuChevronsUpDown, LuX } from 'react-icons/lu';

import { Button } from '../Button/Button.js';
import { FloatingFieldDecoration } from '../Field/FloatingFieldDecoration.js';
import { Popover } from '../Popover/Popover.js';
import { splitSystemProps, type SystemProps, type UiSize } from '../../theme/systemProps.js';
import { useOrcestrUiLocale } from '../../locale/LocaleProvider.js';
import { useListNavigation } from '../../hooks/useListNavigation.js';
import { useTypeahead } from '../../hooks/useTypeahead.js';

export type SelectItem<V extends string = string> = {
    value: V;
    label: ReactNode;
    searchText?: string;
    triggerLabel?: ReactNode;
    disabled?: boolean;
};

export function Select<V extends string = string>({
    items,
    value,
    onValueChange,
    placeholder,
    selectedFallbackLabel,
    clearable = false,
    disabled = false,
    emptyText,
    size = 3,
    maxHeight = 280,
    onClear,
    className,
    style,
    showChevron = true,
    clearLabel,
    ariaLabel,
    floatingLabel,
    floatingColor,
    testId,
    ...props
}: {
    items: ReadonlyArray<SelectItem<V>>;
    value: V | null;
    onValueChange: (value: V | null) => void;
    placeholder?: string;
    selectedFallbackLabel?: ReactNode;
    clearable?: boolean;
    disabled?: boolean;
    emptyText?: ReactNode;
    size?: UiSize;
    maxHeight?: number;
    onClear?: () => void;
    className?: string;
    style?: CSSProperties;
    showChevron?: boolean;
    clearLabel?: string;
    ariaLabel?: string;
    floatingLabel?: ReactNode;
    floatingColor?: string;
    testId?: string;
} & SystemProps) {
    const { copy } = useOrcestrUiLocale();
    const actualPlaceholder = placeholder ?? copy.common.selectValue;
    const actualEmptyText = emptyText ?? copy.common.noOptions;
    const [open, setOpen] = useState(false);
    const listboxId = useId();
    const optionsRef = useRef<HTMLDivElement | null>(null);
    const navigationItems = useMemo(
        () =>
            items.map((item) => ({
                value: item.value,
                disabled: item.disabled,
                searchText: labelText(item),
            })),
        [items],
    );
    const navigation = useListNavigation(navigationItems, { value });
    const selected = useMemo(
        () => items.find((item) => item.value === value) ?? null,
        [items, value],
    );
    const highlighted = navigation.highlightedValue as V | null;
    const activeOptionId = open && highlighted !== null
        ? `${listboxId}-option-${encodeURIComponent(highlighted)}`
        : undefined;

    useEffect(() => {
        if (!open || highlighted === null) return;
        const node = optionsRef.current?.querySelector<HTMLElement>(
            `[data-oui-select-value="${cssAttr(highlighted)}"]`,
        );
        node?.scrollIntoView({ block: 'nearest' });
    }, [highlighted, open]);

    const commit = useCallback(
        (next: V) => {
            onValueChange(next);
            setOpen(false);
            navigation.reset();
        },
        [navigation, onValueChange],
    );

    const handleTypeahead = useTypeahead((query) => {
        const match = navigation.enabledItems.find((item) =>
            item.searchText?.toLowerCase().startsWith(query),
        );
        if (match) navigation.setHighlightedValue(match.value);
    }, 600);

    const close = useCallback(() => {
        setOpen(false);
        navigation.reset();
    }, [navigation]);

    const openList = useCallback(() => {
        setOpen(true);
    }, []);

    const handleKeyDown = useCallback(
        (event: KeyboardEvent) => {
            if (disabled || event.defaultPrevented) return;
            if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
                event.preventDefault();
                openList();
                return;
            }
            if (!open) return;
            const focusedOption = event.currentTarget === optionsRef.current
                && event.target !== event.currentTarget;
            if (focusedOption && (event.key === 'Enter' || event.key === ' ')) return;
            if (focusedOption && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
                optionsRef.current?.focus({ preventScroll: true });
            }

            switch (event.key) {
                case 'ArrowDown':
                    event.preventDefault();
                    navigation.move(1);
                    break;
                case 'ArrowUp':
                    event.preventDefault();
                    navigation.move(-1);
                    break;
                case 'Home':
                    event.preventDefault();
                    navigation.first();
                    break;
                case 'End':
                    event.preventDefault();
                    navigation.last();
                    break;
                case 'Enter':
                case ' ':
                    event.preventDefault();
                    if (highlighted !== null) commit(highlighted);
                    break;
                case 'Escape':
                    event.preventDefault();
                    close();
                    break;
                default:
                    if (event.key.length === 1 && !event.metaKey && !event.ctrlKey) {
                        handleTypeahead(event.key);
                    }
            }
        },
        [close, commit, disabled, handleTypeahead, highlighted, navigation, open, openList],
    );

    const hasSelectedValue = value !== null;
    const canClear = clearable && hasSelectedValue && !disabled;
    const triggerLabel = selected?.triggerLabel ?? selected?.label ?? selectedFallbackLabel ?? null;
    const { systemStyle, restProps } = splitSystemProps(props);

    return (
        <Popover
            open={open}
            onOpenAutoFocus={(event) => event.preventDefault()}
            onOpenChange={(next) => {
                setOpen(next);
                if (!next) navigation.reset();
            }}
            trigger={
                <Button
                    asChild
                    v="surface"
                    size={size}
                    disabled={disabled}
                    fullWidth
                    pressAnimation="none"
                    className={
                        floatingLabel !== undefined
                            ? 'oui-combobox-trigger oui-floating-field'
                            : 'oui-combobox-trigger'
                    }
                    data-state={open ? 'open' : 'closed'}
                    data-floating={
                        floatingLabel !== undefined && (open || hasSelectedValue)
                            ? 'true'
                            : undefined
                    }
                    data-focused={floatingLabel !== undefined && open ? 'true' : undefined}
                    testId={testId}
                    style={{ ...systemStyle, ...style }}
                    {...restProps}
                >
                    <div
                        role="combobox"
                        tabIndex={disabled ? -1 : 0}
                        aria-haspopup="listbox"
                        aria-label={ariaLabel ?? reactNodeText(triggerLabel ?? actualPlaceholder)}
                        aria-expanded={open}
                        aria-controls={open ? listboxId : undefined}
                        aria-activedescendant={activeOptionId}
                        onKeyDown={handleKeyDown}
                    >
                        {floatingLabel !== undefined ? (
                            <FloatingFieldDecoration label={floatingLabel} color={floatingColor} />
                        ) : null}
                        <span className="oui-button-label">
                            <span
                                className={
                                    triggerLabel
                                        ? 'oui-combobox-trigger-label'
                                        : 'oui-combobox-placeholder'
                                }
                            >
                                {triggerLabel ?? actualPlaceholder}
                            </span>
                        </span>
                        <span className="oui-combobox-trigger-actions">
                            {canClear ? (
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
                                        close();
                                        if (onClear) onClear();
                                        else onValueChange(null);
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
            className={className ? `oui-select-content ${className}` : 'oui-select-content'}
            testId={testId ? `${testId}-popover` : undefined}
            align="start"
            sideOffset={4}
            matchTriggerWidth
            disabled={disabled}
        >
            <div
                ref={optionsRef}
                role="listbox"
                id={listboxId}
                aria-activedescendant={activeOptionId}
                tabIndex={-1}
                className="oui-combobox-scroll oui-combobox-options"
                data-testid={testId ? `${testId}-listbox` : undefined}
                style={{ maxHeight }}
                onKeyDown={handleKeyDown}
            >
                {items.length === 0 ? (
                    <div className="oui-combobox-empty">{actualEmptyText}</div>
                ) : (
                    items.map((item) => {
                        const isSelected = item.value === value;
                        const isHighlighted = item.value === highlighted;
                        return (
                            <button
                                key={item.value}
                                id={`${listboxId}-option-${encodeURIComponent(item.value)}`}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                disabled={item.disabled}
                                className="oui-combobox-option"
                                data-oui-select-value={item.value}
                                data-selected={isSelected ? 'true' : 'false'}
                                data-highlighted={isHighlighted ? 'true' : 'false'}
                                onFocus={() => navigation.setHighlightedValue(item.value)}
                                onMouseEnter={() => {
                                    if (!item.disabled) {
                                        navigation.setHighlightedValue(item.value);
                                    }
                                }}
                                onClick={() => {
                                    if (!item.disabled) commit(item.value);
                                }}
                            >
                                <span className="oui-combobox-option-main">{item.label}</span>
                                {isSelected ? (
                                    <LuCheck className="oui-combobox-check" size={15} />
                                ) : null}
                            </button>
                        );
                    })
                )}
            </div>
        </Popover>
    );
}

type SelectRootProps<V extends string = string> = {
    value: V | null;
    onValueChange?: (value: V) => void;
    disabled?: boolean;
    children: ReactNode;
};

type SelectTriggerProps = {
    placeholder?: string;
    style?: CSSProperties;
    width?: number | string;
    size?: UiSize;
};

type SelectContentProps = {
    children: ReactNode;
};

type SelectItemProps<V extends string = string> = {
    value: V;
    disabled?: boolean;
    children: ReactNode;
};

function SelectRoot<V extends string = string>({
    value,
    onValueChange,
    disabled,
    children,
}: SelectRootProps<V>) {
    const trigger = findChild<SelectTriggerProps>(children, SelectTrigger);
    const content = findChild<SelectContentProps>(children, SelectContent);
    const items = collectSelectItems<V>(content?.props.children);
    const triggerStyle = {
        ...trigger?.props.style,
        width: trigger?.props.width,
    };

    return (
        <Select
            items={items}
            value={value}
            onValueChange={(next) => {
                if (next !== null) onValueChange?.(next);
            }}
            disabled={disabled}
            placeholder={trigger?.props.placeholder}
            size={trigger?.props.size}
            style={triggerStyle}
        />
    );
}

function SelectTrigger(_props: SelectTriggerProps) {
    return null;
}

function SelectContent(_props: SelectContentProps) {
    return null;
}

function SelectItem<V extends string = string>(_props: SelectItemProps<V>) {
    return null;
}

function collectSelectItems<V extends string = string>(children: ReactNode): SelectItem<V>[] {
    const items: SelectItem<V>[] = [];
    Children.forEach(children, (child) => {
        if (!isValidElement(child)) return;
        if (child.type === SelectItem) {
            const props = child.props as SelectItemProps<V>;
            items.push({
                value: props.value,
                label: props.children,
                disabled: props.disabled,
            });
        } else {
            const props = (child as ReactElement<{ children?: ReactNode }>).props;
            if (props && 'children' in props) {
                items.push(...collectSelectItems<V>(props.children));
            }
        }
    });
    return items;
}

function findChild<P>(children: ReactNode, type: (props: P) => ReactNode): ReactElement<P> | null {
    let found: ReactElement<P> | null = null;
    Children.forEach(children, (child) => {
        if (!found && isValidElement(child) && child.type === type) {
            found = child as ReactElement<P>;
        }
    });
    return found;
}

Object.assign(Select, {
    Root: SelectRoot,
    Trigger: SelectTrigger,
    Content: SelectContent,
    Item: SelectItem,
});

export namespace Select {
    export const Root = SelectRoot;
    export const Trigger = SelectTrigger;
    export const Content = SelectContent;
    export const Item = SelectItem;
}

function labelText(item: SelectItem): string {
    if (item.searchText) return item.searchText;
    return reactNodeText(item.label);
}

function reactNodeText(value: ReactNode): string {
    if (value === null || value === undefined || value === false) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'number') return String(value);
    if (Array.isArray(value)) return value.map(reactNodeText).join('');
    if (typeof value === 'object' && 'props' in value) {
        const props = value.props as { children?: ReactNode };
        return reactNodeText(props.children);
    }
    return '';
}

function cssAttr(value: string): string {
    return value.replace(/"/g, '\\"');
}
