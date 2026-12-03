import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { setupDom } from '../../test-utils/dom.mts';

const restoreDom = setupDom();
const { act, cleanup, render, screen, waitFor } = await import('@testing-library/react');
const { userEvent } = await import('@testing-library/user-event');

Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: () => undefined,
});

afterEach(cleanup);
after(restoreDom);

const { OrcestrUiProvider } = await import('../../provider/OrcestrUiProvider.js');
const { Field } = await import('../Field/Field.js');
const { PaginatedCombobox } = await import('./PaginatedCombobox.js');
const { ReactQueryPaginatedCombobox } = await import('./PaginatedComboboxReactQueryAdapter.js');

for (const finalItems of [['Later option'], []]) {
    test(`empty lookup pages keep loading until ${finalItems.length ? 'options appear' : 'the last page'}`, async () => {
        const requested: number[] = [];
        render(<OrcestrUiProvider locale="en">
            <PaginatedCombobox<string> value={null} onChange={() => {}}
                getItemId={item => item} renderOption={item => item} renderSelectedLabel={item => item}
                emptyText="No matching options"
                loadPage={async (page) => {
                    requested.push(page);
                    return { page, items: page < 3 ? [] : finalItems, has_next: page < 3 };
                }}
            />
        </OrcestrUiProvider>);
        await userEvent.click(screen.getByRole('combobox', { name: 'Not selected' }));
        await screen.findByText(finalItems[0] ?? 'No matching options');
        assert.deepEqual(requested, [1, 2, 3]);
    });
}

for (const cached of [false, true]) {
    test(`a repeated page stops loading and can be retried (cached=${cached})`, async (t) => {
        const requested: number[] = [];
        let repeatFirstPage = true;
        const props = {
            value: null,
            onChange: () => {},
            getItemId: (item: string) => item,
            renderOption: (item: string) => item,
            renderSelectedLabel: (item: string) => item,
            errorText: 'Lookup failed',
            retryLabel: 'Retry lookup',
            loadPage: async (page: number) => {
                requested.push(page);
                if (page === 1 || repeatFirstPage) return { page: 1, items: [], has_next: true };
                return { page, items: ['Found option'], has_next: false };
            },
        };
        const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
        t.after(() => client.clear());
        render(<OrcestrUiProvider locale="en">
            {cached ? (
                <QueryClientProvider client={client}>
                    <ReactQueryPaginatedCombobox<string> {...props} queryKey={['repeated-page']} />
                </QueryClientProvider>
            ) : <PaginatedCombobox<string> {...props} />}
        </OrcestrUiProvider>);
        await userEvent.click(screen.getByRole('combobox', { name: 'Not selected' }));
        await screen.findByText('Lookup failed');
        assert.deepEqual(requested, [1, 2]);

        repeatFirstPage = false;
        await userEvent.click(screen.getByText('Retry lookup'));
        await screen.findByText('Found option');
        assert.deepEqual(requested, [1, 2, 2]);
    });
}

test('changing the active query key starts at page one and ignores a pending old page', async (t) => {
    const observers = new Map<Element, IntersectionObserverCallback>();
    class Observer {
        constructor(private readonly callback: IntersectionObserverCallback) {}
        observe(target: Element) { observers.set(target, this.callback); }
        disconnect() {
            for (const [target, callback] of observers) {
                if (callback === this.callback) observers.delete(target);
            }
        }
    }
    const originalObserver = Object.getOwnPropertyDescriptor(globalThis, 'IntersectionObserver');
    Object.defineProperty(globalThis, 'IntersectionObserver', { configurable: true, value: Observer });
    t.after(() => {
        if (originalObserver) Object.defineProperty(globalThis, 'IntersectionObserver', originalObserver);
        else Reflect.deleteProperty(globalThis, 'IntersectionObserver');
    });

    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
    t.after(() => client.clear());
    const requested: string[] = [];
    let resolveOldPage!: () => void;
    const oldPage = new Promise<void>((resolve) => { resolveOldPage = resolve; });
    const getItemId = (item: string) => item;
    const renderValue = (item: string) => item;
    const view = (tenant: string, scope = { tenant, category: 'carriers' }) => (
        <QueryClientProvider client={client}>
            <OrcestrUiProvider locale="en">
                <ReactQueryPaginatedCombobox<string> queryKey={['lookup', scope]}
                    value={null} onChange={() => {}} getItemId={getItemId}
                    renderOption={renderValue} renderSelectedLabel={renderValue}
                    loadPage={async (page) => {
                        const item = `${tenant}-${page}`;
                        requested.push(item);
                        if (item === 'A-2') await oldPage;
                        return { items: [item], page, has_next: page === 1 };
                    }}
                />
            </OrcestrUiProvider>
        </QueryClientProvider>
    );
    const { rerender } = render(view('A'));
    await userEvent.click(screen.getByRole('combobox', { name: 'Not selected' }));
    await screen.findByText('A-1');
    rerender(view('A', { category: 'carriers', tenant: 'A' }));
    assert.deepEqual(requested, ['A-1']);

    const intersect = async () => {
        await waitFor(() => assert.equal(observers.size, 1));
        const [target, callback] = [...observers][0]!;
        await act(async () => callback([{ isIntersecting: true, target } as IntersectionObserverEntry], {} as IntersectionObserver));
    };
    await intersect();
    assert.deepEqual(requested, ['A-1', 'A-2']);
    rerender(view('B'));
    assert.equal(screen.queryByText('A-1'), null);
    await screen.findByText('B-1');
    await act(async () => resolveOldPage());
    assert.equal(screen.queryByText('A-2'), null);
    await intersect();
    await screen.findByText('B-2');
    assert.deepEqual(requested, ['A-1', 'A-2', 'B-1', 'B-2']);
});

