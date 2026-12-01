import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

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
const { PaginatedCombobox } = await import('./PaginatedCombobox.js');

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
