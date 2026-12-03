import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { useState } from 'react';

import { setupDom } from '../../test-utils/dom.mts';

const restoreDom = setupDom();
const { cleanup, fireEvent, render, screen, within } = await import('@testing-library/react');
const { OrcestrUiProvider } = await import('../../provider/OrcestrUiProvider.js');
const { Modal } = await import('../Modal/Modal.js');
const { useToast } = await import('./Toast.js');

afterEach(cleanup);
after(restoreDom);

test('toast replacements in a batch return the same id and display the last content', () => {
    const ids: number[] = [];
    function Publish() {
        const toast = useToast();
        return <button onClick={() => {
            ids.push(toast.push({ title: 'Separate', duration: null }));
            ids.push(toast.push({ title: 'First', dedupeKey: 'sync', duration: null }));
            ids.push(toast.push({ title: 'Latest', dedupeKey: 'sync', duration: null }));
        }}>Publish</button>;
    }

    render(<OrcestrUiProvider><Publish /></OrcestrUiProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    assert.notEqual(ids[0], ids[1]);
    assert.equal(ids[1], ids[2]);
    assert.deepEqual(screen.getAllByRole('status').map((status) => status.textContent), ['Separate', 'Latest']);
});

test('toasts announced before and after opening a modal stay audible with their actions isolated', async () => {
    let actions = 0;
    function Publish() {
        const [open, setOpen] = useState(false);
        const toast = useToast();
        const notify = (title: string) => toast.error({
            title: <strong>{title}</strong>,
            message: <span>Try again later.</span>,
            duration: null,
            closeButton: true,
            action: { label: 'Retry', onClick: () => { actions += 1; }, closeOnClick: false },
        });
        return <>
            <button onClick={() => notify('Before opening')}>Notify before</button>
            <button onClick={() => setOpen(true)}>Open editor</button>
            <Modal open={open} onOpenChange={setOpen} ariaLabel="Editor">
                <button onClick={() => notify('After opening')}>Notify after</button>
            </Modal>
        </>;
    }

    render(<OrcestrUiProvider portalContainer={null} locale="en"><Publish /></OrcestrUiProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Notify before' }));
    const retry = screen.getByRole<HTMLButtonElement>('button', { name: 'Retry' });
    assert.equal(retry.disabled, false);
    fireEvent.click(screen.getByRole('button', { name: 'Open editor' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Editor' }));
    assert.equal((await dialog.findByRole('alert')).textContent, 'Before opening Try again later.');
    assert.equal(retry.disabled, true);
    assert.ok(retry.closest('[inert]'));
    const notify = dialog.getByRole('button', { name: 'Notify after' });
    fireEvent.click(notify);
    assert.deepEqual(dialog.getAllByRole('alert').map((alert) => alert.textContent), [
        'Before opening Try again later.',
        'After opening Try again later.',
    ]);
    assert.equal(screen.queryByRole('button', { name: 'Retry' }), null);
    fireEvent.click(retry);
    assert.equal(actions, 0);
    fireEvent.keyDown(notify, { key: 'Escape' });
    assert.equal(retry.disabled, false);
    assert.equal(retry.closest('[inert]'), null);
    fireEvent.click(retry);
    assert.equal(actions, 1);
});
