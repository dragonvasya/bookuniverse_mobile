// A snapshot from another device is authoritative except for unacknowledged edits.
// A queued key with no local book is a deletion, including after an offline restart.
export function queueBook(profile, key, book, at = new Date().toISOString()) {
    if (book) profile.books[key] = book;
    else delete profile.books[key];
    profile.pendingBooks[key] = at;
}

export function planShelfChanges(profile, remote) {
    if (!remote) throw new Error('Не удалось загрузить полку');
    const save = {};
    const remove = [];
    for (const [key, at] of Object.entries(profile.pendingBooks)) {
        const local = profile.books[key];
        const cloud = remote[key];
        if (cloud && Date.parse(cloud.dateAdded) > Date.parse(at)) continue;
        if (local) save[key] = local;
        else if (cloud) remove.push({ key, at });
    }
    return { save, remove };
}

// Only acknowledge the exact edits that were sent. Taps during a request stay queued.
export function reconcileShelf(current, sent, remote) {
    const books = { ...remote };
    const pendingBooks = { ...current.pendingBooks };
    for (const [key, at] of Object.entries(pendingBooks)) {
        const local = current.books[key];
        if (sent.pendingBooks[key] === at && sent.books[key]?.status === local?.status) {
            delete pendingBooks[key];
        } else if (local) books[key] = local;
        else delete books[key];
    }
    return { books, pendingBooks };
}
