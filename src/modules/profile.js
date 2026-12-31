/**
 * profile.js — Личный профиль читателя (Этап 1: Local-First + Supabase Cloud Sync).
 * Хранение отметок «Прочитано» и «В планах» в localStorage и Supabase.
 * Вход по почте, расчёт совместимости с клубами.
 */

import { getDB } from '@db';
import { normalizeShelfTitle as normalizeTitle } from '../data/reading-rankings.js';
import {
    fetchCloudShelf, fetchCloudProfile, pushShelfChanges, updateCloudProfile, saveCloudClub,
    signOut as supabaseSignOut, onAuthStateChange
} from '../services/supabase.js';
import { planShelfChanges, queueBook, reconcileShelf } from '../services/shelf-sync.js';
import { readingQueue, moveReadingItem, sameOrder } from '../data/reading-order.js';
import { CLUB_WAIT_MS, canChangeClub, chooseClub, clubFromCloud, clubTime, shouldSendClub } from '../services/club-membership.js';
import { openAuthModal } from './authModal.js';
import { eyeButton, mapVisibility } from './map-visibility.js';

const STORAGE_KEY = 'bookuniverse_local_profile_v1';
const CLUB_KEY = 'bookuniverse_my_club_v1';
let currentCloudUser = null;
let sessionVersion = 0;
let runningSync = null;
let syncFailed = false;
let syncTimer;
let lastSync = 0;

function scopedKey(key, id = currentCloudUser?.id) {
    return id ? key + ':' + id : key;
}

// ── Helpers ──────────────────────────────────────────────────────────

export function getBookKey(book) {
    if (!book) return '';
    const a = (book.author || '').trim().toLowerCase();
    const t = normalizeTitle(book.title || '');
    return `${a}::${t}`;
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function pluralize(count, forms) {
    const n = Math.abs(count) % 100;
    const n1 = n % 10;
    if (n > 10 && n < 20) return forms[2];
    if (n1 > 1 && n1 < 5) return forms[1];
    if (n1 === 1) return forms[0];
    return forms[2];
}

// ── State Management ──────────────────────────────────────────────────

const DEFAULT_PROFILE = {
    user: {
        name: 'Читатель',
        avatar: '📚',
        bio: 'Исследую книжные миры',
        joinedDate: new Date().toISOString().split('T')[0]
    },
    books: {} // { [bookKey]: { status: 'read'|'want', dateAdded, title, author, coverUrl } }
};

function readProfile(id) {
    let parsed;
    try {
        parsed = JSON.parse(localStorage.getItem(scopedKey(STORAGE_KEY, id)));
    } catch { /* No local profile yet. */ }
    return {
        user: { ...DEFAULT_PROFILE.user, ...parsed?.user },
        books: parsed?.books || {},
        pendingBooks: parsed?.pendingBooks || {},
        pendingUser: parsed?.pendingUser || {},
        importedAt: parsed?.importedAt || null
    };
}

export function getAccountId() {
    return currentCloudUser?.id || null;
}

export function getProfile() {
    return readProfile(currentCloudUser?.id);
}

function saveProfile(profile) {
    localStorage.setItem(scopedKey(STORAGE_KEY), JSON.stringify(profile));
    window.dispatchEvent(new CustomEvent('profileUpdated', { detail: profile }));
}

function saveEdit(profile) {
    try {
        saveProfile(profile);
        scheduleSync();
        return true;
    } catch {
        showToast('Не удалось сохранить изменения на устройстве', 'ph-warning');
        return false;
    }
}

export function getBookStatus(book) {
    return getProfile().books[getBookKey(book)]?.status || null;
}

export function setBookStatus(book, status) {
    const key = getBookKey(book);
    if (!key) return false;
    const profile = getProfile();
    const at = new Date().toISOString();
    queueBook(profile, key, status ? {
        status, title: (book.title || '').trim(), author: (book.author || '').trim(),
        coverUrl: book.coverUrl && !book.coverUrl.startsWith('data:image/svg') ? book.coverUrl : null,
        dateAdded: at
    } : null, at);
    return saveEdit(profile);
}

export function updateUserProfile(changes) {
    const profile = getProfile();
    Object.assign(profile.user, changes);
    Object.assign(profile.pendingUser, changes);
    return saveEdit(profile);
}

// Older installations and guests have no reliable owner ID. Import only by explicit choice.
function localAdditions(profile) {
    if (!currentCloudUser) return [];
    const guest = readProfile(null);
    return Object.entries(guest.books).filter(([key, book]) => {
        if (!['read', 'want'].includes(book?.status) || profile.pendingBooks[key]) return false;
        const time = Date.parse(book.dateAdded) || 0;
        if (profile.importedAt && time <= Date.parse(profile.importedAt)) return false;
        const existing = profile.books[key];
        return !existing || (existing.status !== book.status && time > Date.parse(existing.dateAdded));
    });
}

function importLocalBooks() {
    const profile = getProfile();
    const additions = localAdditions(profile);
    if (!additions.length || !confirm(`Добавить отметки с этого устройства в профиль ${currentCloudUser.email}? Для совпадающих книг сохранится более свежий статус.`)) return;
    profile.importedAt = new Date().toISOString();
    for (const [key, book] of additions) {
        queueBook(profile, key, { ...book, dateAdded: book.dateAdded || profile.importedAt }, book.dateAdded || profile.importedAt);
    }
    saveEdit(profile);
}

function scheduleSync(delay = 200) {
    if (!currentCloudUser) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => syncWithCloud(true), delay);
}

