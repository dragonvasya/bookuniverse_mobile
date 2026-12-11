let tooltipTrigger = null;

const dialog = document.getElementById('archetype-modal');
const tooltip = document.getElementById('archetype-tooltip');

function hideTooltip() {
    tooltip.hidden = true;
    tooltipTrigger?.removeAttribute('aria-describedby');
    tooltipTrigger = null;
}

function showTooltip(button, title) {
    if (dialog.open) return;

    hideTooltip();
    tooltipTrigger = button;
    tooltip.textContent = title;
    tooltip.hidden = false;
    button.setAttribute('aria-describedby', tooltip.id);

    const gap = 8;
    const trigger = button.getBoundingClientRect();
    const { width, height } = tooltip.getBoundingClientRect();
    const centered = trigger.left + (trigger.width - width) / 2;
    const left = Math.max(gap, Math.min(centered, window.innerWidth - width - gap));
    const top = trigger.top >= height + gap
        ? trigger.top - height - gap
        : trigger.bottom + gap;
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
}

window.addEventListener('scroll', hideTooltip, { capture: true, passive: true });
window.addEventListener('resize', hideTooltip);

dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
        dialog.close();
    }
});

export function openArchetypeModal(title, description) {
    hideTooltip();
    document.getElementById('archetype-modal-title').textContent = title;
    const body = document.getElementById('archetype-modal-body');
    body.innerHTML = description;
    dialog.showModal();
    body.scrollTop = 0;
}

export function populateArchetypeFilter(select, clubs) {
    const titles = new Set(clubs.map(club => club?.archetype?.title).filter(Boolean));
    const options = [...titles].sort((a, b) => a.localeCompare(b, 'ru'));
    select.replaceChildren(new Option('Все архетипы', ''), ...options.map(title => new Option(title, title)));
}

export function buildClubAboutButton(club) {
    const archetype = club?.archetype;
    if (!archetype?.title || !archetype.description) return null;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'event-club-about';
    button.textContent = 'О клубе';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', dialog.id);

    button.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'touch') showTooltip(button, archetype.title);
    });
    button.addEventListener('focus', () => showTooltip(button, archetype.title));
    const dismiss = () => {
        if (tooltipTrigger === button) hideTooltip();
    };
    button.addEventListener('pointerleave', dismiss);
    button.addEventListener('blur', dismiss);
    button.addEventListener('keydown', event => {
        if (event.key === 'Escape') dismiss();
    });
    button.addEventListener('click', () => openArchetypeModal(archetype.title, archetype.description));
    return button;
}
