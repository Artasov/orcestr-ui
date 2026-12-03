'use client';

import {
    cloneElement,
    isValidElement,
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type KeyboardEvent,
    type CSSProperties,
    type ReactNode,
} from 'react';
import { LuCheck, LuChevronsUpDown, LuPlus, LuX } from 'react-icons/lu';

import { useListNavigation } from '../../hooks/useListNavigation.js';
import { useOrcestrUiLocale } from '../../locale/LocaleProvider.js';
import type { UiSize } from '../../theme/systemProps.js';
import { Button } from '../Button/Button.js';
import { FloatingFieldDecoration } from '../Field/FloatingFieldDecoration.js';
import type { SelectionFieldProps } from '../Field/selectionFieldProps.js';
import { IconButton } from '../IconButton/IconButton.js';
import { Popover, type PopoverProps } from '../Popover/Popover.js';
import { Spinner } from '../Spinner/Spinner.js';
import { TextField } from '../TextField/TextField.js';
import { Tooltip } from '../Tooltip/Tooltip.js';
import { validateLookupPage } from './validateLookupPage.js';

export type PaginatedResult<T> = {
    items: T[];
    page: number;
    page_size?: number;
    total?: number;
    has_next: boolean;
};

export type PaginatedComboboxSearchAction = {
    label: string | ((search: string) => string);
    onClick: (search: string) => void;
    disabled?: boolean;
};

export type PaginatedComboboxOptionAction<T> = {
    label: (item: T) => string;
    icon: ReactNode;
    onClick: (item: T, close?: () => void) => void;
    disabled?: (item: T) => boolean;
};

export type PaginatedComboboxProps<T> = SelectionFieldProps & {
    loadPage: (
        page: number,
        search: string,
        options: { signal: AbortSignal; pageSize?: number },
    ) => Promise<PaginatedResult<T>>;
    getItemId: (item: T) => string | number;
    renderOption: (item: T) => ReactNode;
    renderSelectedLabel: (item: T) => ReactNode;
    value: T | null;
    onChange: (item: T | null) => void;
    placeholder?: string;
    emptyText?: ReactNode;
    loadingText?: ReactNode;
    errorText?: ReactNode;
    retryLabel?: ReactNode;
    searchPlaceholder?: string;
    autoFocusSearch?: boolean;
    clearLabel?: string;
    ariaLabel?: string;
    disabled?: boolean;
    clearable?: boolean;
    showChevron?: boolean;
    trigger?: ReactNode;
    size?: UiSize;
    maxHeight?: number;
    /** Preferred dropdown width, still bounded by the available collision area. */
    contentWidth?: CSSProperties['width'];
    collisionBoundary?: PopoverProps['collisionBoundary'];
    closeOnSelect?: boolean;
    isItemSelected?: (item: T) => boolean;
    searchAction?: PaginatedComboboxSearchAction;
    optionAction?: PaginatedComboboxOptionAction<T>;
    resetKey?: unknown;
    debounceMs?: number;
    pageSize?: number;
    virtualizeThreshold?: number;
    estimatedItemHeight?: number;
    virtualOverscan?: number;
    testId?: string;
    floatingLabel?: ReactNode;
    floatingColor?: string;
};

const DEFAULT_DEBOUNCE_MS = 200;
const EMPTY_PAGES: readonly never[] = [];

type LookupScope = { search: string; pageSize?: number; resetKey?: unknown };

type PageState<T> = {
    scope: LookupScope;
    pages: Array<PaginatedResult<T>>;
    loading: 'initial' | 'next' | null;
    error: unknown;
};

