// Acknowledgement stays on this device, separate from the reader's shelf.
const key = 'bookuniverse_sky_tour_v1';
const stepMs = 3000;
let acknowledged = false;

export function mapTour(figure, controls) {
    const stage = figure.querySelector('.thinking-stage');
    const tip = stage.querySelector('.sky-tour');
    const message = tip.querySelector('[role="status"]');
    const button = tip.querySelector('button');
    const replay = figure.querySelector('[data-replay-tour]');
    const events = new AbortController();
    const { signal } = events;
    const sky = stage.querySelector('[data-chart]');
    let timer, playing = false, requested = false;
    try { acknowledged ||= localStorage.getItem(key) === '1'; } catch { /* session only */ }

    function stop() {
        clearTimeout(timer);
        if (playing) controls.demo(null);
        playing = false;
        sky.inert = false;
        message.hidden = true;
        tip.hidden = true;
    }

    function close() {
        stop();
        requested = false;
        observer.disconnect();
    }

    function show(phase) {
        const example = controls.demo(phase);
        if (!example) return stop();
        playing = true;
        sky.inert = true;
        tip.hidden = message.hidden = false;
        tip.classList.toggle('at-top', !example.bottom);
        if (phase === 'theme') {
            const action = window.matchMedia('(hover: hover)').matches ? 'Наведите указатель на название' : 'Коснитесь названия';
            message.textContent = action + ' «' + example.theme + '», чтобы увидеть связи.';
        } else {
            message.textContent = 'Нажмите на звезду, чтобы увидеть книгу.';
            const title = document.createElement('strong');
            title.textContent = '«' + example.title + '»';
            message.append(title);
        }
        timer = setTimeout(() => show(phase === 'theme' ? 'star' : 'theme'), stepMs);
    }

    const observer = new IntersectionObserver(entries => {
        if (signal.aborted || !requested) return;
        const entry = entries.at(-1);
        if (!entry.isIntersecting || entry.intersectionRatio < .5) stop();
        else if (!playing) show('theme');
    }, { threshold: .5 });

    function start() {
        if (!controls.polar) return;
        close();
        requested = true;
        observer.observe(stage);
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

    if (!acknowledged) start();
    return () => { events.abort(); close(); };
}
