import assert from 'node:assert/strict';
import {after, afterEach, test} from 'node:test';
import axe from 'axe-core';
import {setupDom} from '../../test-utils/dom.mts';
import {localTodayIsoDate, shiftDate} from './DatePickerState.js';

const restoreDom = setupDom();
const {act, cleanup, fireEvent, render, screen, waitFor, within} = await import('@testing-library/react');
const {userEvent} = await import('@testing-library/user-event');
const {useState} = await import('react');
const {OrcestrUiProvider} = await import('../../provider/OrcestrUiProvider.js');
const {DatePicker} = await import('./DatePicker.js');
const {DateRangePicker} = await import('../DateRangePicker/DateRangePicker.js');
afterEach(cleanup);
after(restoreDom);

test('controlled date picker keeps one calendar open while a custom footer edits time', async () => {
    function Harness() {
        const [value, setValue] = useState('2026-10-15'), [open, setOpen] = useState(false), [time, setTime] = useState('17:30');
        return <OrcestrUiProvider><DatePicker value={value} onValueChange={setValue} open={open} onOpenChange={setOpen} closeOnSelect={false}
            trigger={<button type='button'>Deadline</button>}
            footer={<div><input aria-label='Deadline time' value={time} onChange={(event) => setTime(event.target.value)} /><button onClick={() => setOpen(false)}>Done</button></div>} />
            <output>{value} {time}</output></OrcestrUiProvider>;
    }
    render(<Harness />); fireEvent.click(screen.getByRole('button', {name: 'Deadline'}));
    await screen.findByRole('grid'); assert.equal(screen.getAllByRole('grid').length, 1);
    await waitFor(() => assert.ok(document.activeElement?.closest('[role="grid"]')));
    const choice = document.querySelector<HTMLButtonElement>('[data-oui-date="2026-10-16"]'); assert.ok(choice);
    fireEvent.click(choice); assert.equal(screen.getAllByRole('grid').length, 1);
    const time = screen.getByRole('textbox', {name: 'Deadline time'}); time.focus();
    for (const value of ['1', '19:', '19:45']) {fireEvent.change(time, {target: {value}}); assert.equal(document.activeElement, time);}
    assert.equal(screen.getByRole('status').textContent, '2026-10-16 19:45');
    fireEvent.click(screen.getByRole('button', {name: 'Done'}));
    assert.equal(screen.getByRole('button', {name: 'Deadline'}).getAttribute('aria-expanded'), 'false');
});

test('default date picker selection still closes and a disabled controlled calendar cannot select dates', async () => {
    const changes: string[] = [];
    const view = render(<OrcestrUiProvider><DatePicker value='2026-10-15' onValueChange={(date) => changes.push(date)} trigger={<button>Default date</button>} /></OrcestrUiProvider>);
    fireEvent.click(screen.getByRole('button', {name: 'Default date'}));
    await screen.findByRole('grid');
    await waitFor(() => assert.ok(document.activeElement?.closest('[role="grid"]')));
    const choice = document.querySelector<HTMLButtonElement>('[data-oui-date="2026-10-16"]'); assert.ok(choice);
    fireEvent.click(choice); assert.deepEqual(changes, ['2026-10-16']); assert.equal(screen.getByRole('button', {name: 'Default date'}).getAttribute('aria-expanded'), 'false');
    view.rerender(<OrcestrUiProvider><DatePicker value='2026-10-15' onValueChange={(date) => changes.push(date)} open disabled trigger={<button>Disabled date</button>} /></OrcestrUiProvider>);
    const disabled = document.querySelector<HTMLButtonElement>('[data-oui-date="2026-10-17"]'); assert.ok(disabled); assert.equal(disabled.disabled, true);
    fireEvent.click(disabled); assert.deepEqual(changes, ['2026-10-16']);
});

test('Today selects only the actual local day and respects all date restrictions', async () => {
    const today = localTodayIsoDate();
    const yesterday = shiftDate(today, -1);
    const tomorrow = shiftDate(today, 1);
    const changes: string[] = [];
    const renderPicker = (bounds: {min?: string; max?: string; disabledDate?: (date: string) => boolean}) => (
        <OrcestrUiProvider locale="en">
            <DatePicker {...bounds} value={yesterday} onValueChange={(date) => changes.push(date)} open />
        </OrcestrUiProvider>
    );
    const view = render(renderPicker({disabledDate: (date) => date === today}));
    await screen.findByRole('grid');
    for (const bounds of [{disabledDate: (date: string) => date === today}, {max: yesterday}, {min: tomorrow}]) {
        view.rerender(renderPicker(bounds));
        const todayButton = screen.getByRole<HTMLButtonElement>('button', {name: 'Today'});
        assert.ok(todayButton.disabled);
        fireEvent.click(todayButton);
    }
    assert.deepEqual(changes, []);

    view.rerender(renderPicker({min: yesterday, max: today}));
    const todayButton = screen.getByRole<HTMLButtonElement>('button', {name: 'Today'});
    assert.equal(todayButton.disabled, false);
    fireEvent.click(todayButton);
    assert.deepEqual(changes, [today]);
});

