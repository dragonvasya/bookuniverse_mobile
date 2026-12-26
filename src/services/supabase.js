/**
 * supabase.js — Сервис интеграции с Supabase и авторизации.
 * Поддерживает переменные окружения (.env), ручную настройку через UI,
 * авторизацию по почте и паролю или ссылке из письма.
 */

import { createClient } from '@supabase/supabase-js';

const STORAGE_CONFIG_KEY = 'bookuniverse_custom_supabase_config';

const DEFAULT_SUPABASE_URL = 'https://gnltkipbfsaecfmavpwp.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdubHRraXBiZnNhZWNmbWF2cHdwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE2MzIzMzQsImV4cCI6MjEwNzIwODMzNH0.5dRi2v2Ko_cTTcTwGezISO2Upl1lD1xiFSHUxSOK8cU';

let supabaseClient = null;

// ── Получение и сохранение конфигурации ─────────────────────────────────────

export function getSupabaseConfig() {
    let custom = null;
    try {
        const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
        if (raw) custom = JSON.parse(raw);
    } catch (_) {}

    const envUrl = import.meta.env.VITE_SUPABASE_URL || '';
    const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
    const envBot = import.meta.env.VITE_TELEGRAM_BOT_NAME || 'bookuniverse_club_bot';

    return {
        url: custom?.url || envUrl || DEFAULT_SUPABASE_URL,
        anonKey: custom?.anonKey || envKey || DEFAULT_SUPABASE_ANON_KEY,
        botName: custom?.botName || envBot || 'bookuniverse_club_bot',
        isCustom: !!(custom?.url && custom?.anonKey)
    };
}

export function saveSupabaseConfig(url, anonKey, botName) {
    try {
        if (!url && !anonKey) {
            localStorage.removeItem(STORAGE_CONFIG_KEY);
        } else {
            localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify({
                url: (url || '').trim(),
                anonKey: (anonKey || '').trim(),
                botName: (botName || '').trim()
            }));
        }
        supabaseClient = null; // сброс инстанса для реинициализации
        initSupabase();
        return true;
    } catch (e) {
        console.error('Ошибка сохранения конфигурации Supabase:', e);
        return false;
    }
}

export function isSupabaseConfigured() {
    const { url, anonKey } = getSupabaseConfig();
    return Boolean(url && anonKey && url.startsWith('http'));
}

// ── Инициализация клиента ───────────────────────────────────────────────────

export function getSupabase() {
    if (supabaseClient) return supabaseClient;
    return initSupabase();
}

function cleanSupabaseUrl(url) {
    if (!url) return '';
    return String(url)
        .trim()
        .replace(/\/rest\/v1\/?$/, '')
        .replace(/\/+$/, '');
}

export function initSupabase() {
    let { url, anonKey } = getSupabaseConfig();
    url = cleanSupabaseUrl(url);

    if (!url || !anonKey || !url.startsWith('http')) {
        supabaseClient = null;
        return null;
    }

    try {
        supabaseClient = createClient(url, anonKey, {
            global: {
                fetch: (url, options = {}) => {
                    const controller = new AbortController();
                    const abort = () => controller.abort();
                    if (options.signal?.aborted) abort();
                    else options.signal?.addEventListener('abort', abort, { once: true });
                    const timer = setTimeout(abort, 15000);
                    return fetch(url, { ...options, signal: controller.signal }).finally(() => {
                        clearTimeout(timer);
                        options.signal?.removeEventListener('abort', abort);
                    });
                }
            },
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true
            }
        });
        return supabaseClient;
    } catch (err) {
        console.warn('Не удалось инициализировать Supabase:', err);
        supabaseClient = null;
        return null;
    }
}

// ── Методы авторизации ──────────────────────────────────────────────────────

export async function getCurrentSession() {
    const sb = getSupabase();
    if (!sb) return null;
    try {
        const { data: { session }, error } = await sb.auth.getSession();
        if (error) throw error;
        return session;
    } catch (err) {
        console.warn('Ошибка получения сессии Supabase:', err);
        return null;
    }
}

export async function getCurrentUser() {
    const session = await getCurrentSession();
    return session?.user || null;
}

export function onAuthStateChange(callback) {
    const sb = getSupabase();
    if (!sb) return () => {};
    const { data: { subscription } } = sb.auth.onAuthStateChange((event, session) => {
        callback(event, session);
    });
    return () => subscription.unsubscribe();
}

/** Регистрация по Email и паролю */
export async function signUpWithEmail(email, password, username = '') {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase не настроен');

    const cleanEmail = (email || '').trim().toLowerCase();
    const redirectUrl = window.location.origin + window.location.pathname;

    const { data, error } = await sb.auth.signUp({
        email: cleanEmail,
        password,
        options: {
            emailRedirectTo: redirectUrl,
            data: {
                username: username.trim() || cleanEmail.split('@')[0],
                avatar: '📚'
            }
        }
    });

    if (error) throw error;
    return data;
}