async function syncAccount(user, version) {
    const userId = user.id;
    const sent = getProfile();
    const [remote, cloudProfile] = await Promise.all([fetchCloudShelf(userId), fetchCloudProfile(userId)]);
    if (version !== sessionVersion) return;
    const changes = planShelfChanges(sent, remote);
    let books = remote;
    if (changes.remove.length || Object.keys(changes.save).length) {
        await pushShelfChanges(userId, changes);
        if (version !== sessionVersion) return;
        books = await fetchCloudShelf(userId);
    }
    if (version !== sessionVersion) return;
    const updates = { ...sent.pendingUser };
    if (!cloudProfile || Object.keys(updates).length) await updateCloudProfile(userId, updates);
    if (version !== sessionVersion) return;
    const localClub = getSelectedClub();
    let cloudClub = clubFromCloud(cloudProfile?.my_club_id, cloudProfile?.my_club_saved_at);
    if (shouldSendClub(localClub, cloudClub)) {
        const saved = await saveCloudClub(userId, localClub.clubId, cloudClub?.clubId);
        if (version !== sessionVersion) return;
        cloudClub = clubFromCloud(saved?.my_club_id, saved?.my_club_saved_at);
        if (!cloudClub) throw new Error('Не удалось подтвердить выбор клуба');
    }

    const current = getProfile();
    Object.assign(current, reconcileShelf(current, sent, books));
    for (const [key, value] of Object.entries(sent.pendingUser)) {
        if (current.pendingUser[key] === value || (key === 'readingOrder' && sameOrder(current.pendingUser[key], value))) delete current.pendingUser[key];
    }
    for (const [field, value] of Object.entries({
        name: cloudProfile?.username ?? user.user_metadata?.username,
        avatar: cloudProfile?.avatar, bio: cloudProfile?.bio, readingOrder: cloudProfile?.reading_order
    })) {
        if (value != null && !(field in sent.pendingUser) && !(field in current.pendingUser)) current.user[field] = value;
    }
    const latest = getSelectedClub();
    if (cloudClub && latest?.clubId === localClub?.clubId && latest?.savedAt === localClub?.savedAt) {
        const changed = cloudClub.clubId !== latest?.clubId;
        if (changed || cloudClub.savedAt !== latest.savedAt || 'replaces' in latest) {
            const confirmed = changed ? cloudClub : { ...latest, ...cloudClub };
            delete confirmed.replaces;
            localStorage.setItem(scopedKey(CLUB_KEY), JSON.stringify(confirmed));
            if (changed && latest && 'replaces' in latest) showToast('Сохранён клуб из аккаунта. Проверьте выбор в профиле.', 'ph-info');
            window.dispatchEvent(new Event('selectedClubUpdated'));
        }
    }
    if (JSON.stringify(current) !== JSON.stringify(getProfile())) saveProfile(current);
    lastSync = Date.now();
}

export async function syncWithCloud(silent = false) {
    if (!currentCloudUser) return;
    if (runningSync) {
        runningSync.again = true;
        return runningSync.promise?.catch(() => {});
    }
    clearTimeout(syncTimer);
    const version = sessionVersion;
    const task = { again: false };
    runningSync = task;
    window.dispatchEvent(new Event('mapSyncRequested'));
    syncFailed = false;
    renderProfile();
    task.promise = syncAccount(currentCloudUser, version);
    try {
        await task.promise;
        if (version === sessionVersion && !silent && !task.again) showToast('Полка синхронизирована', 'ph-cloud-check');
    } catch {
        if (version !== sessionVersion) return;
        syncFailed = true;
        if (!silent) showToast('Нет связи с облаком. Изменения сохранены на устройстве.', 'ph-warning');
    } finally {
        if (version === sessionVersion) {
            runningSync = null;
            renderProfile();
            if (task.again) scheduleSync(0);
        }
    }
}

// ── Club Matches Algorithm ───────────────────────────────────────────

export function calculateClubMatches(db) {
    const profile = getProfile();
    const readEntries = Object.entries(profile.books).filter(([_, b]) => b.status === 'read');
    if (readEntries.length === 0) return [];

    const readKeys = new Set(readEntries.map(([k]) => k));

    const matches = [];

    db.clubs.forEach(club => {
        const clubBooks = db.books.filter(b => b.clubId === club.id);
        const matched = [];
        const seenTitles = new Set();

        clubBooks.forEach(b => {
            const k = getBookKey(b);
            const normT = normalizeTitle(b.title);
            if (readKeys.has(k) && !seenTitles.has(normT)) {
                seenTitles.add(normT);
                matched.push(b);
            }
        });

        if (matched.length > 0) {
            const city = db.cities.find(c => c.id === club.cityId);
            matches.push({
                club,
                city,
                matchedBooks: matched,
                matchCount: matched.length
            });
        }
    });

    return matches.sort((a, b) => b.matchCount - a.matchCount);
}

// ── Toast Notification ───────────────────────────────────────────────

export function showToast(message, icon = 'ph-check-circle') {
    let toast = document.getElementById('m-app-toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'm-app-toast';
        toast.className = 'm-toast';
        document.body.appendChild(toast);
    }
    toast.innerHTML = `<i class="ph ${icon}"></i> <span>${escapeHtml(message)}</span>`;
    toast.classList.add('visible');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
        toast.classList.remove('visible');
    }, 2400);
}

// ── Quick Book Status Picker (Action Sheet) ───────────────────────────

