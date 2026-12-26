// Only the calculation is collapsible. Titles, including numbers in book titles,
// are always displayed verbatim. Each section controls its own figures.
export function infoButton(id, label) {
    return `<button type="button" class="thinking-info" aria-label="${label}" aria-controls="${id}" aria-expanded="false" data-map-info>
        <span aria-hidden="true">i</span></button>`;
}

export function setMapInfo(root, id, expanded) {
    const explanation = root.querySelector('#' + id);
    if (!explanation) return;
    const scope = explanation.closest('[data-info-scope]');
    const group = scope.querySelector('details[data-constellation-group]');
    if (expanded && group) group.open = true;
    explanation.hidden = !expanded;
    scope.querySelectorAll('[data-map-value]').forEach(item => { item.hidden = !expanded; });
    root.querySelectorAll(`[data-map-info][aria-controls="${id}"]`).forEach(button => {
        button.setAttribute('aria-expanded', String(expanded));
    });
}

export function initMapInfo(root) {
    root.addEventListener('click', event => {
        const button = event.target.closest('[data-map-info]');
        if (!button) return;
        const id = button.getAttribute('aria-controls');
        const fromChart = button.closest('[data-chart]');
        const expanded = Boolean(fromChart) || button.getAttribute('aria-expanded') !== 'true';
        setMapInfo(root, id, expanded);
        if (fromChart) {
            const summary = root.querySelector('#' + id).closest('details').querySelector('summary');
            summary.closest('dialog').showModal();
            summary.scrollIntoView({ block: 'center', behavior: 'smooth' });
            summary.focus({ preventScroll: true });
        }
    });
    root.addEventListener('toggle', event => {
        if (event.target.matches('details[data-constellation-group]:not([open])')) {
            setMapInfo(root, event.target.querySelector('[data-theme-info]').id, false);
        }
    }, true);
}
