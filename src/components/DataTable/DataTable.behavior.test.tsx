import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { useState } from 'react';
import { renderToString } from 'react-dom/server';

import { setupDom } from '../../test-utils/dom.mts';

const restoreDom = setupDom();
const { act, cleanup, fireEvent, render, screen, within } = await import('@testing-library/react');
const { userEvent } = await import('@testing-library/user-event');

afterEach(cleanup);
after(restoreDom);

const { DataTable } = await import('./DataTable.js');
const { OverlayProvider } = await import('../Overlay/OverlayProvider.js');

test('select-all covers every row on the page, not only the virtual window', async () => {
    function Harness() {
        const [selected, setSelected] = useState<string[]>([]);
        return (
            <>
                <output aria-label="selected count">{selected.length}</output>
                <DataTable
                    rows={[{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]}
                    rowKey={(row) => row.id}
                    columns={[{ key: 'id', title: 'ID', render: (row) => row.id }]}
                    selectable
                    selectedRowKeys={selected}
                    onSelectedRowKeysChange={setSelected}
                    virtualized
                    virtualWindow={{ start: 0, end: 2, afterHeight: 88 }}
                />
            </>
        );
    }

    render(<Harness />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('checkbox', { name: 'Выбрать все строки' }));
    assert.equal(screen.getByRole('status', { name: 'selected count' }).textContent, '4');
});

test('keyboard state changes rerender only affected row boundaries', async () => {
    let renderCount = 0;
    const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const columns = [
        {
            key: 'id',
            title: 'ID',
            render: (row: { id: string }) => {
                renderCount += 1;
                return row.id;
            },
        },
    ];
    render(<DataTable rows={rows} rowKey={(row) => row.id} columns={columns} />);
    assert.equal(renderCount, 3);

    const grid = screen.getByRole('grid');
    grid.focus();
    const user = userEvent.setup();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    assert.equal(renderCount, 6);
});

const rows = [{ id: 'a' }, { id: 'b' }];
const rowKey = (row: { id: string }) => row.id;
const columns = [{ key: 'id', title: 'ID', sortable: true, render: rowKey }];

test('keys in nested controls act on the control instead of the active row', async () => {
    const clicked: string[] = [];
    const sorted: unknown[] = [];

    function Harness() {
        const [selected, setSelected] = useState<string[]>([]);
        return (
            <DataTable
                rows={rows}
                columns={columns}
                rowKey={rowKey}
                onSortChange={(sort) => sorted.push(sort)}
                onRowClick={(row) => clicked.push(row.id)}
                selectable
                selectedRowKeys={selected}
                onSelectedRowKeysChange={setSelected}
            />
        );
    }

    render(<Harness />);
    const user = userEvent.setup();
    screen.getByRole('grid').focus();
    await user.keyboard('{ArrowDown}');

    screen.getByRole('button', { name: 'ID' }).focus();
    await user.keyboard('{Enter}');
    assert.deepEqual(sorted, [{ key: 'id', direction: 'asc' }]);
    assert.deepEqual(clicked, []);

    const firstCheckbox = within(screen.getByText('a').closest('tr')!).getByRole('checkbox');
    const secondCheckbox = within(screen.getByText('b').closest('tr')!).getByRole('checkbox');
    secondCheckbox.focus();
    await user.keyboard(' ');
    assert.equal((firstCheckbox as HTMLInputElement).checked, false);
    assert.equal((secondCheckbox as HTMLInputElement).checked, true);
});

test('keyboard focus follows a keyed row after sorting and clears when the row is removed', async () => {
    const clicked: string[] = [];
    const table = (visibleRows: typeof rows, isLoading = false) => (
        <DataTable
            rows={visibleRows}
            columns={columns}
            rowKey={rowKey}
            isLoading={isLoading}
            onRowClick={(row) => clicked.push(row.id)}
        />
    );

    const view = render(table(rows));
    const grid = screen.getByRole('grid');
    grid.focus();
    const user = userEvent.setup();
    await user.keyboard('{ArrowDown}');

    view.rerender(table([{ id: 'b' }, { id: 'a' }]));
    const activeId = grid.getAttribute('aria-activedescendant');
    assert.equal(activeId, screen.getByText('a').closest('tr')?.id);
    await user.keyboard('{Enter}');
    assert.deepEqual(clicked, ['a']);

    view.rerender(table(rows, true));
    assert.equal(grid.getAttribute('aria-activedescendant'), null);
    await user.keyboard('{Enter}');
    assert.deepEqual(clicked, ['a']);

    view.rerender(table([{ id: 'b' }]));
    assert.equal(grid.getAttribute('aria-activedescendant'), null);
    await user.keyboard('{Enter}');
    assert.deepEqual(clicked, ['a']);
});

test('virtualized tables limit their initial render and observe viewport resize', () => {
    const manyRows = Array.from({ length: 1000 }, (_, index) => ({ id: String(index) }));
    let cellRenders = 0;
    const measuredColumns = [{
        key: 'id',
        title: 'ID',
        render: (row: { id: string }) => {
            cellRenders++;
            return row.id;
        },
    }];
    let viewportHeight = 220;
    const table = (
        <DataTable
            rows={manyRows}
            columns={measuredColumns}
            rowKey={rowKey}
            height={220}
            virtualized
            virtualOverscan={0}
            scrollRootRef={(node) => {
                if (node) Object.defineProperty(node, 'clientHeight', { get: () => viewportHeight });
            }}
        />
    );

    renderToString(table);
    assert.equal(cellRenders, 5);

    const resizeObserverDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'ResizeObserver')!;
    let notifyResize: (() => void) | undefined;
    class NotifyingResizeObserver extends ResizeObserver {
        constructor(callback: ResizeObserverCallback) {
            super(callback);
            notifyResize = () => callback([], this);
        }
    }
    Object.defineProperty(globalThis, 'ResizeObserver', { value: NotifyingResizeObserver });

    try {
        cellRenders = 0;
        render(table);
        const renderedRows = () => screen.getByRole('grid').querySelectorAll('tbody tr[id]').length;
        assert.equal(cellRenders, 5);
        assert.equal(renderedRows(), 5);
        const resize = notifyResize;
        assert.ok(resize);

        act(() => {
            viewportHeight = 440;
            resize();
        });
        assert.equal(renderedRows(), 10);
        assert.equal(cellRenders, 10);
    } finally {
        Object.defineProperty(globalThis, 'ResizeObserver', resizeObserverDescriptor);
    }
});

test('nested context menu actions receive the row they belong to', async () => {
    const invoked: string[] = [];
    render(
        <OverlayProvider>
            <DataTable
                rows={rows}
                columns={columns}
                rowKey={rowKey}
                rowContextMenuActions={() => [{
                    key: 'actions',
                    label: 'Actions',
                    children: [{
                        key: 'more',
                        label: 'More',
                        children: [{
                            key: 'open',
                            label: 'Open',
                            onSelect: (row) => invoked.push(row.id),
                        }],
                    }],
                }]}
            />
        </OverlayProvider>,
    );
    fireEvent.contextMenu(screen.getByText('b'), { clientX: 20, clientY: 20 });
    const user = userEvent.setup();
    await user.click(screen.getByRole('menuitem', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'More' }));
    await user.click(screen.getByRole('menuitem', { name: 'Open' }));
    assert.deepEqual(invoked, ['b']);
});