export function openBookStatusPicker(book, clubReview = '') {
    const currentStatus = getBookStatus(book);
    const existing = document.getElementById('m-book-action-sheet');
    if (existing) existing.remove();

    const sheet = document.createElement('div');
    sheet.id = 'm-book-action-sheet';
    sheet.className = 'm-action-sheet-backdrop';

    const coverHtml = book.coverUrl && !book.coverUrl.startsWith('data:image/svg')
        ? `<img src="${escapeHtml(book.coverUrl)}" alt="${escapeHtml(book.title)}" class="m-action-sheet-cover" referrerpolicy="no-referrer" onerror="this.replaceWith(document.createTextNode('📖'))" />`
        : `<div class="m-action-sheet-cover-fallback">📖</div>`;

    sheet.innerHTML = `
    <div class="m-action-sheet">
        <div class="m-action-sheet-handle"></div>
        <div class="m-action-sheet-header">
            ${coverHtml}
            <div class="m-action-sheet-info">
                <div class="m-action-sheet-title">${escapeHtml(book.title)}</div>
                ${book.author ? `<div class="m-action-sheet-author">${escapeHtml(book.author)}</div>` : ''}
            </div>
            <button type="button" class="m-action-sheet-close"><i class="ph ph-x"></i></button>
        </div>
        ${clubReview ? `<p class="m-action-sheet-review">${escapeHtml(clubReview)}</p>` : ''}
        <div class="m-action-sheet-actions">
            <button type="button" class="m-action-btn ${currentStatus === 'read' ? 'active' : ''}" data-status="read">
                <i class="ph-fill ph-check-circle"></i>
                <div class="m-action-btn-text">
                    <span class="m-action-btn-title">Прочитано</span>
                    <span class="m-action-btn-sub">Добавить в прочитанные книги</span>
                </div>
                ${currentStatus === 'read' ? '<i class="ph ph-check m-action-btn-check"></i>' : ''}
            </button>
            <button type="button" class="m-action-btn ${currentStatus === 'want' ? 'active' : ''}" data-status="want">
                <i class="ph-fill ph-bookmark-simple"></i>
                <div class="m-action-btn-text">
                    <span class="m-action-btn-title">В планах</span>
                    <span class="m-action-btn-sub">Хочу прочитать и обсудить</span>
                </div>
                ${currentStatus === 'want' ? '<i class="ph ph-check m-action-btn-check"></i>' : ''}
            </button>
            ${currentStatus ? `
            <button type="button" class="m-action-btn remove" data-status="remove">
                <i class="ph ph-trash"></i>
                <div class="m-action-btn-text">
                    <span class="m-action-btn-title">Убрать из профиля</span>
                    <span class="m-action-btn-sub">Удалить отметку</span>
                </div>
            </button>` : ''}
        </div>
    </div>`;

    document.body.appendChild(sheet);

    function close() {
        sheet.classList.remove('open');
        setTimeout(() => sheet.remove(), 250);
    }

    sheet.querySelector('.m-action-sheet-close').addEventListener('click', close);
    sheet.addEventListener('click', e => {
        if (e.target === sheet) close();
    });

    sheet.querySelectorAll('.m-action-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const action = btn.dataset.status;
            if (action === 'remove') {
                if (!setBookStatus(book, null)) return;
                showToast('Удалено из профиля', 'ph-trash');
            } else if (action === 'read') {
                if (!setBookStatus(book, 'read')) return;
                showToast('Отмечено как прочитанное ✓', 'ph-check-circle');
            } else if (action === 'want') {
                if (!setBookStatus(book, 'want')) return;
                showToast('Добавлено в планы 🔖', 'ph-bookmark-simple');
            }
            close();
        });
    });

    requestAnimationFrame(() => sheet.classList.add('open'));
}

// ── Profile Screen Rendering ──────────────────────────────────────────

const AVAILABLE_AVATARS = ['📚', '☕', '🦉', '🪐', '📖', '✨', '🦊', '🐉', '🎨', '🦁', '🌿', '🧭'];

let activeProfileTab = 'read'; // 'read' | 'want' | 'clubs'
// ── Club Selector ────────────────────────────────────────────────────────────

let clubTimer;
let clubDialog;

export function getSelectedClub() {
    try {
        const raw = localStorage.getItem(scopedKey(CLUB_KEY));
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.clubId && String(parsed.clubId).startsWith('custom::') && !parsed.isCustom) {
                return clubFromCloud(parsed.clubId, parsed.savedAt);
            }
            if (parsed && (parsed.clubId || parsed.customName)) {
                return parsed;
            }
        }
    } catch (_) {}

    // Fallback to Supabase user_metadata if available
    try {
        const metaClub = currentCloudUser?.user_metadata?.my_club;
        if (metaClub && (metaClub.clubId || metaClub.customName)) {
            const normalized = metaClub.clubId && String(metaClub.clubId).startsWith('custom::') && !metaClub.isCustom
                ? clubFromCloud(metaClub.clubId, metaClub.savedAt)
                : metaClub;
            if (normalized) {
                localStorage.setItem(scopedKey(CLUB_KEY), JSON.stringify(normalized));
                return normalized;
            }
        }
    } catch (_) {}

    return null;
}

function saveClubChoice(payload, replacing) {
    const data = chooseClub(getSelectedClub(), payload, replacing);
    if (!data) return false;
    if (!currentCloudUser) delete data.replaces;
    try {
        localStorage.setItem(scopedKey(CLUB_KEY), JSON.stringify(data));
    } catch {
        showToast('Не удалось сохранить клуб на устройстве', 'ph-warning');
        return false;
    }
    window.dispatchEvent(new Event('selectedClubUpdated'));
    scheduleSync();
    return true;
}

function isOnlineCityObj(city) {
    if (!city || !city.name) return false;
    return city.name.trim().toLowerCase() === 'онлайн';
}

function getOnlineCityIds(db) {
    return (db.cities || [])
        .filter(c => isOnlineCityObj(c))
        .map(c => c.id);
}

// The map can select a first club. Replacements require opening the profile dialog.
export function selectCatalogClub(clubId) {
    const current = getSelectedClub();
    if (current) return current.clubId === clubId;
    return saveCatalogClub(clubId, getDB(), null);
}

function saveCatalogClub(clubId, db, replacing) {
    const club = db.clubs.find(item => item.id === clubId);
    if (!club) return false;
    const isOnline = club.isOnline || club.online || club.cityId === 'online' || getOnlineCityIds(db).includes(club.cityId);
    const cityName = isOnline ? 'Онлайн' : db.cities.find(city => city.id === club.cityId)?.name ?? '';
    return saveClubChoice({ clubId, clubName: club.name, clubColor: club.color, cityName, isCustom: false }, replacing);
}