test('field naming is available on both the trigger and search, and option actions keep Enter', async (t) => {
    t.mock.method(HTMLElement.prototype, 'getBoundingClientRect', () => new window.DOMRect(20, 20, 260, 32));
    const selected: string[] = [];
    const actions: string[] = [];
    const user = userEvent.setup();
    render(<OrcestrUiProvider locale="en">
        <Field label="Carrier" error="Required carrier" required>
            <PaginatedCombobox<string> value={null} onChange={item => { if (item) selected.push(item); }}
                getItemId={item => item} renderOption={item => item} renderSelectedLabel={item => item}
                loadPage={async () => ({ items: ['Alpha', 'Beta'], page: 1, has_next: false })}
                optionAction={{ label: item => `Edit ${item}`, icon: '+', onClick: item => actions.push(item) }}
            />
        </Field>
    </OrcestrUiProvider>);
    const trigger = screen.getByRole('combobox', { name: 'Carrier', description: 'Required carrier' });
    assert.ok(trigger.id);
    assert.equal(trigger.getAttribute('aria-invalid'), 'true');
    assert.equal(trigger.getAttribute('aria-required'), 'true');
    await user.click(trigger);
    const search = await screen.findByPlaceholderText('Search');
    assert.equal(search.getAttribute('aria-labelledby'), trigger.getAttribute('aria-labelledby'));
    assert.equal(search.getAttribute('aria-describedby'), trigger.getAttribute('aria-describedby'));
    assert.equal(search.getAttribute('aria-invalid'), 'true');
    const action = await screen.findByRole('button', { name: 'Edit Beta', hidden: true });
    await act(async () => action.focus());
    await user.keyboard('{Enter}');
    assert.deepEqual(actions, ['Beta']);
    assert.deepEqual(selected, []);
    const option = screen.getByText('Beta');
    await act(async () => option.focus());
    await user.keyboard('{Enter}');
    assert.deepEqual(selected, ['Beta']);
});

test('scrolling a virtual list touches only the rendered window', async () => {
    const items = Array.from({ length: 10_000 }, (_, index) => index + 1);
    let idCalls = 0;
    render(<OrcestrUiProvider locale="en">
        <PaginatedCombobox<number> value={null} onChange={() => {}}
            getItemId={item => { idCalls += 1; return item; }}
            renderOption={item => `Item ${item}`} renderSelectedLabel={item => `Item ${item}`}
            loadPage={async () => ({ items, page: 1, has_next: false })}
        />
    </OrcestrUiProvider>);
    await userEvent.click(screen.getByRole('combobox', { name: 'Not selected' }));
    await screen.findByText('Item 1');
    const list = screen.getByRole('listbox', { hidden: true });
    idCalls = 0;
    list.scrollTop = 200_000;
    await act(async () => list.dispatchEvent(new Event('scroll')));
    assert.ok(list.querySelector('[aria-posinset="5001"]'));
    assert.ok(list.querySelectorAll('[role="option"]').length < 30);
    assert.ok(idCalls < 30, `scroll called getItemId ${idCalls} times`);
});

