import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { setupDom } from '../../test-utils/dom.mts';

const restoreDom = setupDom();
const { cleanup, render, screen } = await import('@testing-library/react');
const { userEvent } = await import('@testing-library/user-event');
const { Field } = await import('../Field/Field.js');
const { MultiSelect } = await import('../MultiSelect/MultiSelect.js');
const { Select } = await import('../Select/Select.js');
const { Combobox } = await import('./Combobox.js');
const { OrcestrUiProvider } = await import('../../provider/OrcestrUiProvider.js');

Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: () => undefined,
});

afterEach(cleanup);
after(restoreDom);

const items = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta' },
];

test('Combobox opens with Enter, Space and ArrowDown and blocks disabled clearing', async (t) => {
    t.mock.method(HTMLElement.prototype, 'getBoundingClientRect', () => new window.DOMRect(25, 25, 120, 40));
    const user = userEvent.setup();
    const changes: Array<string | null> = [];
    const onValueChange = (value: string | null) => changes.push(value);
    const view = render(
        <OrcestrUiProvider locale="en">
            <Combobox ariaLabel="Item" items={items} value="a" onValueChange={onValueChange} />
        </OrcestrUiProvider>,
    );
    const trigger = screen.getByRole('combobox', { name: 'Item' });
    await user.tab();
    assert.equal(document.activeElement, trigger);
    for (const key of ['{Enter}', ' ', '{ArrowDown}']) {
        await user.keyboard(key);
        assert.equal(trigger.getAttribute('aria-expanded'), 'true');
        await screen.findByRole('option', { name: 'Beta' });
        await user.keyboard('{Escape}');
        assert.equal(trigger.getAttribute('aria-expanded'), 'false');
        assert.equal(document.activeElement, trigger);
    }

    view.rerender(
        <OrcestrUiProvider locale="en">
            <Combobox ariaLabel="Item" disabled items={items} value="a" onValueChange={onValueChange} />
        </OrcestrUiProvider>,
    );
    assert.equal(screen.queryByRole('button', { name: 'Clear' }), null);
    await user.click(trigger);
    assert.equal(trigger.getAttribute('aria-expanded'), 'false');
    assert.deepEqual(changes, []);
});

test('Select and MultiSelect activate the focused option with Enter', async (t) => {
    t.mock.method(HTMLElement.prototype, 'getBoundingClientRect', () => new window.DOMRect(25, 25, 120, 40));
    const user = userEvent.setup();
    const selected: Array<string | string[] | null> = [];
    for (const control of [
        <Select items={items} value={null} onValueChange={(value) => selected.push(value)} />,
        <MultiSelect items={items} value={[]} onValueChange={(value) => selected.push(value)} />,
    ]) {
        render(<OrcestrUiProvider locale="en">{control}</OrcestrUiProvider>);
        await user.tab();
        await user.keyboard('{Enter}');
        const beta = await screen.findByRole('option', { name: 'Beta' });
        for (let moves = 0; moves < 3 && document.activeElement !== beta; moves += 1) {
            await user.tab();
        }
        assert.equal(document.activeElement, beta);
        assert.equal(beta.getAttribute('data-highlighted'), 'true');
        await user.keyboard('{Enter}');
        cleanup();
    }
    assert.deepEqual(selected, ['b', ['b']]);
});

test('Field links the Combobox and MultiSelect triggers to their label and validation', () => {
    for (const control of [
        <Combobox items={items} value={null} onValueChange={() => undefined} />,
        <MultiSelect items={items} value={[]} onValueChange={() => undefined} />,
    ]) {
        render(
            <OrcestrUiProvider locale="en">
                <Field label="Country" error="Select an option" required>{control}</Field>
            </OrcestrUiProvider>,
        );
        const trigger = screen.getByRole('combobox', { name: /Country/ });
        const label = screen.getByText(/Country/).closest('label');
        assert.equal(trigger.getAttribute('id'), label?.htmlFor);
        assert.equal(trigger.getAttribute('aria-labelledby'), label?.id);
        assert.equal(trigger.getAttribute('aria-describedby'), screen.getByRole('alert').id);
        assert.equal(trigger.getAttribute('aria-invalid'), 'true');
        assert.equal(trigger.getAttribute('aria-required'), 'true');
        cleanup();
    }
});
