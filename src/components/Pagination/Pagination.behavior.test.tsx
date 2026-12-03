import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { setupDom } from '../../test-utils/dom.mts';

const restoreDom = setupDom();
const { cleanup, render, screen } = await import('@testing-library/react');
const { userEvent } = await import('@testing-library/user-event');
const { Pagination } = await import('./Pagination.js');

afterEach(cleanup);
after(restoreDom);

for (const [page, pageCount] of [[8, 2], [2, 1]] as const) {
    test(`Previous returns from page ${page} to the new last page ${pageCount}`, async () => {
        const changes: number[] = [];
        const onPageChange = (value: number) => changes.push(value);
        const view = render(
            <Pagination page={page} pageCount={page} onPageChange={onPageChange} testId="pages" />,
        );
        assert.equal(screen.getByTestId('pages-status').textContent, `${page} / ${page}`);

        view.rerender(
            <Pagination page={page} pageCount={pageCount} onPageChange={onPageChange} testId="pages" />,
        );
        assert.deepEqual(changes, []);
        assert.equal(screen.getByTestId('pages-status').textContent, `— / ${pageCount}`);
        assert.equal(screen.getByTestId<HTMLButtonElement>('pages-next').disabled, true);

        await userEvent.setup().click(screen.getByTestId('pages-previous'));
        assert.deepEqual(changes, [pageCount]);
    });
}