function buildClubHeroBadgeHtml(db) {
    const myClub = getSelectedClub();
    if (!myClub || (!myClub.clubId && !myClub.customName)) {
        return '';
    }

    if (myClub.isCustom || String(myClub.clubId || '').startsWith('custom::')) {
        const customName = myClub.customName || String(myClub.clubId).split('::')[1] || 'Мой клуб';
        const statusLabel = myClub.status === 'verified' ? 'Подтверждён' : 'На проверке';
        const statusClass = myClub.status === 'verified' ? 'is-verified' : 'is-pending';
        return `
        <div class="m-profile-club-hero-badge">
            <div class="m-profile-club-chip ${statusClass}" style="--club-color: #fbbf24">
                <i class="ph-fill ph-clock-countdown m-profile-club-chip-icon"></i>
                <span class="m-profile-club-chip-name">${escapeHtml(customName)}</span>
                <span class="m-profile-club-status-pill">${statusLabel}</span>
            </div>
        </div>`;
    }

    const club = (db.clubs || []).find(c => c.id === myClub.clubId);
    const clubName = club?.name || myClub.clubName || 'Мой книжный клуб';

    const clubColor = club?.color || myClub.clubColor || '#a78bfa';
    const onlineCityIds = getOnlineCityIds(db);
    let cityName = myClub.cityName || '';
    if (club) {
        const isOnline = club.isOnline || club.online || club.cityId === 'online' || onlineCityIds.includes(club.cityId);
        const cityObj = isOnline ? { name: 'Онлайн' } : (db.cities || []).find(c => c.id === club.cityId);
        if (cityObj?.name) cityName = cityObj.name;
    }

    return `
    <div class="m-profile-club-hero-badge">
        <div class="m-profile-club-chip" style="--club-color: ${escapeHtml(clubColor)}">
            <i class="ph-fill ph-users-three m-profile-club-chip-icon"></i>
            <span class="m-profile-club-chip-name">${escapeHtml(clubName)}</span>
            ${cityName ? `<span class="m-profile-club-chip-city">· ${escapeHtml(cityName)}</span>` : ''}
        </div>
    </div>`;
}

function buildClubSelectorHtml(db) {
    const ONLINE_ID = '__online__';
    const onlineCityIds = getOnlineCityIds(db);

    // Offline cities (with clubs) deduplicated from "Онлайн"
    const offlineCities = (db.cities || []).filter(c =>
        !isOnlineCityObj(c) && (db.clubs || []).some(cl => cl.cityId === c.id)
    );

    const hasOnlineClubs = (db.clubs || []).some(cl =>
        cl.isOnline || cl.online || cl.cityId === 'online' || onlineCityIds.includes(cl.cityId)
    );

    const cities = [...offlineCities];
    if (hasOnlineClubs) {
        cities.push({ id: ONLINE_ID, name: 'Онлайн' });
    }

    const cityOptions = cities.map(c =>
        `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`
    ).join('');

    return `
    <div class="m-profile-club-section" id="m-club-picker-section">
        <div class="m-profile-club-header-row">
            <div class="m-profile-club-label"><i class="ph-fill ph-users-three"></i> Мой книжный клуб</div>
            <button type="button" class="m-profile-club-toggle-custom" id="m-btn-toggle-custom-club">
                Нет моего клуба? Добавить
            </button>
        </div>

        <!-- Режим 1: Выбор из списка -->
        <div id="m-club-list-mode">
            <div class="m-profile-club-selects">
                <select class="m-profile-club-select" id="m-club-city-select" aria-label="Город">
                    <option value="">— выберите город —</option>
                    ${cityOptions}
                </select>
                <select class="m-profile-club-select" id="m-club-club-select" aria-label="Книжный клуб" disabled>
                    <option value="">— сначала выберите город —</option>
                </select>
            </div>
            <button type="button" class="m-profile-club-save-btn" id="m-club-save-btn" disabled>
                <i class="ph ph-floppy-disk"></i> Сохранить
            </button>
        </div>

        <!-- Режим 2: Ручное добавление клуба (на проверку) -->
        <div id="m-club-custom-mode" style="display: none;">
            <div class="m-profile-club-custom-fields">
                <input type="text" class="m-profile-club-input" id="m-custom-club-name"
                    placeholder="Название клуба или ссылка на Telegram" maxlength="80" />
                <input type="text" class="m-profile-club-input" id="m-custom-club-contact"
                    placeholder="Город, сайт или соцсеть (если без Telegram)" maxlength="120" />
                <div class="m-profile-club-custom-note">
                    <i class="ph ph-info"></i> Заявка получит статус «На проверке» — мы проверим клуб вручную.
                </div>
            </div>
            <button type="button" class="m-profile-club-save-btn" id="m-custom-club-save-btn" disabled>
                <i class="ph ph-paper-plane-tilt"></i> Сохранить
            </button>
        </div>
    </div>`;
}

function openClubDialog(db) {
    const current = getSelectedClub();
    if (!current || !canChangeClub(current) || clubDialog?.open) return;
    const dialog = document.createElement('dialog');
    clubDialog = dialog;
    dialog.className = 'm-club-dialog';
    dialog.setAttribute('aria-labelledby', 'club-dialog-title');
    dialog.innerHTML = `
        <h2 id="club-dialog-title">Сменить клуб</h2>
        <p>После сохранения снова сменить клуб можно будет через 14 дней.</p>
        ${buildClubSelectorHtml(db)}
        <button type="button" class="m-club-quiet" id="cancel-club-change">Отмена</button>`;
    dialog.addEventListener('close', () => {
        dialog.remove();
        if (clubDialog === dialog) clubDialog = null;
    });
    dialog.querySelector('#cancel-club-change').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const box = dialog.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right ||
            event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
    attachClubSelectorListeners(dialog, db, current.clubId ?? null);
    document.body.appendChild(dialog);
    dialog.showModal();
}

