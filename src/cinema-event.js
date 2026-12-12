export function isCinemaEvent(event) {
    return event.eventType === 'cinema';
}

export function formatCinemaTitle(event) {
    return event.filmYear ? `${event.title} (${event.filmYear})` : event.title;
}

export function createCinemaCover(event) {
    const camera = document.createElement('span');
    camera.className = 'cinema-cover';
    camera.setAttribute('aria-hidden', 'true');

    const reels = document.createElement('span');
    reels.className = 'cinema-cover-reels';

    const body = document.createElement('span');
    body.className = 'cinema-cover-body';
    if (event.coverUrl) {
        const poster = document.createElement('img');
        poster.src = event.coverUrl;
        poster.alt = '';
        poster.loading = 'lazy';
        poster.referrerPolicy = 'no-referrer';
        poster.addEventListener('error', () => poster.remove(), { once: true });
        body.appendChild(poster);
    }

    camera.append(reels, body);
    return camera;
}

export function createCinemaTag() {
    const tag = document.createElement('span');
    tag.className = 'cinema-event-tag';
    tag.textContent = 'кино';
    return tag;
}
