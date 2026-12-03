import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import axe from 'axe-core';

import { setupDom } from '../../test-utils/dom.mts';

const restoreDom = setupDom();
const { act, cleanup, render, screen } = await import('@testing-library/react');
const { userEvent } = await import('@testing-library/user-event');

afterEach(cleanup);
after(restoreDom);

const { Field } = await import('./Field.js');
const { TextField } = await import('../TextField/TextField.js');
const { TextArea } = await import('../TextArea/TextArea.js');
const { Checkbox } = await import('../Checkbox/Checkbox.js');
const { Switch } = await import('../Switch/Switch.js');

test('Field links label, required state, error and control semantics', () => {
    render(
        <Field label="Email" error="Required" required>
            <TextField />
        </Field>,
    );

    const input = screen.getByRole('textbox', { name: /Email/ }) as HTMLInputElement;
    const error = screen.getByRole('alert');
    assert.equal(input.required, true);
    assert.equal(input.getAttribute('aria-required'), 'true');
    assert.equal(input.getAttribute('aria-invalid'), 'true');
    assert.equal(input.getAttribute('aria-describedby'), error.id);
});

test('Field and TextField have no serious automated accessibility violations', async () => {
    render(
        <Field label="Name" helperText="Public display name">
            <TextField />
        </Field>,
    );
    const result = await axe.run(document.body, {
        rules: { 'color-contrast': { enabled: false } },
    });
    assert.deepEqual(
        result.violations.filter(
            (violation) => violation.impact === 'serious' || violation.impact === 'critical',
        ),
        [],
    );
});

test('native form reset restores uncontrolled values, decoration and submitted data', async () => {
    const fields = (version: number) => (
        <form data-version={version}>
            <TextField name="title" aria-label="Title" defaultValue="Title default" clearable clearLabel="Clear" />
            <TextArea name="description" aria-label="Description" defaultValue="Description default" />
            <Checkbox name="notify" defaultChecked>Notify</Checkbox>
            <Switch name="publish" defaultChecked>Publish</Switch>
            <button type="reset">Reset</button>
        </form>
    );
    const user = userEvent.setup();
    const view = render(fields(1));
    const form = view.container.querySelector('form')!;
    const title = screen.getByRole<HTMLInputElement>('textbox', { name: 'Title' });
    const description = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Description' });
    const notify = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Notify' });
    const publish = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Publish' });

    await user.clear(title);
    await user.type(title, 'Changed title');
    await user.clear(description);
    await user.type(description, 'Changed description');
    await user.click(notify);
    await user.click(publish);
    assert.equal(notify.closest('label')?.hasAttribute('data-checked'), false);
    assert.equal(publish.closest('label')?.hasAttribute('data-checked'), false);

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    view.rerender(fields(2));
    assert.equal(title.value, 'Title default');
    assert.equal(description.value, 'Description default');
    assert.equal(notify.checked, true);
    assert.equal(publish.checked, true);
    assert.equal(notify.closest('label')?.getAttribute('data-checked'), 'true');
    assert.equal(publish.closest('label')?.getAttribute('data-checked'), 'true');
    assert.deepEqual(Object.fromEntries(new window.FormData(form)), {
        title: 'Title default',
        description: 'Description default',
        notify: 'on',
        publish: 'on',
    });

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    assert.equal(title.value, '');
    await act(async () => form.reset());
    assert.equal(title.value, 'Title default');
    assert.ok(screen.getByRole('button', { name: 'Clear' }));
});

test('read-only TextField cannot clear its value', async () => {
    const user = userEvent.setup();
    const onClear = () => assert.fail('The read-only value may not be cleared');
    render(<TextField aria-label="Title" defaultValue="Existing value" readOnly clearable clearLabel="Clear" onClear={onClear} />);
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Title' });
    assert.equal(screen.queryByRole('button', { name: 'Clear' }), null);
    await user.tab();
    await user.keyboard('{Backspace}');
    assert.equal(input.value, 'Existing value');
});