function attachClubSelectorListeners(container, db, replacing = null) {
    const ONLINE_ID = '__online__';
    const onlineCityIds = getOnlineCityIds(db);

    const citySelect = container.querySelector('#m-club-city-select');
    const clubSelect = container.querySelector('#m-club-club-select');
    const saveBtn = container.querySelector('#m-club-save-btn');

    const toggleBtn = container.querySelector('#m-btn-toggle-custom-club');
    const listMode = container.querySelector('#m-club-list-mode');
    const customMode = container.querySelector('#m-club-custom-mode');
    const customNameInput = container.querySelector('#m-custom-club-name');
    const customContactInput = container.querySelector('#m-custom-club-contact');
    const customSaveBtn = container.querySelector('#m-custom-club-save-btn');

    if (toggleBtn && listMode && customMode) {
        let isCustomOpen = false;
        toggleBtn.addEventListener('click', () => {
            isCustomOpen = !isCustomOpen;
            listMode.style.display = isCustomOpen ? 'none' : 'block';
            customMode.style.display = isCustomOpen ? 'block' : 'none';
            toggleBtn.textContent = isCustomOpen ? '← Выбрать из списка' : 'Нет моего клуба? Добавить';
        });
    }

    if (customNameInput && customSaveBtn) {
        const updateCustomBtnState = () => {
            const contact = customContactInput?.value.trim() || '';
            const name = customNameInput.value.trim() || contact;
            customSaveBtn.disabled = !name || `custom::${name}::${contact}::pending` === replacing;
        };
        customNameInput.addEventListener('input', updateCustomBtnState);
        customNameInput.addEventListener('change', updateCustomBtnState);
        if (customContactInput) {
            customContactInput.addEventListener('input', updateCustomBtnState);
            customContactInput.addEventListener('change', updateCustomBtnState);
        }

        customSaveBtn.addEventListener('click', async () => {
            const customName = customNameInput.value.trim() || (customContactInput?.value || '').trim();
            if (!customName) return;
            const customContact = (customContactInput?.value || '').trim();
            const serializedId = `custom::${customName}::${customContact}::pending`;

            if (!saveClubChoice({
                clubId: serializedId,
                isCustom: true,
                customName,
                customContact,
                status: 'pending'
            }, replacing)) return;
            clubDialog?.close();
            showToast('Клуб отправлен на проверку!', 'ph-clock-countdown');
            renderProfile();
        });
    }

    if (!citySelect || !clubSelect || !saveBtn) return;

    citySelect.addEventListener('change', () => {
        const cityId = citySelect.value;
        clubSelect.innerHTML = '';
        if (!cityId) {
            clubSelect.innerHTML = '<option value="">— сначала выберите город —</option>';
            clubSelect.disabled = true;
            saveBtn.disabled = true;
            return;
        }
        let clubs;
        if (cityId === ONLINE_ID) {
            clubs = (db.clubs || []).filter(c =>
                c.isOnline || c.online || c.cityId === 'online' || onlineCityIds.includes(c.cityId)
            );
        } else {
            clubs = (db.clubs || []).filter(c => c.cityId === cityId);
        }
        clubSelect.innerHTML = '<option value="">— выберите клуб —</option>' +
            clubs.filter(c => c.id !== replacing).map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
        clubSelect.disabled = false;
        saveBtn.disabled = true;
    });

    clubSelect.addEventListener('change', () => {
        saveBtn.disabled = !clubSelect.value;
    });

    saveBtn.addEventListener('click', () => {
        if (!clubSelect.value || !saveCatalogClub(clubSelect.value, db, replacing)) return;
        clubDialog?.close();
        showToast('Клуб сохранён!', 'ph-users-three');
        renderProfile();
    });
}

export function checkAndSyncSession() {
    if (currentCloudUser && !runningSync) scheduleSync(0);
}

export function openReadingOrder({ host, onPreview, onClose, step = 0, inForecast = () => true } = {}) {
    const profile = getProfile();
    const queue = readingQueue(profile.books, profile.user.readingOrder);
    if (queue.length < 2 || document.getElementById('reading-order-dialog')) return;
    const original = queue.map(([key]) => key);
    const dialog = document.createElement(host ? 'section' : 'dialog');
    dialog.id = 'reading-order-dialog';
    dialog.className = host ? 'm-reading-dialog m-reading-inline' : 'm-club-dialog m-reading-dialog';
    dialog.setAttribute('aria-labelledby', 'reading-order-title');
    dialog.innerHTML = `<header><h2 id="reading-order-title">Порядок чтения</h2>
        <p>${host ? 'Меняйте очередь стрелками или мышью. Прогноз обновляется сразу.' : 'Перемещайте книги стрелками или перетаскивайте их мышью.'}</p></header>
        <ol></ol><footer><button type="button" data-cancel>Отмена</button>
        <button type="button" data-save disabled>Сохранить</button></footer>`;
    const list = dialog.querySelector('ol');
    const save = dialog.querySelector('[data-save]');
    function highlight(count) {
        step = count;
        let position = 0;
        for (const [i, item] of Array.from(list.children).entries()) {
            const visible = inForecast(queue[i][1]);
            if (visible) position++;
            item.classList.toggle('is-included', visible && position <= step);
            item.setAttribute('aria-current', visible && position === step ? 'step' : 'false');
        }
    }
    function reveal(row) {
        if (!row) return;
        const box = list.getBoundingClientRect();
        const bounds = row.getBoundingClientRect();
        if (bounds.top < box.top) list.scrollTop += bounds.top - box.top;
        else if (bounds.bottom > box.bottom) list.scrollTop += bounds.bottom - box.bottom;
    }
    let dragging = null;
    function draw() {
        list.innerHTML = queue.map(([, book], index) => `<li draggable="true" data-row="${index}">
            <span>${index + 1}</span>
            <div><strong>${escapeHtml(book.title)}</strong><small>${escapeHtml(book.author || '')}</small></div>
            <button type="button" data-move="-1" aria-label="Выше · ${escapeHtml(book.title)}" ${index === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" data-move="1" aria-label="Ниже · ${escapeHtml(book.title)}" ${index === queue.length - 1 ? 'disabled' : ''}>↓</button>
        </li>`).join('');
        save.disabled = sameOrder(original, queue.map(([key]) => key));
        highlight(step);
    }
    function move(from, to) {
        if (from === to) return;
        moveReadingItem(queue, from, to);
        draw();
        onPreview?.(queue.map(([key]) => key));
        const row = list.children[to];
        const next = row.querySelector(`[data-move="${Math.sign(to - from)}"]:enabled`) ?? row.querySelector('button:enabled');
        next.focus({ preventScroll: true });
        reveal(row);
    }
    list.addEventListener('click', event => {
        const button = event.target.closest('[data-move]');
        if (!button || button.disabled) return;
        const from = Number(button.closest('li').dataset.row);
        move(from, from + Number(button.dataset.move));
    });
    list.addEventListener('dragstart', event => {
        dragging = Number(event.target.closest('li').dataset.row);
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(dragging));
    });
    function clearTarget() {
        list.querySelector('.is-target')?.classList.remove('is-target');
    }
    list.addEventListener('dragover', event => {
        if (dragging === null) return;
        event.preventDefault();
        clearTarget();
        event.target.closest('li')?.classList.add('is-target');
    });
    list.addEventListener('dragend', () => { dragging = null; clearTarget(); });
    list.addEventListener('drop', event => {
        event.preventDefault();
        const row = event.target.closest('li');
        clearTarget();
        if (row && dragging !== null) move(dragging, Number(row.dataset.row));
        dragging = null;
    });
    function close(saved = false) {
        if (!host) return dialog.close();
        dialog.remove();
        onClose?.(saved);
    }
    dialog.querySelector('[data-cancel]').onclick = () => close();
    dialog.addEventListener('keydown', event => {
        if (host && event.key === 'Escape') close();
    });
    save.onclick = () => {
        const current = getProfile();
        const readingOrder = readingQueue(current.books, queue.map(([key]) => key)).map(([key]) => key);
        if (updateUserProfile({ readingOrder })) {
            close(true);
            showToast('Порядок чтения сохранён', 'ph-check-circle');
        }
    };
    dialog.onclose = () => dialog.remove();
    draw();
    if (!host) {
        document.body.appendChild(dialog);
        dialog.showModal();
        return;
    }
    host.appendChild(dialog);
    reveal(list.querySelector('[aria-current="step"]'));
    return { highlight };
}

