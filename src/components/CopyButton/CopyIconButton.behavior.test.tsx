import assert from 'node:assert/strict';
import {after, afterEach, test} from 'node:test';
import {setupDom} from '../../test-utils/dom.mts';

const restoreDom = setupDom();
const {act, cleanup, fireEvent, render} = await import('@testing-library/react');
const {CopyButton, CopyIconButton} = await import('./CopyButton.js');
const {OrcestrUiProvider} = await import('../../provider/OrcestrUiProvider.js');
afterEach(cleanup);
after(restoreDom);

test('a copy icon can represent a link without a visible label while retaining clipboard feedback', async (context) => {
    const writes: string[] = [];
    const resetMs = 12_345;
    const originalSetTimeout = window.setTimeout.bind(window);
    let resetIcon: () => void = () => assert.fail('The copied icon did not schedule a reset');
    context.mock.method(window, 'setTimeout', (callback: TimerHandler, delay?: number, ...args: unknown[]) => {
        if (delay !== resetMs || typeof callback !== 'function') {
            return originalSetTimeout(callback, delay, ...args);
        }
        resetIcon = () => callback(...args);
        return -1;
    });
    const previous = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: async (text: string) => {writes.push(text);}}});
    context.after(() => {if (previous) Object.defineProperty(navigator, 'clipboard', previous); else Reflect.deleteProperty(navigator, 'clipboard');});
    const view = render(<OrcestrUiProvider><CopyIconButton text='https://example.com/card' label='Copy link' icon={<svg data-testid='link-icon' />} successMessage='' errorMessage='' resetMs={resetMs} /></OrcestrUiProvider>);
    const button = view.getByRole('button', {name: 'Copy link'});
    assert.equal(button.textContent, ''); assert.ok(button.querySelector('[data-testid=link-icon]'));
    await act(async () => fireEvent.click(button));
    assert.deepEqual(writes, ['https://example.com/card']);
    assert.equal(button.querySelector('[data-testid=link-icon]'), null, 'Successful copy temporarily shows its confirmation icon.');
    await act(async () => resetIcon());
    assert.ok(button.querySelector('[data-testid=link-icon]'));
    assert.equal(button.textContent, '');
});

for (const rejected of [false, true]) {
    test(`a clipboard ${rejected ? 'rejection' : 'result'} arriving after unmount has no feedback`, async (context) => {
        let settle: () => void = () => assert.fail('The clipboard request did not start');
        const previous = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: {writeText: () => new Promise<void>((resolve, reject) => {
                settle = rejected ? () => reject(new Error('Clipboard error')) : resolve;
            })},
        });
        context.after(() => {
            if (previous) Object.defineProperty(navigator, 'clipboard', previous);
            else Reflect.deleteProperty(navigator, 'clipboard');
        });
        const callbacks: string[] = [];
        const fixture = (shown: boolean) => <OrcestrUiProvider>
            {shown ? <CopyButton text="A link" onCopied={() => callbacks.push('success')}
                onCopyError={() => callbacks.push('error')} /> : null}
        </OrcestrUiProvider>;
        const view = render(fixture(true));
        fireEvent.click(view.getByRole('button', {name: 'Copy'}));
        view.rerender(fixture(false));
        await act(async () => settle());
        assert.deepEqual(callbacks, []);
        assert.equal(view.queryByRole('alert'), null);
        assert.equal(view.queryByRole('status'), null);
    });
}

test('the clipboard fallback removes the temporary textarea even when the command throws', async (context) => {
    const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    const execCommand = Object.getOwnPropertyDescriptor(document, 'execCommand');
    const error = new Error('Unsupported clipboard command');
    Object.defineProperty(navigator, 'clipboard', {configurable: true, value: undefined});
    Object.defineProperty(document, 'execCommand', {configurable: true, value: () => { throw error; }});
    context.after(() => {
        if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard);
        else Reflect.deleteProperty(navigator, 'clipboard');
        if (execCommand) Object.defineProperty(document, 'execCommand', execCommand);
        else Reflect.deleteProperty(document, 'execCommand');
    });
    const failures: unknown[] = [];
    const view = render(<OrcestrUiProvider>
        <CopyButton text="Copied text" onCopyError={(failure) => failures.push(failure)} />
    </OrcestrUiProvider>);
    await act(async () => fireEvent.click(view.getByRole('button', {name: 'Copy'})));
    assert.deepEqual(failures, [error]);
    assert.equal(document.body.querySelector('textarea'), null);
});