/** Вход по Email и паролю */
export async function signInWithEmail(email, password) {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase не настроен');

    const cleanEmail = (email || '').trim().toLowerCase();
    const { data, error } = await sb.auth.signInWithPassword({
        email: cleanEmail,
        password
    });

    if (error) throw error;
    return data;
}

/** Вход по Magic Link без пароля */
export async function signInWithOtp(email) {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase не настроен');

    const cleanEmail = (email || '').trim().toLowerCase();
    const redirectUrl = window.location.origin + window.location.pathname;

    const { data, error } = await sb.auth.signInWithOtp({
        email: cleanEmail,
        options: {
            emailRedirectTo: redirectUrl
        }
    });

    if (error) throw error;
    return data;
}

/** Выход на этом устройстве не завершает сеансы на других устройствах. */
export async function signOut() {
    const sb = getSupabase();
    if (!sb) throw new Error('Сервис входа недоступен');
    const { error } = await sb.auth.signOut({ scope: 'local' });
    if (error) throw error;
}

// Keep the initiating account in every query. A later login must never redirect a pending write.
function cloud(userId) {
    const sb = getSupabase();
    if (!sb || !userId) throw new Error('Нет активного профиля');
    return sb;
}

export async function fetchCloudShelf(userId) {
    const sb = cloud(userId);
    const books = {};
    const pageSize = 500;
    for (let start = 0; ; start += pageSize) {
        const { data, error } = await sb.from('user_books')
            .select('book_key,status,title,author,cover_url,date_added')
            .eq('user_id', userId).order('book_key')
            .range(start, start + pageSize - 1);
        if (error) throw error;
        if (!Array.isArray(data)) throw new Error('Не удалось загрузить полку');
        for (const row of data) {
            books[row.book_key] = {
                status: row.status, title: row.title, author: row.author,
                coverUrl: row.cover_url, dateAdded: row.date_added
            };
        }
        if (data.length < pageSize) return books;
    }
}

export async function fetchCloudProfile(userId) {
    const { data, error } = await cloud(userId).from('profiles')
        .select('*').eq('id', userId).maybeSingle();
    if (error) throw error;
    return data;
}

export async function pushShelfChanges(userId, { save, remove }) {
    const sb = cloud(userId);
    const rows = Object.entries(save).map(([key, book]) => ({
        user_id: userId, book_key: key, status: book.status,
        title: book.title, author: book.author || '', cover_url: book.coverUrl || null,
        date_added: book.dateAdded
    }));
    if (rows.length) {
        const { error } = await sb.from('user_books').upsert(rows, { onConflict: 'user_id,book_key' });
        if (error) throw error;
    }
    for (const { key, at } of remove) {
        const { error } = await sb.from('user_books').delete()
            .match({ user_id: userId, book_key: key }).lte('date_added', at);
        if (error) throw error;
    }
}

export async function syncMapBooks(userId, changes) {
    const sb = cloud(userId);
    const rows = Object.entries(changes).map(([book_key, { book, changed_at }]) =>
        ({ user_id: userId, book_key, book, changed_at }));
    if (rows.length) {
        const { error } = await sb.from('user_map_books').upsert(rows, { onConflict: 'user_id,book_key' });
        if (error) throw error;
    }
    const result = [];
    for (let start = 0; ; start += 500) {
        const { data, error } = await sb.from('user_map_books')
            .select('book_key,book,changed_at').eq('user_id', userId)
            .order('changed_at').order('book_key').range(start, start + 499);
        if (error) throw error;
        if (!Array.isArray(data)) throw new Error('Не удалось загрузить карту');
        result.push(...data);
        if (data.length < 500) return result;
    }
}

export async function updateCloudProfile(userId, changes) {
    const payload = { id: userId, updated_at: new Date().toISOString() };
    if (changes.name !== undefined) payload.username = changes.name;
    if (changes.avatar !== undefined) payload.avatar = changes.avatar;
    if (changes.bio !== undefined) payload.bio = changes.bio;
    if (changes.readingOrder !== undefined) payload.reading_order = changes.readingOrder;
    const { error } = await cloud(userId).from('profiles').upsert(payload, { onConflict: 'id' });
    if (error) throw error;
}

export async function saveCloudClub(userId, clubId, previous) {
    const sb = cloud(userId);
    // Compare the previous membership so a stale device cannot replace a newer choice.
    const update = sb.from('profiles').update({ my_club_id: clubId }).eq('id', userId);
    const guarded = previous ? update.eq('my_club_id', previous) : update.is('my_club_id', null);
    const { data, error } = await guarded.select('my_club_id,my_club_saved_at').maybeSingle();
    if (error) throw error;
    return data ?? await fetchCloudProfile(userId);
}

initSupabase();