export function renderProfile() {
    const container = document.getElementById('profile-content');
    if (!container) return;

    const db = getDB();
    const profile = getProfile();

    const readBooks = Object.values(profile.books).filter(b => b.status === 'read');
    const wantBooks = readingQueue(profile.books, profile.user.readingOrder).map(([, book]) => book);
    const clubMatches = calculateClubMatches(db);

    const clubHeroBadgeHtml = buildClubHeroBadgeHtml(db);
    const membership = getSelectedClub();
    const clubSelectorHtml = !membership && (!currentCloudUser || lastSync) ? buildClubSelectorHtml(db) : '';

    const totalRead = readBooks.length;
    const totalWant = wantBooks.length;

    // Cloud session check & user display
    let displayName = profile.user.name;
    let userSub = profile.user.bio;
    if (currentCloudUser) {
        const meta = currentCloudUser.user_metadata || {};
        if (!lastSync && meta.username && !profile.pendingUser.name) displayName = meta.username;
        if (meta.telegram_username) userSub = '@' + meta.telegram_username + ' · Авторизован через Telegram';
        else if (currentCloudUser.email && !currentCloudUser.email.includes('@telegram.bookuniverse')) userSub = currentCloudUser.email + ' · Облачный профиль';
        else if (meta.telegram_id) userSub = 'Telegram ID: ' + meta.telegram_id + ' · Синхронизировано';
    }

    // Header & User Info
    const heroHtml = `
    <div class="m-profile-hero">
        <div class="m-profile-avatar-wrap">
            <button type="button" class="m-profile-avatar" id="btn-change-avatar" title="Сменить аватар">
                ${escapeHtml(profile.user.avatar || '📚')}
                <span class="m-avatar-edit-icon"><i class="ph ph-pencil-simple"></i></span>
            </button>
        </div>
        <div class="m-profile-user-info">
            <div class="m-profile-name-row">
                <span class="m-profile-name" id="profile-name-display">${escapeHtml(displayName)}</span>
                ${currentCloudUser ? '<span class="m-profile-badge-auth" title="Авторизован"><i class="ph-fill ph-check-circle"></i></span>' : ''}
                <button type="button" class="m-profile-edit-name-btn" id="btn-edit-name" title="Изменить имя">
                    <i class="ph ph-pencil-simple"></i>
                </button>
            </div>
            <div class="m-profile-bio">${escapeHtml(userSub)}</div>
            ${clubHeroBadgeHtml}
        </div>
    </div>

    ${clubSelectorHtml}

    <!-- Counters -->
    <div class="m-profile-stats-row">
        <div class="m-profile-stat-box ${activeProfileTab === 'read' ? 'active' : ''}" data-tab="read">
            <div class="m-profile-stat-val">${totalRead}</div>
            <div class="m-profile-stat-lbl">${pluralize(totalRead, ['прочитана', 'прочитано', 'прочитано'])}</div>
        </div>
        <div class="m-profile-stat-box ${activeProfileTab === 'want' ? 'active' : ''}" data-tab="want">
            <div class="m-profile-stat-val">${totalWant}</div>
            <div class="m-profile-stat-lbl">${pluralize(totalWant, ['в планах', 'в планах', 'в планах'])}</div>
        </div>
    </div>

    <!-- Tabs switcher -->
    <div class="m-profile-tabs">
        <button type="button" class="m-profile-tab ${activeProfileTab === 'read' ? 'active' : ''}" data-tab="read">
            <i class="ph-fill ph-check-circle"></i> Прочитано (${totalRead})
        </button>
        <button type="button" class="m-profile-tab ${activeProfileTab === 'want' ? 'active' : ''}" data-tab="want">
            <i class="ph-fill ph-bookmark-simple"></i> В планах (${totalWant})
        </button>
    </div>`;

    // Tab content
    let tabContentHtml = '';

    if (activeProfileTab === 'read') {
        if (totalRead === 0) {
            tabContentHtml = `
            <div class="m-profile-empty">
                <div class="m-profile-empty-icon">📖</div>
                <div class="m-profile-empty-title">Полка пока пуста</div>
                <div class="m-profile-empty-desc">
                    Отмечайте прочитанные книги с помощью кнопки <i class="ph ph-bookmark-simple"></i> в карточках событий, клубов или поиске.
                </div>
            </div>`;
        } else {
            const visibility = mapVisibility(localStorage, getAccountId());
            const items = readBooks.map((book, index) => {
                const coverHtml = book.coverUrl
                    ? `<img src="${escapeHtml(book.coverUrl)}" alt="${escapeHtml(book.title)}" class="m-shelf-cover" referrerpolicy="no-referrer" onerror="this.replaceWith(document.createTextNode('📖'))" />`
                    : `<div class="m-shelf-cover-fallback">📖</div>`;
                return `
                <div class="m-shelf-item" data-title="${escapeHtml(book.title)}" data-author="${escapeHtml(book.author)}">
                    <div class="m-shelf-cover-wrap">
                        ${coverHtml}
                        <button type="button" class="m-shelf-status-btn is-read" title="Изменить статус">
                            <i class="ph-fill ph-check-circle"></i>
                        </button>
                        ${eyeButton(visibility.isHidden(book), index)}
                    </div>
                    <div class="m-shelf-info">
                        <div class="m-shelf-title">${escapeHtml(book.title)}</div>
                        ${book.author ? `<div class="m-shelf-author">${escapeHtml(book.author)}</div>` : ''}
                    </div>
                </div>`;
            }).join('');
            tabContentHtml = `<div class="m-shelf-grid">${items}</div>`;
        }
    } else if (activeProfileTab === 'want') {
        if (totalWant === 0) {
            tabContentHtml = `
            <div class="m-profile-empty">
                <div class="m-profile-empty-icon">🔖</div>
                <div class="m-profile-empty-title">Список планов пуст</div>
                <div class="m-profile-empty-desc">
                    Добавляйте книги, которые хотите прочитать и обсудить на встречах книжных клубов.
                </div>
            </div>`;
        } else {
            const visibility = mapVisibility(localStorage, getAccountId());
            const items = wantBooks.map((book, index) => {
                const coverHtml = book.coverUrl
                    ? `<img src="${escapeHtml(book.coverUrl)}" alt="${escapeHtml(book.title)}" class="m-shelf-cover" referrerpolicy="no-referrer" onerror="this.replaceWith(document.createTextNode('📖'))" />`
                    : `<div class="m-shelf-cover-fallback">📖</div>`;
                return `
                <div class="m-shelf-item" data-title="${escapeHtml(book.title)}" data-author="${escapeHtml(book.author)}">
                    <div class="m-shelf-cover-wrap">
                        ${coverHtml}
                        <button type="button" class="m-shelf-status-btn is-want" title="Изменить статус">
                            <i class="ph-fill ph-bookmark-simple"></i>
                        </button>
                        <span class="m-reading-number">${index + 1}</span>
                        ${eyeButton(visibility.isHidden(book), index)}
                    </div>
                    <div class="m-shelf-info">
                        <div class="m-shelf-title">${escapeHtml(book.title)}</div>
                        ${book.author ? `<div class="m-shelf-author">${escapeHtml(book.author)}</div>` : ''}
                    </div>
                </div>`;
            }).join('');
            tabContentHtml = `${wantBooks.length > 1 ? '<button type="button" class="m-reading-edit" data-reading-order>Порядок чтения</button>' : ''}
                <div class="m-shelf-grid">${items}</div>`;
        }
    }

    let syncCardHtml;
    if (currentCloudUser) {
        const pending = Object.keys(profile.pendingBooks).length || Object.keys(profile.pendingUser).length;
        const ready = !syncFailed && !runningSync && !pending && lastSync;
        const syncLabel = runningSync ? 'Синхронизация…'
            : syncFailed ? 'Не удалось синхронизировать полку'
            : ready ? 'Полка синхронизирована' : 'Ожидает синхронизации';
        const additions = ready ? localAdditions(profile).length : 0;
        syncCardHtml = `
        <div class="m-profile-sync-teaser ${ready ? 'is-connected' : ''}">
            <div class="m-sync-icon ${ready ? 'success' : ''}"><i class="ph ph-${ready ? 'cloud-check' : syncFailed ? 'cloud-slash' : 'arrows-clockwise'}"></i></div>
            <div class="m-sync-text">
                <div class="m-sync-title" role="status">${syncLabel}</div>
                <div class="m-sync-desc"><strong>${escapeHtml(currentCloudUser.email || 'Облачный профиль')}</strong></div>
                ${syncFailed ? '<div class="m-sync-desc">Изменения на устройстве сохранены. Проверьте связь и повторите попытку.</div>' : ''}
                ${additions ? `<div class="m-sync-desc">На устройстве есть дополнительные книги или более свежие отметки. Их можно перенести в этот профиль.</div>
                    <button type="button" class="m-sync-btn primary" id="btn-import-books">Добавить с устройства · ${additions}</button>` : ''}
                <div class="m-sync-actions">
                    <button type="button" class="m-sync-btn secondary" id="btn-cloud-sync-now" ${runningSync ? 'disabled' : ''}>
                        <i class="ph ph-arrows-clockwise ${runningSync ? 'ph-spin' : ''}"></i> ${syncFailed ? 'Повторить' : 'Синхронизировать'}
                    </button>
                    <button type="button" class="m-sync-btn logout" id="btn-cloud-logout">
                        <i class="ph ph-sign-out"></i> Выйти
                    </button>
                </div>
            </div>
        </div>`;
    } else {
        syncCardHtml = `
        <div class="m-profile-sync-teaser">
            <div class="m-sync-icon"><i class="ph ph-cloud-arrow-up"></i></div>
            <div class="m-sync-text">
                <div class="m-sync-title">Книги на этом устройстве</div>
                <div class="m-sync-desc">Войдите с одной почтой на телефоне и компьютере, чтобы синхронизировать прочитанное и планы.</div>
                <div class="m-sync-actions">
                    <button type="button" class="m-sync-btn primary" id="btn-cloud-login">
                        <i class="ph ph-envelope-simple"></i> Вход и регистрация
                    </button>
                </div>
            </div>
        </div>`;
    }

    container.innerHTML = heroHtml + syncCardHtml + tabContentHtml;
    container.querySelector('[data-reading-order]')?.addEventListener('click', () => {
        const editor = document.querySelector('#thinking-content [data-reading-order]');
        const tab = document.querySelector('.m-nav-btn[data-page="thinking"]');
        if (!editor || !tab) return openReadingOrder();
        tab.click();
        if (editor.getAttribute('aria-expanded') !== 'true') editor.click();
    });
    clearTimeout(clubTimer);
    if (membership) {
        const showChange = () => {
            const current = getSelectedClub();
            if (!current || current.clubId !== membership.clubId) return;
            if (!canChangeClub(current)) {
                const remaining = clubTime(current.savedAt) + CLUB_WAIT_MS - Date.now();
                clubTimer = setTimeout(showChange, Math.min(remaining, 2147483647));
                return;
            }
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'm-club-quiet';
            button.setAttribute('aria-haspopup', 'dialog');
            button.textContent = 'Сменить клуб';
            button.addEventListener('click', () => openClubDialog(db));
            container.appendChild(button);
        };
        showChange();
    }

    // Attach listeners
    // Tab switching
    container.querySelectorAll('[data-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
            activeProfileTab = btn.dataset.tab;
            renderProfile();
        });
    });

    container.querySelector('#btn-cloud-login')?.addEventListener('click', () => openAuthModal());
    container.querySelector('#btn-import-books')?.addEventListener('click', importLocalBooks);
    container.querySelector('#btn-cloud-sync-now')?.addEventListener('click', () => syncWithCloud(false));
    container.querySelector('#btn-cloud-logout')?.addEventListener('click', async () => {
        if (!confirm('Выйти из аккаунта на этом устройстве?')) return;
        try {
            await supabaseSignOut();
            showToast('Вы вышли из аккаунта', 'ph-sign-out');
        } catch {
            showToast('Не удалось выйти. Проверьте подключение.', 'ph-warning');
        }
    });

    // Edit Name
    const editNameBtn = container.querySelector('#btn-edit-name');
    if (editNameBtn) {
        editNameBtn.addEventListener('click', () => {
            const current = profile.user.name || 'Читатель';
            const newName = prompt('Введите ваше имя читателя:', current);
            if (newName && newName.trim()) {
                if (!updateUserProfile({ name: newName.trim() })) return;
                renderProfile();
                showToast('Имя обновлено', 'ph-user');
            }
        });
    }

    // Change Avatar
    const avatarBtn = container.querySelector('#btn-change-avatar');
    if (avatarBtn) {
        avatarBtn.addEventListener('click', () => {
            openAvatarPicker(profile.user.avatar);
        });
    }

    // Shelf item clicking to change status
    container.querySelectorAll('.m-shelf-item').forEach(el => {
        el.addEventListener('click', event => {
            const eye = event.target.closest('[data-eye]');
            if (eye) {
                const index = Number(eye.dataset.eye);
                const book = (activeProfileTab === 'want' ? wantBooks : readBooks)[index];
                const visibility = mapVisibility(localStorage, getAccountId());
                try { visibility.toggle(book); }
                catch { return showToast('Не удалось сохранить видимость книги', 'ph-warning'); }
                eye.outerHTML = eyeButton(visibility.isHidden(book), index);
                el.querySelector('[data-eye]').focus({ preventScroll: true });
                window.dispatchEvent(new Event('mapVisibilityChanged'));
                return;
            }
            const title = el.dataset.title;
            const author = el.dataset.author;
            const bookObj = Object.values(profile.books).find(b => b.title === title && b.author === author);
            if (bookObj) {
                openBookStatusPicker(bookObj);
            }
        });
    });

    // Club selector listeners
    attachClubSelectorListeners(container, db);
}

