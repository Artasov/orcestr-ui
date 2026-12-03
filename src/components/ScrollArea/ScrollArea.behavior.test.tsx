import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { setupDom } from '../../test-utils/dom.mts';

const restoreDom = setupDom();
const { cleanup, fireEvent, render, screen, waitFor } = await import('@testing-library/react');
const { ScrollArea } = await import('./ScrollArea.js');

afterEach(cleanup);
after(restoreDom);

test('the scrollbar hides after scrolling even if highlight props change', async () => {
    const area = (height: number) => (
        <ScrollArea type="scroll" highlights highlightTop={{ h: height }} testId="area">
            Content
        </ScrollArea>
    );
    const view = render(area(28));
    const root = screen.getByTestId('area');

    fireEvent.scroll(screen.getByTestId('area-viewport'));
    assert.equal(root.getAttribute('data-scrolling'), 'true');

    view.rerender(area(32));
    await waitFor(() => assert.equal(root.getAttribute('data-scrolling'), null));
});
