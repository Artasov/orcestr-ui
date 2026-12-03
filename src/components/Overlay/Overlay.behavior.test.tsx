import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { setupDom } from '../../test-utils/dom.mts';

const restoreDom = setupDom();
const { cleanup, fireEvent, render, screen, waitFor } = await import('@testing-library/react');
const { useState } = await import('react');

afterEach(cleanup);
after(restoreDom);

const { AppShell } = await import('../AppShell/AppShell.js');
const { Dialog } = await import('../Dialog/Dialog.js');
const { Drawer } = await import('../Drawer/Drawer.js');
const { Menu } = await import('../Menu/Menu.js');
const { Modal } = await import('../Modal/Modal.js');
const { SpecialModal } = await import('../SpecialModal/SpecialModal.js');
const { OrcestrUiProvider } = await import('../../provider/OrcestrUiProvider.js');

test('a modal opened after mount moves focus, isolates the background, and restores focus on close', async () => {
    function Harness() {
        const [open, setOpen] = useState(false);
        return (
            <OrcestrUiProvider>
                <button onClick={() => setOpen(true)}>Open editor</button>
                <Modal open={open} onOpenChange={setOpen} animationDuration={60} ariaLabel="Editor">
                    <button>Editor control</button>
                </Modal>
            </OrcestrUiProvider>
        );
    }

    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Open editor' });
    trigger.focus();
    fireEvent.click(trigger);
    const control = await screen.findByRole('button', { name: 'Editor control' });
    assert.equal(document.activeElement, control);
    assert.equal(trigger.inert, true);
    assert.equal(trigger.getAttribute('aria-hidden'), 'true');

    fireEvent.keyDown(control, { key: 'Escape' });
    assert.equal(document.activeElement, trigger);
    assert.equal(trigger.getAttribute('aria-hidden'), null);
    assert.equal(control.closest('[data-oui-layer-index]')?.hasAttribute('inert'), true);
    await waitFor(() => assert.equal(control.isConnected, false));
});

test('Escape closes the active dialog above a Drawer and respects its cancellation callback', async () => {
    const closed: string[] = [];
    let preventClose = true;

    function Harness() {
        const [drawerOpen, setDrawerOpen] = useState(true);
        const [dialogOpen, setDialogOpen] = useState(false);
        return (
            <OrcestrUiProvider>
                <Drawer open={drawerOpen} title="Outer drawer" onOpenChange={(open) => {
                    if (!open) closed.push('drawer');
                    setDrawerOpen(open);
                }}>
                    <button onClick={() => setDialogOpen(true)}>Open nested dialog</button>
                    <Dialog.Root open={dialogOpen} onOpenChange={(open) => {
                        if (!open) closed.push('dialog');
                        setDialogOpen(open);
                    }}>
                        <Dialog.Content onEscapeKeyDown={(event) => {
                            if (preventClose) event.preventDefault();
                        }}>
                            <Dialog.Title>Inner dialog</Dialog.Title>
                            <button>Inner control</button>
                        </Dialog.Content>
                    </Dialog.Root>
                </Drawer>
            </OrcestrUiProvider>
        );
    }

    render(<Harness />);
    const trigger = await screen.findByRole('button', { name: 'Open nested dialog' });
    trigger.focus();
    fireEvent.click(trigger);
    const control = await screen.findByRole('button', { name: 'Inner control' });
    assert.equal(document.activeElement, control);

    fireEvent.keyDown(control, { key: 'Escape' });
    assert.deepEqual(closed, []);
    preventClose = false;
    fireEvent.keyDown(control, { key: 'Escape' });
    assert.deepEqual(closed, ['dialog']);
    assert.equal(document.activeElement, trigger);
    fireEvent.keyDown(trigger, { key: 'Escape' });
    assert.deepEqual(closed, ['dialog', 'drawer']);
});

test('two layers initially open in the body give the nested dialog focus and Escape priority', async () => {
    const closed: string[] = [];

    function Harness() {
        const [open, setOpen] = useState(true);
        return (
            <OrcestrUiProvider portalContainer={null}>
                <Drawer defaultOpen title="Drawer" showCloseButton={false} onOpenChange={() => closed.push('drawer')}>
                    <button>Drawer control</button>
                    <Modal open={open} ariaLabel="Nested dialog" onOpenChange={(next) => {
                        closed.push('dialog');
                        setOpen(next);
                    }}>
                        <button>Nested control</button>
                    </Modal>
                </Drawer>
            </OrcestrUiProvider>
        );
    }

    render(<Harness />);
    const control = await screen.findByRole('button', { name: 'Nested control' });
    assert.equal(document.activeElement, control);
    assert.equal(screen.queryByRole('button', { name: 'Drawer control' }), null);
    fireEvent.keyDown(control, { key: 'Escape' });
    assert.deepEqual(closed, ['dialog']);
    assert.equal(document.activeElement, screen.getByRole('button', { name: 'Drawer control' }));
});

for (const target of ['provider', 'body', 'custom'] as const) {
    test(`a menu in a modal accepts keyboard focus with the ${target} portal container`, async (context) => {
        context.mock.method(HTMLElement.prototype, 'getBoundingClientRect', () => new window.DOMRect(20, 20, 180, 65));
        const custom = target === 'custom' ? document.body.appendChild(document.createElement('div')) : undefined;
        context.after(() => custom?.remove());
        const portalContainer = target === 'body' ? null : custom;
        render(
            <OrcestrUiProvider portalContainer={portalContainer}>
                <Modal open onOpenChange={() => assert.fail('Escape must first close the menu')} ariaLabel="Editor">
                    <Menu trigger={<button>Actions</button>} items={[{ key: 'rename', label: 'Rename' }]} />
                </Modal>
            </OrcestrUiProvider>
        );
        const trigger = await screen.findByRole('button', { name: 'Actions' });
        fireEvent.click(trigger);
        const menu = await screen.findByRole('menu');
        assert.equal(document.activeElement, menu);
        fireEvent.keyDown(menu, { key: 'Escape' });
        assert.equal(document.activeElement, trigger);
    });
}