// ── Avatar Picker Modal ───────────────────────────────────────────────

function openAvatarPicker(currentAvatar) {
    const existing = document.getElementById('m-avatar-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'm-avatar-modal';
    modal.className = 'm-action-sheet-backdrop';

    const emojisHtml = AVAILABLE_AVATARS.map(em => `
        <button type="button" class="m-avatar-choice-btn ${em === currentAvatar ? 'selected' : ''}" data-emoji="${em}">
            ${em}
        </button>
    `).join('');

    modal.innerHTML = `
    <div class="m-action-sheet" style="max-width: 380px;">
        <div class="m-action-sheet-handle"></div>
        <div class="m-action-sheet-header">
            <div class="m-action-sheet-title">Выберите аватар читателя</div>
            <button type="button" class="m-action-sheet-close"><i class="ph ph-x"></i></button>
        </div>
        <div class="m-avatar-choices-grid">
            ${emojisHtml}
        </div>
    </div>`;

    document.body.appendChild(modal);

    function close() {
        modal.classList.remove('open');
        setTimeout(() => modal.remove(), 250);
    }

    modal.querySelector('.m-action-sheet-close').addEventListener('click', close);
    modal.addEventListener('click', e => {
        if (e.target === modal) close();
    });

    modal.querySelectorAll('.m-avatar-choice-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const em = btn.dataset.emoji;
            if (!updateUserProfile({ avatar: em })) return;
            close();
            renderProfile();
            showToast('Аватар обновлен', 'ph-sparkle');
        });
    });

    requestAnimationFrame(() => modal.classList.add('open'));
}

