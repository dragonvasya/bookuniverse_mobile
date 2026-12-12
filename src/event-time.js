export function isPastTimedEvent(book, now = new Date()) {
    if (!book.meetingUtcOffset || !book.meetingTime) return undefined;

    const time = book.meetingTime.match(/^(\d{1,2}):(\d{2})/);
    if (!time) return undefined;

    const [, hours, minutes] = time;
    const date = book.meetingDate?.slice(0, 10);
    const start = Date.parse(`${date}T${hours.padStart(2, '0')}:${minutes}:00${book.meetingUtcOffset}`);
    return Number.isFinite(start) ? start < now.getTime() : undefined;
}