test('empty modal receives focus and makes background inert', async () => {
    render(
        <OrcestrUiProvider>
            <button type="button">Background</button>
            <Modal open onOpenChange={() => undefined} ariaLabel="Example dialog">
                Plain content
            </Modal>
        </OrcestrUiProvider>,
    );

    const dialog = await screen.findByRole('dialog', { name: 'Example dialog' });
    await waitFor(() => assert.equal(document.activeElement, dialog));
    const background = screen.getByText('Background');
    assert.equal(background.getAttribute('aria-hidden'), 'true');
    assert.equal(background.inert, true);
});

test('modal autofocus can be cancelled by the public event', async () => {
    let prevented = false;
    render(
        <OrcestrUiProvider>
            <Modal
                open
                onOpenChange={() => undefined}
                ariaLabel="Cancelled focus"
                onOpenAutoFocus={(event) => {
                    event.preventDefault();
                    prevented = true;
                }}
            >
                <button type="button">Inside</button>
            </Modal>
        </OrcestrUiProvider>,
    );

    await screen.findByRole('dialog', { name: 'Cancelled focus' });
    assert.equal(prevented, true);
    assert.notEqual(document.activeElement, screen.getByRole('button', { name: 'Inside' }));
});

test('SpecialModal.Close requests closing the owning modal', async () => {
    const changes: boolean[] = [];
    render(
        <OrcestrUiProvider>
            <SpecialModal
                open
                onOpenChange={(open) => changes.push(open)}
                ariaLabel="Closable dialog"
            >
                <SpecialModal.Header actions={<SpecialModal.Close aria-label="Close" />} />
                <SpecialModal.Body>Content</SpecialModal.Body>
            </SpecialModal>
        </OrcestrUiProvider>,
    );

    await screen.findByRole('dialog', { name: 'Closable dialog' });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    assert.deepEqual(changes, [false]);
});

test('Dialog compound parts do not replace Modal or SpecialModal close buttons', async () => {
    assert.notEqual(Dialog, Modal);
    assert.equal(Modal.Close.name, 'ModalClose');

    const changes: boolean[] = [];
    render(
        <OrcestrUiProvider>
            <SpecialModal
                open
                onOpenChange={(open) => changes.push(open)}
                ariaLabel="Close remains a button"
            >
                <SpecialModal.Header actions={<SpecialModal.Close aria-label="Close preview" />} />
            </SpecialModal>
        </OrcestrUiProvider>,
    );

    const close = await screen.findByRole('button', { name: 'Close preview' });
    assert.equal(close.tagName, 'BUTTON');
    fireEvent.click(close);
    assert.deepEqual(changes, [false]);
});

test('modal overlay requests closing when it is pressed outside the content', async () => {
    const changes: boolean[] = [];
    render(
        <OrcestrUiProvider>
            <SpecialModal
                open
                onOpenChange={(open) => changes.push(open)}
                ariaLabel="Overlay close"
                testId="overlay-close"
            >
                <SpecialModal.Body>Content</SpecialModal.Body>
            </SpecialModal>
        </OrcestrUiProvider>,
    );

    await screen.findByRole('dialog', { name: 'Overlay close' });
    fireEvent.pointerDown(screen.getByTestId('overlay-close'));
    assert.deepEqual(changes, [false]);
});

test('AppShell mobile drawer closes outside without blocking its parent modal', async () => {
    function Harness() {
        const [open, setOpen] = useState(true);

        return (
            <OrcestrUiProvider>
                <SpecialModal
                    open
                    onOpenChange={() => undefined}
                    ariaLabel="AppShell preview"
                >
                    <SpecialModal.Header
                        actions={<SpecialModal.Close aria-label="Close preview" />}
                    />
                    <SpecialModal.Body>
                        <AppShell
                            sidebar={<nav>Navigation</nav>}
                            sidebarMode="mobile"
                            sidebarOpen={open}
                            onSidebarOpenChange={setOpen}
                            testId="shell"
                        >
                            <div>Content</div>
                        </AppShell>
                    </SpecialModal.Body>
                </SpecialModal>
            </OrcestrUiProvider>
        );
    }

    render(<Harness />);

    const backdrop = await screen.findByTestId('shell-sidebar-drawer-backdrop');
    const drawerRoot = document.querySelector<HTMLElement>('.oui-app-shell-drawer-root');
    assert.ok(drawerRoot);
    await waitFor(() => {
        assert.equal(backdrop.hasAttribute('inert'), false);
        assert.equal(backdrop.closest('[inert]'), null);
        assert.equal(screen.getByTestId('shell').dataset.sidebarOpen, 'true');
        assert.equal(
            screen.getByRole('dialog', { name: 'AppShell preview' }).hasAttribute('inert'),
            false,
        );
    });

    fireEvent.pointerDown(backdrop);

    await waitFor(() => {
        assert.equal(screen.getByTestId('shell').dataset.sidebarOpen, 'false');
        assert.equal(
            screen.getByRole('button', { name: 'Close preview' }).closest('[inert]'),
            null,
        );
    });

    cleanup();
    assert.equal(document.querySelector('.oui-drawer-layer'), null);
});