// ── Header Profile Badge ──────────────────────────────────────────────

export function updateHeaderProfileBadge() {
    const badge = document.getElementById('profile-badge-count');
    const profile = getProfile();
    const count = Object.values(profile.books).filter(b => b.status === 'read' || b.status === 'want').length;
    if (badge) {
        if (count > 0) {
            badge.textContent = count;
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }
}

// ── Init ──────────────────────────────────────────────────────────────

export function initProfile() {
    renderProfile();
    updateHeaderProfileBadge();
    // Don't issue Supabase requests while its auth callback holds the session lock.
    onAuthStateChange((event, session) => {
        const user = session?.user || null;
        const changed = currentCloudUser?.id !== user?.id;
        currentCloudUser = user;
        if (changed) {
            sessionVersion++;
            clubDialog?.close();
            document.querySelector('dialog#reading-order-dialog')?.close();
            clearTimeout(syncTimer);
            runningSync = null;
            lastSync = 0;
            syncFailed = false;
            window.dispatchEvent(new Event('mapAccountChanged'));
            window.dispatchEvent(new Event('profileUpdated'));
            window.dispatchEvent(new Event('selectedClubUpdated'));
            renderProfile();
        }
        if (user && (changed || event === 'INITIAL_SESSION' || event === 'SIGNED_IN')) scheduleSync(0);
    });

    window.addEventListener('storage', event => {
        if (event.key !== scopedKey(CLUB_KEY)) return;
        clubDialog?.close();
        window.dispatchEvent(new Event('selectedClubUpdated'));
        renderProfile();
        scheduleSync(0);
    });
    window.addEventListener('online', () => scheduleSync(0));
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') scheduleSync(0);
    });
    window.addEventListener('profileUpdated', () => {
        updateHeaderProfileBadge();
        const profilePage = document.getElementById('page-profile');
        if (profilePage?.classList.contains('active')) renderProfile();
    });
}


