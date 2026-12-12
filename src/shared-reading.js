const DEFAULT_READING_ZONE = 'Europe/Moscow';
const JOIN_DAYS = 7;
const MINUTE_MS = 60_000;
const dateFormats = new Map();

export function isSharedReading(book) {
    return book.eventType === 'shared-reading';
}

export function eventStartDate(book) {
    return isSharedReading(book) ? book.sharedReading?.startsOn ?? '' : (book.meetingDate ?? '').trim().split(' ')[0];
}

function addCalendarDays(dateKey, days) {
    const date = new Date(`${dateKey}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

function localDateKey(now, timeZone) {
    if (!dateFormats.has(timeZone)) {
        dateFormats.set(timeZone, new Intl.DateTimeFormat('en-CA', {
            timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
        }));
    }
    const parts = dateFormats.get(timeZone).formatToParts(now);
    const fields = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return `${fields.year}-${fields.month}-${fields.day}`;
}

export function sharedReadingStatus(book, now = new Date()) {
    const reading = book.sharedReading;
    if (!isSharedReading(book) || !reading?.startsOn || !reading.endsOn) return 'hidden';
    const today = localDateKey(now, reading.timeZone || DEFAULT_READING_ZONE);
    const joinClosesOn = reading.joinThrough
        ? addCalendarDays(reading.joinThrough, 1)
        : addCalendarDays(reading.startsOn, JOIN_DAYS);
    if (today >= joinClosesOn || today > reading.endsOn) return 'hidden';
    return today < reading.startsOn ? 'upcoming' : 'ongoing';
}

export function watchSharedReadings(books, onChange) {
    const readings = books.filter(isSharedReading);
    if (!readings.length) return () => {};

    const snapshot = () => {
        const now = new Date();
        return readings.map(book => sharedReadingStatus(book, now)).join(',');
    };
    let previous = snapshot();
    let timer;
    function check() {
        clearTimeout(timer);
        timer = setTimeout(check, MINUTE_MS - Date.now() % MINUTE_MS + 25);
        const current = snapshot();
        if (current !== previous) {
            previous = current;
            onChange();
        }
    }
    document.addEventListener('visibilitychange', check);
    check();
    return () => {
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', check);
    };
}

export function createSharedReadingTag() {
    const tag = document.createElement('span');
    tag.className = 'shared-reading-tag';
    tag.textContent = 'совместные чтения';
    return tag;
}

export function createSharedReadingDate(book) {
    const cell = document.createElement('div');
    cell.className = 'shared-reading-date';
    const icon = document.createElement('span');
    icon.className = 'shared-reading-yarn';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '🧶';
    const duration = document.createElement('span');
    duration.className = 'shared-reading-duration';
    duration.textContent = book.sharedReading.duration;
    cell.append(icon, duration);

    if (sharedReadingStatus(book) === 'ongoing') {
        const status = document.createElement('span');
        status.className = 'shared-reading-status';
        status.textContent = 'уже идёт';
        cell.appendChild(status);
    }
    return cell;
}
