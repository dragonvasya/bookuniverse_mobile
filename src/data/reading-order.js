// Store shelf keys only. A stale order must never recreate or remove a book.
export function readingQueue(books, order = []) {
    const pending = new Map(Object.entries(books).filter(([, book]) => book?.status === 'want' && book.title));
    const queue = [];
    for (const key of order) {
        if (!pending.has(key)) continue;
        queue.push([key, pending.get(key)]);
        pending.delete(key);
    }
    return queue.concat([...pending]);
}

export function moveReadingItem(queue, from, to) {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 ||
        from >= queue.length || to >= queue.length || from === to) return;
    queue.splice(to, 0, queue.splice(from, 1)[0]);
}

export function sameOrder(a, b) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((key, i) => key === b[i]);
}
