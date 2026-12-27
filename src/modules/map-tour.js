// Acknowledgement stays on this device, separate from the reader's shelf.
const key = 'bookuniverse_sky_tour_v1';
let acknowledged = false;

export function mapTour(figure, controls) {
    const stage = figure.querySelector('.thinking-stage');
    const tip = stage.querySelector('.sky-tour');
    const message = tip.querySelector('[role="status"]');
    const button = tip.querySelector('button');
    const replay = figure.querySelector('[data-replay-tour]');
    const events = new AbortController();
    const { signal } = events;
    let starTimer, finishTimer, observer, playing = false;
    try { acknowledged ||= localStorage.getItem(key) === '1'; } catch { /* session only */ }

    function stop() {
        clearTimeout(starTimer);
        clearTimeout(finishTimer);
        if (playing) controls.demo(null);
        playing = false;
        message.hidden = true;
    }

    function close() {
        stop();
        tip.hidden = true;
        observer?.disconnect();
    }

    function start() {
        if (!controls.polar) return;
        stop();
        const example = controls.demo('theme');
        if (!example) return;
        playing = true;
        tip.hidden = message.hidden = false;
        tip.classList.toggle('at-top', !example.bottom);
        const action = window.matchMedia('(hover: hover)').matches ? 'Наведите указатель на название' : 'Коснитесь названия';
        message.textContent = action + ' «' + example.theme + '», чтобы увидеть связи.';
        starTimer = setTimeout(() => {
            controls.demo('star');
            message.textContent = 'Нажмите на звезду, чтобы увидеть книгу.';
            const title = document.createElement('strong');
            title.textContent = '«' + example.title + '»';
            message.append(title);
        }, 1450);
        finishTimer = setTimeout(stop, 3000);
    }

    button.addEventListener('click', () => {
        acknowledged = true;
        try { localStorage.setItem(key, '1'); } catch { /* session only */ }
        close();
    }, { signal });

    replay.addEventListener('click', () => {
        figure.querySelector('[aria-controls="map-guide"]').click();
        stage.scrollIntoView({ block: 'nearest' });
        start();
    }, { signal });

    // A real tap always wins over the demo, even before the timer ends.
    function interrupt(event) {
        if (!tip.contains(event.target) && !tip.hidden) close();
    }
    for (const type of ['pointerdown', 'keydown', 'click']) {
        figure.addEventListener(type, interrupt, { capture: true, signal });
    }
    if (!acknowledged && controls.polar) {
        observer = new IntersectionObserver(([entry]) => {
            if (signal.aborted || acknowledged) return;
            if (entry.isIntersecting && entry.intersectionRatio >= .5) {
                observer.disconnect();
                start();
            }
        }, { threshold: .5 });
        observer.observe(stage);
    }
    return () => { events.abort(); close(); };
}