test('a wide dropdown uses viewport sizing outside a clipped table', async () => {
    const viewportWidth = window.innerWidth;
    render(<OrcestrUiProvider locale='en'>
        <div data-table-clip='true' style={{overflow: 'auto', width: 220}}>
            <PaginatedCombobox<{id: number}>
                value={null} onChange={() => {}} getItemId={item => item.id}
                renderOption={() => 'RTX-4060-TI-16 · NVIDIA RTX 4060 Ti 16GB'} renderSelectedLabel={() => 'RTX-4060-TI-16'}
                contentWidth={520} collisionBoundary='viewport'
                loadPage={async () => ({items: [{id: 1}], page: 1, has_next: false})}
            />
        </div>
    </OrcestrUiProvider>);
    await userEvent.click(screen.getByRole('combobox', {name: 'Not selected'}));
    await screen.findByRole('option', {hidden: true});
    const popup = document.querySelector<HTMLElement>('.oui-combobox-content');
    assert.ok(popup);
    await waitFor(() => assert.equal(popup.style.maxWidth, `${viewportWidth - 16}px`));
    assert.equal(popup.style.width, '520px');
});

test('layout shifts during pagination do not repeatedly update the virtual list', async (t) => {
    const observers = new Map<Element, IntersectionObserverCallback>();
    class Observer {
        constructor(private readonly callback: IntersectionObserverCallback) {}
        observe(target: Element) { observers.set(target, this.callback); }
        disconnect() {
            for (const [target, callback] of observers) {
                if (callback === this.callback) observers.delete(target);
            }
        }
    }
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'IntersectionObserver');
    Object.defineProperty(globalThis, 'IntersectionObserver', { configurable: true, value: Observer });
    t.after(() => {
        if (previous) Object.defineProperty(globalThis, 'IntersectionObserver', previous);
        else Reflect.deleteProperty(globalThis, 'IntersectionObserver');
    });
    const requestedPages: number[] = [];
    const selected: number[] = [];
    const user = userEvent.setup();
    render(<OrcestrUiProvider locale="en">
        <PaginatedCombobox<{id: number}> value={null} onChange={item => { if (item) selected.push(item.id); }}
            getItemId={item => item.id} renderOption={item => `Carrier ${item.id}`} renderSelectedLabel={item => item.id}
            loadPage={async page => {
                requestedPages.push(page);
                return { items: Array.from({length: 50}, (_, index) => ({id: (page - 1) * 50 + index + 1})),
                    page, has_next: page < 3 };
            }} />
    </OrcestrUiProvider>);
    await user.click(screen.getByRole('combobox', {name: 'Not selected'}));
    await screen.findByText('Carrier 50');
    const list = screen.getByRole('listbox', {hidden: true});
    let scrollTop = 0;
    let layoutShifting = false;
    Object.defineProperty(list, 'scrollTop', {
        configurable: true,
        get: () => {
            if (!layoutShifting) return scrollTop;
            // Model scroll anchoring changing the measured offset when the window of rows is replaced.
            const first = list.querySelector('[role="option"]')?.getAttribute('aria-posinset');
            return first === '1' ? 1760 : 0;
        },
    });
    const intersect = async () => {
        await waitFor(() => assert.equal(observers.size, 1));
        const [target, callback] = [...observers][0]!;
        await act(async () => callback([{isIntersecting: true, target} as IntersectionObserverEntry], {} as IntersectionObserver));
    };
    layoutShifting = true;
    await intersect();
    layoutShifting = false;
    assert.equal(list.querySelector('[role="option"]')?.getAttribute('aria-setsize'), '100');

    scrollTop = 3800;
    await act(async () => list.dispatchEvent(new Event('scroll')));
    await intersect();
    scrollTop = 5600;
    await act(async () => list.dispatchEvent(new Event('scroll')));
    await user.click(await screen.findByText('Carrier 150'));
    assert.deepEqual(requestedPages, [1, 2, 3]);
    assert.deepEqual(selected, [150]);
});

