import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { useState } from 'react';

import { setupDom } from '../../test-utils/dom.mts';
import type { ConfirmDialogProps } from './ConfirmDialog.js';

const restoreDom = setupDom();
const { cleanup, fireEvent, render, waitFor, within } = await import('@testing-library/react');
const { OrcestrUiProvider } = await import('../../provider/OrcestrUiProvider.js');
const { ConfirmDialog } = await import('./ConfirmDialog.js');

afterEach(cleanup);
after(restoreDom);

type ScenarioProps = Pick<ConfirmDialogProps, 'title' | 'description' | 'message' | 'ariaLabel' | 'showClose' | 'loading'>;

function renderConfirmation(props: ScenarioProps = {}) {
    const dismissals: Array<'cancel' | boolean> = [];

    function Dialog() {
        const [open, setOpen] = useState(true);
        return (
            <OrcestrUiProvider locale="en">
                <ConfirmDialog
                    {...props}
                    open={open}
                    onOpenChange={(next) => {
                        dismissals.push(next);
                        setOpen(next);
                    }}
                    onCancel={() => dismissals.push('cancel')}
                    onConfirm={() => assert.fail('Dismissing must not confirm the action')}
                    confirmLabel="Confirm"
                    cancelLabel="Cancel"
                />
            </OrcestrUiProvider>
        );
    }

    const view = render(<Dialog />);
    return { view, dialog: within(view.getByRole('dialog')), dismissals };
}

test('a titled confirmation uses the header close button as its only dismiss action', async () => {
    const { view, dialog, dismissals } = renderConfirmation({ title: 'Delete draft?' });
    assert.equal(dialog.getAllByRole('button').length, 2);
    assert.ok(dialog.getByRole('button', { name: 'Confirm' }));
    assert.ok(!dialog.queryByRole('button', { name: 'Cancel' }));

    fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
    assert.deepEqual(dismissals, ['cancel', false]);
    await waitFor(() => assert.ok(!view.queryByRole('dialog')));
});

test('the confirmation heading and text name and describe the dialog', () => {
    const { view } = renderConfirmation({
        title: 'Delete draft?',
        description: 'The draft will disappear.',
        message: 'This action is permanent.',
    });

    assert.ok(view.getByRole('dialog', {
        name: 'Delete draft?',
        description: 'The draft will disappear. This action is permanent.',
    }));
});

test('a confirmation without a heading can describe the action by its confirm label', () => {
    const { view } = renderConfirmation({ description: 'The draft will disappear.' });
    assert.ok(view.getByRole('dialog', { name: 'Confirm', description: 'The draft will disappear.' }));
});

const footerCases = [
    { label: 'the close button is hidden', props: { title: 'Delete draft?', showClose: false } },
    { label: 'the header is absent', props: {} },
] satisfies Array<{ label: string; props: ScenarioProps }>;

for (const { label, props } of footerCases) {
    test(`a confirmation retains the footer cancel button when ${label}`, async () => {
        const { view, dialog, dismissals } = renderConfirmation(props);
        assert.equal(dialog.getAllByRole('button').length, 2);
        assert.ok(dialog.getByRole('button', { name: 'Confirm' }));
        assert.ok(!dialog.queryByRole('button', { name: 'Close' }));

        fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
        assert.deepEqual(dismissals, ['cancel', false]);
        await waitFor(() => assert.ok(!view.queryByRole('dialog')));
    });
}

test('loading disables the only dismiss control, including in a description-only header', () => {
    const { dialog, dismissals } = renderConfirmation({ description: 'Continue?', loading: true });
    const close = dialog.getByRole('button', { name: 'Close' });
    assert.ok(!dialog.queryByRole('button', { name: 'Cancel' }));
    assert.equal(close.hasAttribute('disabled'), true);

    fireEvent.click(close);
    assert.deepEqual(dismissals, []);
});
