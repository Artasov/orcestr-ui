import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { setupDom } from '../../test-utils/dom.mts';

const restoreDom = setupDom();
const { cleanup, fireEvent, render, screen, waitFor } = await import('@testing-library/react');
const { OrcestrUiProvider } = await import('../../provider/OrcestrUiProvider.js');
const { ActionDropdownMenu } = await import('../ActionMenu/ActionMenu.js');
const { ContextMenu } = await import('../ContextMenu/ContextMenu.js');
const { Menu, MenuContent } = await import('./Menu.js');

test('keyboard navigation exposes a disabled action explanation without allowing activation', async (context) => {
    context.mock.method(HTMLElement.prototype, 'getBoundingClientRect', () => new window.DOMRect(20, 20, 180, 65));
    const selected: string[] = [];
    render(
        <OrcestrUiProvider>
            <Menu trigger={<button>Actions</button>} items={[
                { key: 'edit', label: 'Edit', onSelect: () => selected.push('edit') },
                { key: 'delete', label: 'Delete', disabled: true, info: 'A payment exists.', onSelect: () => selected.push('delete') },
            ]} />
        </OrcestrUiProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
    const menu = await screen.findByRole('menu');
    const action = screen.getByRole('menuitem', { name: 'Delete', description: 'A payment exists.' });
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    assert.equal(menu.getAttribute('aria-activedescendant'), action.id);
    assert.equal((await screen.findByRole('tooltip')).textContent, 'A payment exists.');

    fireEvent.keyDown(menu, { key: 'Enter' });
    assert.deepEqual(selected, []);
    assert.equal(document.activeElement, menu);
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    fireEvent.keyDown(menu, { key: 'Enter' });
    assert.deepEqual(selected, ['edit']);
});

afterEach(cleanup);
after(restoreDom);

test('menu separators occupy their own spacing slot and do not interrupt keyboard actions', () => {
    let selected = '';
    let closed = 0;
    const view = render(
        <MenuContent
            items={[
                { key: 'copy', label: 'Copy', separatorBefore: true },
                { key: 'paste', label: 'Paste', separatorBefore: true, onSelect: () => { selected = 'paste'; } },
            ]}
            close={() => { closed++; }}
            requestConfirmation={() => {}}
        />,
    );
    const menu = view.getByRole('menu');
    const separator = view.getByRole('separator');
    assert.equal(menu.firstElementChild?.textContent, 'Copy', 'A section boundary never adds a leading separator.');
    assert.equal(separator.parentElement, menu, 'Equal list gaps surround both sides of each separator.');
    assert.equal(separator.previousElementSibling?.textContent, 'Copy');
    assert.equal(separator.nextElementSibling?.textContent, 'Paste');
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    fireEvent.keyDown(menu, { key: 'Enter' });
    assert.equal(selected, 'paste');
    assert.equal(closed, 1);
});

test('action dropdown creates a localized standard trigger and preserves a custom trigger', () => {
    const view = render(
        <OrcestrUiProvider locale="ru">
            <ActionDropdownMenu items={[{ key: 'open', label: 'Открыть' }]} />
            <ActionDropdownMenu orientation="vertical" ariaLabel="Vertical actions"
                items={[{ key: 'open', label: 'Открыть' }]} />
            <ActionDropdownMenu orientation="vertical" items={[]} trigger={<button>Custom trigger</button>} />
            <ActionDropdownMenu items={[]} ariaLabel="Empty actions" />
        </OrcestrUiProvider>,
    );
    const trigger = view.getByRole('button', { name: 'Действия' });
    assert.equal(trigger.getAttribute('aria-haspopup'), 'menu');
    assert.equal(trigger.getAttribute('aria-expanded'), 'false');
    const vertical = view.getByRole('button', { name: 'Vertical actions' });
    assert.deepEqual([...trigger.querySelectorAll('svg circle')].map((dot) => dot.getAttribute('cy')),
        ['12', '12', '12']);
    assert.deepEqual([...vertical.querySelectorAll('svg circle')].map((dot) => dot.getAttribute('cx')),
        ['12', '12', '12']);
    assert.equal(view.getByRole('button', { name: 'Custom trigger' }).querySelector('svg'), null);
    assert.equal(view.queryByRole('button', { name: 'Empty actions' }), null);
});

test('nested menus open with keyboard, return focus each level and run the chosen item', async () => {
    const selections: string[] = [];
    render(
        <OrcestrUiProvider locale="en">
            <ActionDropdownMenu testId="actions" items={[
                { key: 'export', label: 'Export', children: [
                    { key: 'locked', label: 'Locked', disabled: true },
                    { key: 'formats', label: 'Formats', children: [
                        { key: 'csv', label: 'CSV', onSelect: () => selections.push('csv') },
                    ] },
                    { key: 'pdf', label: 'PDF', onSelect: () => selections.push('pdf') },
                ] },
            ]} />
        </OrcestrUiProvider>,
    );

    const trigger = screen.getByRole('button', { name: 'Actions' });
    trigger.focus();
    fireEvent.click(trigger);
    const root = await screen.findByTestId('actions-list');
    assert.equal(document.activeElement, root);
    fireEvent.keyDown(root, { key: 'ArrowDown' });
    const parent = screen.getByRole('menuitem', { name: 'Export' });
    assert.equal(root.getAttribute('aria-activedescendant'), parent.id);
    fireEvent.keyDown(root, { key: 'ArrowRight' });
    const child = await screen.findByRole('menu', { name: 'Export' });
    assert.equal(document.activeElement, child);
    const formats = screen.getByRole('menuitem', { name: 'Formats' });
    assert.equal(child.getAttribute('aria-activedescendant'), formats.id, 'Disabled rows are skipped.');
    fireEvent.keyDown(child, { key: ' ' });
    const grandchild = await screen.findByRole('menu', { name: 'Formats' });
    assert.equal(document.activeElement, grandchild);
    fireEvent.keyDown(grandchild, { key: 'ArrowLeft' });
    assert.equal(document.activeElement, child);
    assert.equal(formats.getAttribute('aria-expanded'), 'false');
    fireEvent.keyDown(child, { key: 'Escape' });
    assert.equal(document.activeElement, root);
    assert.equal(parent.getAttribute('aria-expanded'), 'false');
    assert.equal(trigger.getAttribute('aria-expanded'), 'true');

    fireEvent.keyDown(root, { key: 'Enter' });
    const reopened = await screen.findByRole('menu', { name: 'Export' });
    fireEvent.keyDown(reopened, { key: 'End' });
    fireEvent.keyDown(reopened, { key: 'Enter' });
    assert.deepEqual(selections, ['pdf']);
    assert.equal(trigger.getAttribute('aria-expanded'), 'false');
    await waitFor(() => assert.equal(document.activeElement, trigger));
});

test('desktop submenu preserves hover and supports click activation without hover', async () => {
    render(<MenuContent
        items={[
            { key: 'export', label: 'Export', children: [{ key: 'csv', label: 'CSV' }] },
            { key: 'share', label: 'Share', children: [{ key: 'public', label: 'Public' }] },
        ]}
        close={() => {}}
        requestConfirmation={() => {}}
    />);
    const parent = screen.getByRole('menuitem', { name: 'Export' });
    const root = screen.getByRole('menu');
    fireEvent.mouseEnter(parent);
    const hovered = await screen.findByRole('menu', { name: 'Export' });
    assert.ok(hovered.closest('.oui-menu-subcontent'));
    assert.equal(document.activeElement, root);
    fireEvent.mouseLeave(parent);
    assert.equal(parent.getAttribute('aria-expanded'), 'false');
    fireEvent.click(parent);
    const activated = await screen.findByRole('menu', { name: 'Export' });
    assert.equal(document.activeElement, activated);
    fireEvent.mouseEnter(screen.getByRole('menuitem', { name: 'Share' }));
    assert.ok(await screen.findByRole('menu', { name: 'Share' }));
    assert.equal(parent.getAttribute('aria-expanded'), 'false');
    assert.equal(document.activeElement, root);
});

test('coarse pointers open an inline submenu with a tap', async (t) => {
    const originalMatchMedia = window.matchMedia;
    t.mock.method(window, 'matchMedia', (query: string) => ({
        ...originalMatchMedia(query),
        matches: query.includes('(pointer: coarse)'),
    }));
    render(<MenuContent
        items={[{ key: 'export', label: 'Export', children: [{ key: 'csv', label: 'CSV' }] }]}
        close={() => {}}
        requestConfirmation={() => {}}
    />);
    const parent = screen.getByRole('menuitem', { name: 'Export' });
    fireEvent.click(parent);
    const child = await screen.findByRole('menu', { name: 'Export' });
    assert.ok(child.closest('.oui-menu-inline-subitems'));
    assert.equal(document.activeElement, child);
    fireEvent.keyDown(child, { key: 'Escape' });
    assert.equal(parent.getAttribute('aria-expanded'), 'false');
});

test('context menu Escape returns to its parent menu and then to its trigger', async () => {
    render(<OrcestrUiProvider>
        <ContextMenu items={[{ key: 'export', label: 'Export', children: [{ key: 'csv', label: 'CSV' }] }]}>
            <button>Resource</button>
        </ContextMenu>
    </OrcestrUiProvider>);
    const trigger = screen.getByRole('button', { name: 'Resource' });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'F10', shiftKey: true });
    const root = await screen.findByRole('menu');
    fireEvent.keyDown(root, { key: 'ArrowDown' });
    fireEvent.keyDown(root, { key: 'ArrowRight' });
    const child = await screen.findByRole('menu', { name: 'Export' });
    fireEvent.keyDown(child, { key: 'Escape' });
    assert.equal(document.activeElement, root);
    fireEvent.keyDown(root, { key: 'Escape' });
    assert.equal(screen.queryByRole('menu'), null);
    assert.equal(document.activeElement, trigger);
});