for (const retry of [false, true]) test(`failed next page preserves selectable rows; retry=${retry}`, async () => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'IntersectionObserver');
    const observers: Array<{ target: Element | null; callback: IntersectionObserverCallback }> = [];
    class Observer {
        state: (typeof observers)[number];
        constructor(callback: IntersectionObserverCallback) {
            this.state = { target: null, callback };
            observers.push(this.state);
        }
        observe(target: Element) { this.state.target = target; }
        disconnect() { this.state.target = null; }
        unobserve() { this.state.target = null; }
    }
    Object.defineProperty(globalThis, 'IntersectionObserver', { configurable: true, value: Observer });
    const calls: number[] = [];
    const selected: number[] = [];
    let fail = true;
    const user = userEvent.setup();
    const view = render(
        <OrcestrUiProvider locale="en">
            <PaginatedCombobox
                value={null}
                onChange={(item: { id: number } | null) => { if (item) selected.push(item.id); }}
                getItemId={(item) => item.id}
                renderOption={(item) => `Item ${item.id}`}
                renderSelectedLabel={(item) => `Item ${item.id}`}
                retryLabel="Retry page"
                loadPage={async (page) => {
                    calls.push(page);
                    if (page === 2 && fail) throw new Error('Unavailable');
                    return { items: [{ id: page * 2 - 1 }, { id: page * 2 }], page, has_next: page === 1 };
                }}
            />
        </OrcestrUiProvider>,
    );
    try {
        await user.click(screen.getByRole('combobox', { name: 'Not selected' }));
        await screen.findByText('Item 2');
        await waitFor(() => assert.ok(observers.some((observer) => observer.target)));
        const observer = observers.find((item) => item.target)!;
        await act(async () => observer.callback(
            [{ isIntersecting: true, target: observer.target! } as IntersectionObserverEntry],
            {} as IntersectionObserver,
        ));
        await screen.findByRole('alert', { hidden: true });
        assert.equal(screen.getAllByRole('option', { hidden: true }).length, 2);
        assert.ok(observers.every((item) => item.target === null));
        assert.deepEqual(calls, [1, 2]);
        if (retry) {
            await user.click(screen.getByText('Retry page'));
            await screen.findByRole('alert', { hidden: true });
            assert.equal(screen.getAllByRole('option', { hidden: true }).length, 2);
            fail = false;
            await user.click(screen.getByText('Retry page'));
            await screen.findByText('Item 4');
            assert.deepEqual(screen.getAllByRole('option', { hidden: true }).map((item) => item.textContent), ['Item 1', 'Item 2', 'Item 3', 'Item 4']);
            assert.deepEqual(calls, [1, 2, 2, 2]);
            assert.equal(screen.queryByRole('alert', { hidden: true }), null);
        }
        await user.click(screen.getByText('Item 2'));
        assert.deepEqual(selected, [2]);
    } finally {
        view.unmount();
        if (previous) Object.defineProperty(globalThis, 'IntersectionObserver', previous);
        else Reflect.deleteProperty(globalThis, 'IntersectionObserver');
    }
});

test('new searches abort stale requests and pass pageSize to the loader', async () => {
    const calls: Array<{ search: string; pageSize?: number }> = [];
    const aborted: string[] = [];
    const user = userEvent.setup();
    render(
        <OrcestrUiProvider locale="en">
            <PaginatedCombobox
                value={null}
                onChange={() => undefined}
                pageSize={25}
                debounceMs={0}
                getItemId={(item: { id: number }) => item.id}
                renderOption={(item) => item.id}
                renderSelectedLabel={(item) => item.id}
                loadPage={(_page, search, { signal, pageSize }) =>
                    new Promise((resolve, reject) => {
                        calls.push({ search, pageSize });
                        signal.addEventListener('abort', () => {
                            aborted.push(search);
                            reject(new DOMException('Aborted', 'AbortError'));
                        });
                        if (search === 'x') {
                            resolve({ items: [], page: 1, has_next: false });
                        }
                    })
                }
            />
        </OrcestrUiProvider>,
    );

    await user.click(screen.getByRole('combobox', { name: 'Not selected' }));
    const search = await screen.findByPlaceholderText('Search');
    await waitFor(() => assert.ok(calls.some((call) => call.search === '')));
    await user.type(search, 'x');
    await waitFor(() => assert.ok(calls.some((call) => call.search === 'x')));
    await screen.findByText('No options');

    assert.ok(aborted.includes(''));
    assert.ok(calls.every((call) => call.pageSize === 25));
});

test('changing an inline loader identity does not reset an open result list', async () => {
    const calls: number[] = [];
    const user = userEvent.setup();
    const load = async (page: number) => {
        calls.push(page);
        return { items: [{ id: 1 }, { id: 2 }], page: 1, has_next: false };
    };
    const view = render(
        <OrcestrUiProvider locale="en">
            <PaginatedCombobox
                value={null}
                onChange={() => undefined}
                debounceMs={0}
                getItemId={(item: { id: number }) => item.id}
                renderOption={(item) => `Item ${item.id}`}
                renderSelectedLabel={(item) => `Item ${item.id}`}
                loadPage={(page) => load(page)}
            />
        </OrcestrUiProvider>,
    );

    await user.click(screen.getByRole('combobox', { name: 'Not selected' }));
    await screen.findByText('Item 2');
    const callsAfterOpen = calls.length;

    view.rerender(
        <OrcestrUiProvider locale="en">
            <PaginatedCombobox
                value={null}
                onChange={() => undefined}
                debounceMs={0}
                getItemId={(item: { id: number }) => item.id}
                renderOption={(item) => `Item ${item.id}`}
                renderSelectedLabel={(item) => `Item ${item.id}`}
                loadPage={(page) => load(page)}
            />
        </OrcestrUiProvider>,
    );

    assert.ok(screen.getByText('Item 2'));
    assert.equal(calls.length, callsAfterOpen);
});