export function PaginatedCombobox<T>({
    loadPage,
    getItemId,
    renderOption,
    renderSelectedLabel,
    value,
    onChange,
    placeholder,
    emptyText,
    loadingText,
    errorText,
    retryLabel,
    searchPlaceholder,
    autoFocusSearch = false,
    clearLabel,
    ariaLabel,
    id,
    'aria-label': nativeAriaLabel,
    'aria-labelledby': ariaLabelledBy,
    'aria-describedby': ariaDescribedBy,
    'aria-invalid': ariaInvalid,
    'aria-required': ariaRequired,
    required,
    disabled = false,
    clearable = false,
    showChevron = true,
    trigger,
    size = 3,
    maxHeight = 280,
    contentWidth,
    collisionBoundary,
    closeOnSelect = true,
    isItemSelected,
    searchAction,
    optionAction,
    resetKey,
    debounceMs = DEFAULT_DEBOUNCE_MS,
    pageSize,
    virtualizeThreshold = 80,
    estimatedItemHeight = 40,
    virtualOverscan = 6,
    testId,
    floatingLabel,
    floatingColor,
}: PaginatedComboboxProps<T>) {
    const { copy } = useOrcestrUiLocale();
    const actualPlaceholder = placeholder ?? copy.common.selectValue;
    const actualEmptyText = emptyText ?? copy.common.noOptions;
    const actualLoadingText = loadingText ?? copy.common.loading;
    const actualErrorText = errorText ?? copy.table.unableToLoad;
    const actualRetryLabel = retryLabel ?? copy.common.retry;
    const actualSearchPlaceholder = searchPlaceholder ?? copy.common.search;
    const [open, setOpen] = useState(false);
    const listboxId = useId();
    const [searchInput, setSearchInput] = useState('');
    const actualSearchActionLabel = searchAction
        ? typeof searchAction.label === 'function'
            ? searchAction.label(searchInput)
            : searchAction.label
        : '';
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const lookupScope = useMemo<LookupScope>(
        () => ({ search: debouncedSearch, pageSize, resetKey }),
        [debouncedSearch, pageSize, resetKey],
    );
    const [pageState, setPageState] = useState<PageState<T> | null>(null);
    const currentPageState = pageState?.scope === lookupScope ? pageState : null;
    const pages = currentPageState?.pages ?? EMPTY_PAGES;
    const loadingInitial = open && (!currentPageState || currentPageState.loading === 'initial');
    const loadingNext = currentPageState?.loading === 'next';
    const error = currentPageState?.error;
    const activeScopeRef = useRef<LookupScope | null>(null);
    const requestControllerRef = useRef<AbortController | null>(null);
    const lastLoadedPageRef = useRef(0);
    const loadPageRef = useRef(loadPage);
    useLayoutEffect(() => { loadPageRef.current = loadPage; }, [loadPage]);
    const sentinelRef = useRef<HTMLDivElement | null>(null);
    const [scrollNode, setScrollNode] = useState<HTMLDivElement | null>(null);
    const rowHeightsRef = useRef(new Map<string, number>());
    const [measurementVersion, setMeasurementVersion] = useState(0);
    const [viewport, setViewport] = useState({ top: 0, height: maxHeight });
    const updateViewport = useCallback((node: HTMLDivElement) => {
        const top = node.scrollTop;
        const height = node.clientHeight || maxHeight;
        setViewport((current) => current.top === top && current.height === height ? current : { top, height });
    }, [maxHeight]);
    const searchInputRef = useRef<HTMLInputElement | null>(null);
    const shouldAutoFocusSearchRef = useRef(false);
    const previousHighlightedIdRef = useRef<string | null>(null);
    shouldAutoFocusSearchRef.current = open && autoFocusSearch;
    const setSearchInputRef = useCallback(
        (node: HTMLInputElement | null) => {
            searchInputRef.current = node;
            if (!node || !open || !autoFocusSearch) return;
            window.requestAnimationFrame(() => {
                if (searchInputRef.current === node && shouldAutoFocusSearchRef.current) {
                    node.focus({ preventScroll: true });
                }
            });
        },
        [autoFocusSearch, open],
    );

    useEffect(() => {
        const timer = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), debounceMs);
        return () => window.clearTimeout(timer);
    }, [debounceMs, searchInput]);

    const { items, itemIds, indicesById } = useMemo(() => {
        const indicesById = new Map<string, number>();
        const items: T[] = [];
        const itemIds: string[] = [];
        for (const page of pages) {
            for (const item of page.items) {
                const key = String(getItemId(item));
                if (indicesById.has(key)) continue;
                indicesById.set(key, items.length);
                items.push(item);
                itemIds.push(key);
            }
        }
        return { items, itemIds, indicesById };
    }, [getItemId, pages]);
    const lastPage = pages.at(-1);
    const hasNextPage = Boolean(lastPage?.has_next);
    const selectedId = value === null ? null : String(getItemId(value));
    const navigationItems = useMemo(
        () => itemIds.map((id) => ({ value: id, searchText: id })),
        [itemIds],
    );
    const navigation = useListNavigation(navigationItems, { value: selectedId });
    const highlightedId = navigation.highlightedValue;
    const highlightedIndex = highlightedId === null ? undefined : indicesById.get(highlightedId);
    const highlightedItem = highlightedIndex === undefined ? null : items[highlightedIndex]!;
    const offsets = useMemo(() => {
        const result = [0];
        for (const id of itemIds) {
            result.push(result.at(-1)! + (rowHeightsRef.current.get(id) ?? estimatedItemHeight));
        }
        return result;
    }, [estimatedItemHeight, itemIds, measurementVersion]);
    const virtualModel = useMemo(() => {
        const enabled = items.length >= virtualizeThreshold;
        if (!enabled) {
            return {
                enabled,
                start: 0,
                end: items.length,
                before: 0,
                after: 0,
                items,
            };
        }

        const firstVisible = Math.max(0, firstOffsetAtOrAbove(offsets, viewport.top) - 1);
        const lastVisible = firstOffsetAtOrAbove(offsets, viewport.top + viewport.height);
        const start = Math.max(0, firstVisible - virtualOverscan);
        const end = Math.min(items.length, lastVisible + virtualOverscan);
        const totalHeight = offsets.at(-1) ?? 0;
        return {
            enabled,
            start,
            end,
            before: offsets[start] ?? 0,
            after: Math.max(0, totalHeight - (offsets[end] ?? totalHeight)),
            items: items.slice(start, end),
        };
    }, [
        items,
        offsets,
        viewport.height,
        viewport.top,
        virtualizeThreshold,
        virtualOverscan,
    ]);

    useEffect(() => {
        if (!open) {
            previousHighlightedIdRef.current = null;
            return;
        }
        if (!scrollNode || highlightedId === null || highlightedIndex === undefined || previousHighlightedIdRef.current === highlightedId) {
            return;
        }
        previousHighlightedIdRef.current = highlightedId;
        const node = scrollNode.querySelector<HTMLElement>(
            `[data-oui-paginated-combobox-value="${cssAttr(highlightedId)}"]`,
        );
        if (node) {
            node.scrollIntoView({ block: 'nearest' });
            return;
        }
        scrollNode.scrollTop = offsets[highlightedIndex] ?? 0;
    }, [highlightedId, highlightedIndex, offsets, open, scrollNode]);

    // Replacing virtual rows must not synchronously change the viewport that selected them.
    useLayoutEffect(() => {
        if (!open || !scrollNode) return;
        updateViewport(scrollNode);
        const ResizeObserverCtor = scrollNode.ownerDocument.defaultView?.ResizeObserver;
        if (!ResizeObserverCtor) return;
        const observer = new ResizeObserverCtor(() => updateViewport(scrollNode));
        observer.observe(scrollNode);
        return () => observer.disconnect();
    }, [open, scrollNode, updateViewport]);

    useLayoutEffect(() => {
        if (!open || !scrollNode) return;
        const ResizeObserverCtor = scrollNode.ownerDocument.defaultView?.ResizeObserver;
        if (!ResizeObserverCtor) return;
        const observer = new ResizeObserverCtor((entries) => {
            let measurementsChanged = false;
            for (const entry of entries) {
                if (!(entry.target instanceof HTMLElement)) continue;
                const id = entry.target.dataset.ouiPaginatedComboboxValue;
                if (!id) continue;
                const height = entry.borderBoxSize[0]?.blockSize ?? entry.target.offsetHeight;
                if (height <= 0 || rowHeightsRef.current.get(id) === height) continue;
                rowHeightsRef.current.set(id, height);
                measurementsChanged = true;
            }
            if (measurementsChanged) setMeasurementVersion((current) => current + 1);
        });
        for (const row of scrollNode.querySelectorAll<HTMLElement>(
            '[data-oui-paginated-combobox-value]',
        )) {
            observer.observe(row);
        }
        return () => observer.disconnect();
    }, [items, open, scrollNode, virtualModel.end, virtualModel.start]);

    useLayoutEffect(() => {
        if (!open) return;
        activeScopeRef.current = lookupScope;
        lastLoadedPageRef.current = 0;
        return () => {
            activeScopeRef.current = null;
            requestControllerRef.current?.abort();
            requestControllerRef.current = null;
        };
    }, [lookupScope, open]);

    useLayoutEffect(() => {
        if (!scrollNode) return;
        scrollNode.scrollTop = 0;
        updateViewport(scrollNode);
        previousHighlightedIdRef.current = null;
    }, [lookupScope, scrollNode, updateViewport]);

    const fetchPage = useCallback(
        async (page: number) => {
            if (activeScopeRef.current !== lookupScope) return;
            if (page > 1 && (requestControllerRef.current || page !== lastLoadedPageRef.current + 1)) return;
            requestControllerRef.current?.abort();
            const controller = new AbortController();
            requestControllerRef.current = controller;
            setPageState((current) => ({
                scope: lookupScope,
                pages: page > 1 && current?.scope === lookupScope ? current.pages : [],
                loading: page === 1 ? 'initial' : 'next',
                error: null,
            }));
            try {
                const result = await loadPageRef.current(page, lookupScope.search, {
                    signal: controller.signal,
                    pageSize: lookupScope.pageSize,
                });
                if (controller.signal.aborted) return;
                validateLookupPage(page, result);
                lastLoadedPageRef.current = page;
                setPageState((current) => current?.scope === lookupScope ? {
                    ...current,
                    pages: [...current.pages, result],
                    loading: null,
                } : current);
            } catch (nextError) {
                if (controller.signal.aborted) return;
                setPageState((current) => current?.scope === lookupScope ? {
                    ...current,
                    error: nextError,
                    loading: null,
                } : current);
            } finally {
                if (requestControllerRef.current === controller) {
                    requestControllerRef.current = null;
                }
            }
        },
        [lookupScope],
    );

    useEffect(() => {
        if (!open) return;
        void fetchPage(1);
    }, [fetchPage, open]);

    useEffect(() => {
        if (!open || !hasNextPage || loadingNext || loadingInitial || error) return;
        const nextPage = (lastPage?.page ?? 0) + 1;
        if (items.length === 0) {
            void fetchPage(nextPage);
            return;
        }
        const sentinel = sentinelRef.current;
        if (!scrollNode || !sentinel) return;
        const observer = new IntersectionObserver(
            (entries) => {
                if (!entries[0]?.isIntersecting) return;
                void fetchPage(nextPage);
            },
            { root: scrollNode, threshold: 0.1 },
        );
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [
        error,
        fetchPage,
        hasNextPage,
        items.length,
        lastPage?.page,
        loadingInitial,
        loadingNext,
        open,
        scrollNode,
    ]);

    const clear = useCallback(() => {
        onChange(null);
        setSearchInput('');
        setDebouncedSearch('');
    }, [onChange]);

    const close = useCallback(() => {
        setOpen(false);
        navigation.reset();
    }, [navigation]);

    const handleSelect = useCallback(
        (item: T) => {
            onChange(item);
            if (closeOnSelect) {
                setOpen(false);
                setSearchInput('');
                navigation.reset();
            }
        },
        [closeOnSelect, navigation, onChange],
    );

    const handleKeyDown = useCallback(
        (event: KeyboardEvent) => {
            if (event.defaultPrevented || disabled) return;
            const target = event.target;
            const ElementConstructor = event.currentTarget.ownerDocument.defaultView?.Element;
            if (ElementConstructor && target instanceof ElementConstructor) {
                const button = target.closest('button');
                if (button && event.currentTarget !== button) {
                    if (button.getAttribute('role') !== 'option' || event.key === 'Enter' || event.key === ' ') return;
                }
            }
            if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
                event.preventDefault();
                setOpen(true);
                return;
            }
            if (!open) return;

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
                    if (highlightedItem !== null) {
                        event.preventDefault();
                        handleSelect(highlightedItem);
                    }
                    break;
                case 'Escape':
                    event.preventDefault();
                    close();
                    break;
            }
        },
        [close, disabled, handleSelect, highlightedItem, navigation, open],
    );

    const triggerLabel = value ? renderSelectedLabel(value) : null;
    const fieldAria = {
        'aria-label': ariaLabel ?? nativeAriaLabel,
        'aria-labelledby': ariaLabelledBy,
        'aria-describedby': ariaDescribedBy,
        'aria-invalid': ariaInvalid,
        'aria-required': ariaRequired ?? required,
    };
    const activeOptionId = open && highlightedId !== null && highlightedIndex !== undefined &&
        highlightedIndex >= virtualModel.start && highlightedIndex < virtualModel.end
        ? `${listboxId}-option-${domId(highlightedId)}`
        : undefined;
    const customTrigger = isValidElement<SelectionFieldProps>(trigger)
        ? cloneElement(trigger, {
            ...Object.fromEntries(Object.entries(fieldAria).filter(([, value]) => value !== undefined)),
            ...(id === undefined ? {} : { id }),
        })
        : trigger;
    const canClear = clearable && value !== null && !disabled;
    const isLoadingOptions = items.length === 0 && (loadingInitial || (hasNextPage && !error));
    const handleOpenChange = useCallback(
        (next: boolean) => {
            setOpen(next);
            if (!next) navigation.reset();
        },
        [navigation.reset],
    );

    return (
        <Popover
            open={open}
            onOpenChange={handleOpenChange}
            trigger={
                customTrigger ?? (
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
                        data-testid={testId}
                        data-state={open ? 'open' : 'closed'}
                        data-floating={
                            floatingLabel !== undefined && (open || value !== null)
                                ? 'true'
                                : undefined
                        }
                        data-focused={floatingLabel !== undefined && open ? 'true' : undefined}
                    >
                        <div
                            {...fieldAria}
                            id={id}
                            role="combobox"
                            tabIndex={disabled ? -1 : 0}
                            aria-haspopup="listbox"
                            aria-label={
                                fieldAria['aria-label'] ?? reactNodeText(triggerLabel ?? actualPlaceholder)
                            }
                            aria-expanded={open}
                            aria-controls={listboxId}
                            aria-activedescendant={activeOptionId}
                            onKeyDown={handleKeyDown}
                        >
                            {floatingLabel !== undefined ? (
                                <FloatingFieldDecoration
                                    label={floatingLabel}
                                    color={floatingColor}
                                />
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
                                            clear();
                                        }}
                                    >
                                        <LuX size={14} />
                                    </button>
                                ) : null}
                                {showChevron ? <LuChevronsUpDown size={15} /> : null}
                            </span>
                        </div>
                    </Button>
                )
            }
            className="oui-combobox-content"
            align="start"
            sideOffset={4}
            matchTriggerWidth
            layoutMotion
            contentStyle={contentWidth === undefined ? undefined : { width: contentWidth }}
            collisionBoundary={collisionBoundary}
            disabled={disabled}
        >
            <div className="oui-combobox-search-wrap oui-paginated-combobox-search-wrap">
                <TextField
                    {...fieldAria}
                    ref={setSearchInputRef}
                    size={1}
                    placeholder={actualSearchPlaceholder}
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    onKeyDown={handleKeyDown}
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={open}
                    aria-controls={listboxId}
                    aria-activedescendant={activeOptionId}
                />
                {searchAction ? (
                    <Tooltip content={actualSearchActionLabel}>
                        <IconButton
                            size={1}
                            v="soft"
                            icon={<LuPlus size={12} />}
                            className="oui-combobox-search-action"
                            aria-label={actualSearchActionLabel}
                            disabled={searchAction.disabled}
                            onClick={() => {
                                setOpen(false);
                                searchAction.onClick(searchInput);
                            }}
                        />
                    </Tooltip>
                ) : null}
            </div>
            <div
                ref={setScrollNode}
                id={listboxId}
                role="listbox"
                className="oui-combobox-scroll"
                style={{ maxHeight, overflowAnchor: virtualModel.enabled ? 'none' : undefined }}
                tabIndex={-1}
                onKeyDown={handleKeyDown}
                onScroll={(event) => updateViewport(event.currentTarget)}
            >
                {isLoadingOptions ? (
                    <div className="oui-combobox-state">
                        <Spinner />
                        <span className="oui-visually-hidden">{actualLoadingText}</span>
                    </div>
                ) : items.length === 0 ? (
                    error ? null : <div className="oui-combobox-empty">{actualEmptyText}</div>
                ) : (
                    <div className="oui-combobox-options">
                        {virtualModel.before > 0 ? (
                            <div aria-hidden="true" style={{ height: virtualModel.before }} />
                        ) : null}
                        {virtualModel.items.map((item, renderedIndex) => {
                            const itemIndex = virtualModel.start + renderedIndex;
                            const itemId = itemIds[itemIndex]!;
                            const selected = isItemSelected?.(item) ?? selectedId === itemId;
                            const highlighted = highlightedId === itemId;
                            return (
                                <div
                                    key={itemId}
                                    className="oui-combobox-option"
                                    data-selected={selected ? 'true' : 'false'}
                                    data-highlighted={highlighted ? 'true' : 'false'}
                                    data-oui-paginated-combobox-value={itemId}
                                    onMouseEnter={() => navigation.setHighlightedValue(itemId)}
                                >
                                    <button
                                        type="button"
                                        id={`${listboxId}-option-${domId(itemId)}`}
                                        role="option"
                                        aria-selected={selected}
                                        aria-posinset={itemIndex + 1}
                                        aria-setsize={items.length}
                                        className="oui-combobox-option-main"
                                        onFocus={() => navigation.setHighlightedValue(itemId)}
                                        onClick={() => handleSelect(item)}
                                    >
                                        {renderOption(item)}
                                    </button>
                                    {selected ? (
                                        <LuCheck className="oui-combobox-check" size={15} />
                                    ) : null}
                                    {optionAction ? (
                                        <Tooltip content={optionAction.label(item)}>
                                            <button
                                                type="button"
                                                className="oui-combobox-option-action"
                                                aria-label={optionAction.label(item)}
                                                disabled={optionAction.disabled?.(item)}
                                                onPointerDown={(event) => {
                                                    event.preventDefault();
                                                    event.stopPropagation();
                                                }}
                                                onClick={(event) => {
                                                    event.preventDefault();
                                                    event.stopPropagation();
                                                    optionAction.onClick(item, close);
                                                }}
                                            >
                                                {optionAction.icon}
                                            </button>
                                        </Tooltip>
                                    ) : null}
                                </div>
                            );
                        })}
                        {virtualModel.after > 0 ? (
                            <div aria-hidden="true" style={{ height: virtualModel.after }} />
                        ) : null}
                        {hasNextPage && !error ? (
                            <div ref={sentinelRef} className="oui-combobox-sentinel" />
                        ) : null}
                        {loadingNext ? (
                            <div className="oui-combobox-next-loader">
                                <Spinner size={1} />
                            </div>
                        ) : null}
                    </div>
                )}
                {error ? (
                    <div className="oui-combobox-state" role="alert">
                        <span>{actualErrorText}</span>
                        <Button
                            size={1}
                            v="surface"
                            onClick={() => void fetchPage((lastPage?.page ?? 0) + 1)}
                        >
                            {actualRetryLabel}
                        </Button>
                    </div>
                ) : null}
            </div>
        </Popover>
    );
}

function firstOffsetAtOrAbove(offsets: readonly number[], position: number) {
    let left = 0;
    let right = offsets.length;
    while (left < right) {
        const middle = Math.floor((left + right) / 2);
        if (offsets[middle]! < position) left = middle + 1;
        else right = middle;
    }
    return left;
}

function cssAttr(value: string): string {
    return value.replace(/"/g, '\\"');
}

function domId(value: string) {
    return encodeURIComponent(value).replace(/%/g, '_');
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