test('a changed month keeps a keyboard entry and valid grid rows', async (t) => {
    t.mock.method(HTMLElement.prototype, 'getBoundingClientRect', () => new window.DOMRect(25, 25, 120, 40));
    const user = userEvent.setup();
    const changes: string[] = [];
    render(
        <OrcestrUiProvider locale="en">
            <DatePicker value="2026-06-15" disabledDate={(date) => date === '2026-07-01'}
                onValueChange={(date) => changes.push(date)} />
        </OrcestrUiProvider>,
    );
    await user.click(screen.getByRole('button', {name: 'Open calendar'}));
    await screen.findByRole('grid', {name: 'June 2026'});
    const nextMonth = screen.getByRole('button', {name: 'Next'});
    await user.click(nextMonth);
    const grid = await screen.findByRole('grid', {name: 'July 2026'});
    assert.equal(document.activeElement, nextMonth);
    const rows = within(grid).getAllByRole('row');
    assert.equal(rows.length, 7);
    assert.equal(within(rows[0]!).getAllByRole('columnheader').length, 7);
    for (const row of rows.slice(1)) assert.equal(within(row).getAllByRole('gridcell').length, 7);
    await act(async () => {
        const {violations} = await axe.run(grid, {
            runOnly: ['aria-required-children', 'aria-required-parent', 'aria-allowed-role'],
        });
        assert.deepEqual(violations.map((violation) => violation.id), []);
    });

    await user.tab();
    assert.equal((document.activeElement as HTMLElement).dataset.ouiDate, '2026-07-02');
    await user.keyboard('{ArrowRight}');
    assert.equal((document.activeElement as HTMLElement).dataset.ouiDate, '2026-07-03');
    await user.keyboard('{Enter}');
    assert.deepEqual(changes, ['2026-07-03']);
});

test('an external opening focuses the updated value', async () => {
    const picker = (value: string, open: boolean) => (
        <OrcestrUiProvider locale="en">
            <DatePicker value={value} open={open} trigger={<button type="button">Deadline</button>}
                onValueChange={() => undefined} />
        </OrcestrUiProvider>
    );
    const view = render(picker('2026-06-15', false));
    view.rerender(picker('2026-12-12', true));
    await screen.findByRole('grid', {name: 'December 2026'});
    await waitFor(() => assert.equal((document.activeElement as HTMLElement).dataset.ouiDate, '2026-12-12'));
});

test('inline clear works from the keyboard without opening the read-only display', async () => {
    const user = userEvent.setup();
    const changes: string[] = [];
    const openRequests: boolean[] = [];
    function Picker({readOnly, disabled}: {readOnly?: boolean; disabled?: boolean}) {
        const [value, setValue] = useState('2026-06-15');
        return (
            <OrcestrUiProvider locale="en">
                <DatePicker value={value} readOnly={readOnly} disabled={disabled}
                    onOpenChange={(open) => openRequests.push(open)}
                    onValueChange={(next) => { changes.push(next); setValue(next); }} />
            </OrcestrUiProvider>
        );
    }
    render(<Picker />);
    const display = screen.getByRole<HTMLInputElement>('textbox', {name: 'Open calendar'});
    assert.ok(display.readOnly);
    await user.tab();
    await user.tab();
    assert.equal(document.activeElement, screen.getByRole('button', {name: 'Clear'}));
    await user.keyboard('{Enter}');
    assert.equal(document.activeElement, display);
    assert.equal(display.value, '');
    assert.deepEqual(changes, ['']);
    assert.deepEqual(openRequests, []);
    assert.equal(screen.queryByRole('grid'), null);
    cleanup();

    for (const props of [{readOnly: true}, {disabled: true}]) {
        render(<Picker {...props} />);
        assert.equal(screen.queryByRole('button', {name: 'Clear'}), null);
        cleanup();
    }
});

test('date range bounds keep both endpoints within newly applied limits', async () => {
    const value = {from: '2026-06-05', to: '2026-06-30'};
    const changes: Array<typeof value> = [];
    const range = (min: string, max: string) => (
        <OrcestrUiProvider locale="en">
            <DateRangePicker value={value} min={min} max={max} onValueChange={(next) => changes.push(next)} />
        </OrcestrUiProvider>
    );
    for (const [endpoint, outsideDate, insideDate] of [[0, '2026-06-21', '2026-06-20'], [1, '2026-06-09', '2026-06-10']] as const) {
        const view = render(range('2026-06-01', '2026-06-30'));
        fireEvent.click(screen.getAllByRole('button', {name: 'Open calendar'})[endpoint]!);
        await screen.findByRole('grid');
        const day = (date: string) => document.querySelector<HTMLButtonElement>(`[data-oui-date="${date}"]`)!;
        assert.equal(day(outsideDate).disabled, false);
        view.rerender(range('2026-06-10', '2026-06-20'));
        assert.ok(day(outsideDate).disabled);
        fireEvent.click(day(outsideDate));
        assert.equal(day(insideDate).disabled, false);
        fireEvent.click(day(insideDate));
        cleanup();
    }
    assert.deepEqual(changes, [{...value, from: '2026-06-20'}, {...value, to: '2026-06-10'}]);
});
