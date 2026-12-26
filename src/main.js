/**
 * main.js — Mobile entry point.
 * Tab-based SPA for book clubs, events and personal reading maps.
 * Единый источник данных: ../../book-club-universe/src/data/db.js (через alias @db)
 */

import { initEvents } from './modules/events.js';
import { initClubs } from './modules/clubs.js';
import { initSearch } from './modules/search.js';
import { initStats } from './modules/stats.js';
import { initTrends } from './modules/trends.js';
import { initMap } from './modules/map.js';
import { initIntellectualMap, isIntellectualMapLink } from './modules/intellectual-map.js';
import { initProfile, renderProfile, checkAndSyncSession } from './modules/profile.js';

// ── Tab routing ───────────────────────────────────────────────────────

const pages = document.querySelectorAll('.m-page');
const navBtns = document.querySelectorAll('.m-nav-btn');

function switchTab(targetPage) {
    pages.forEach(p => p.classList.toggle('active', p.dataset.page === targetPage));
    navBtns.forEach(b => b.classList.toggle('active', b.dataset.page === targetPage));

    const profileHeaderBtn = document.getElementById('btn-profile-header');
    if (profileHeaderBtn) {
        profileHeaderBtn.classList.toggle('active', targetPage === 'profile');
    }

    if (targetPage === 'profile') {
        renderProfile();
        checkAndSyncSession();
    }
    if (targetPage === 'thinking') thinking.activate();

    // Scroll page to top on switch
    const activePage = document.getElementById(`page-${targetPage}`);
    if (activePage) activePage.scrollTop = 0;
}

navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        switchTab(btn.dataset.page);
        if (btn.dataset.page === 'map') initMap();
    });
});

const profileHeaderBtn = document.getElementById('btn-profile-header');
if (profileHeaderBtn) {
    profileHeaderBtn.addEventListener('click', () => {
        switchTab('profile');
    });
}

// Allow clubs tab back button to work
document.getElementById('nav-clubs').addEventListener('click', () => {
    // If in detail view, stay on clubs (detail view handles its own back)
});

// ── Init all modules ──────────────────────────────────────────────────

initEvents(initTrends(), () => {
    switchTab('trends');
    document.getElementById('nav-trends').focus();
});
const showClub = initClubs({
    getReaction: book => thinking.getReaction(book),
    rateClubBook: book => thinking.rateClubBook(book),
    axesFor: book => thinking.axesFor(book),
    getReadingTaste: () => thinking.getReadingTaste(),
});
initSearch();
initStats();
initProfile();
const thinking = initIntellectualMap((clubId, options) => {
    switchTab('clubs');
    showClub(clubId, options);
});

// ── Telegram WebApp (Mini App) initialization ────────────────────────
function initTelegram() {
    if (!window.Telegram?.WebApp) return;
    try {
        const tg = window.Telegram.WebApp;
        tg.ready();
        tg.expand();
    } catch (_) {}
}
if (window.Telegram?.WebApp) initTelegram();
else document.getElementById('telegram-sdk')?.addEventListener('load', initTelegram, { once: true });

function openLinkedMap() {
    if (isIntellectualMapLink()) switchTab('thinking');
}

window.addEventListener('hashchange', openLinkedMap);
switchTab(isIntellectualMapLink() ? 'thinking' : 'events');

