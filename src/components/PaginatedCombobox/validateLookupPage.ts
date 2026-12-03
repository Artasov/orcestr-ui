export function validateLookupPage<T extends { page: number }>(page: number, result: T): T {
    if (result.page !== page) {
        throw new Error(`Expected lookup page ${page}, received ${result.page}`);
    }
    return result;
}
