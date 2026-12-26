import test from 'node:test';
import assert from 'node:assert/strict';
import { canChangeClub, chooseClub, clubFromCloud, shouldSendClub } from '../src/services/club-membership.js';

const start = Date.parse('2026-12-01T14:30:00Z');
const unlock = Date.parse('2026-12-15T14:30:00Z');
const first = chooseClub(null, { clubId: 'first' }, null, start);
const custom = { clubId: 'custom::Readers::Online::pending', isCustom: true };

test('the first choice persists indefinitely and does not need renewal', () => {
    assert.equal(first.clubId, 'first');
    assert.equal(canChangeClub(first, unlock - 1), false);
    assert.equal(canChangeClub(first, unlock), true);
    const later = Date.parse('2030-12-15T14:30:00Z');
    assert.equal(canChangeClub(first, later), true);
    assert.equal(chooseClub(first, { clubId: 'first' }, 'first', later), null);
    assert.equal(first.savedAt, start);
    assert.equal(shouldSendClub(first, clubFromCloud('first', start)), false);
});

test('only an explicit replacement of the active club can start the next 14 days', () => {
    for (const choice of [{clubId: 'second'}, custom]) {
        assert.equal(chooseClub(first, choice, 'first', unlock - 1), null);
        assert.equal(chooseClub(first, choice, null, unlock), null);
        assert.equal(chooseClub(first, choice, 'stale', unlock), null);
        const next = chooseClub(first, choice, 'first', unlock);
        assert.equal(next.savedAt, unlock);
        assert.equal(canChangeClub(next, unlock + 13 * 86400000), false);
        assert.equal(canChangeClub(next, unlock + 14 * 86400000), true);
    }
});

test('a stale cached badge cannot overwrite an account when a device reconnects', () => {
    const pending = chooseClub(first, { clubId: 'second' }, 'first', unlock);
    assert.equal(shouldSendClub(first, null), true);
    assert.equal(shouldSendClub(pending, first), true);
    assert.equal(shouldSendClub(pending, clubFromCloud('third', start)), false);
    assert.equal(shouldSendClub(pending, clubFromCloud('first', unlock - 1)), false);
    assert.equal(shouldSendClub({clubId: 'stale', savedAt: unlock + 1}, first), false);
    assert.equal(shouldSendClub(null, first), false);
});

test('custom memberships and legacy dates are stable on every load', () => {
    const current = clubFromCloud(custom.clubId, new Date(start).toISOString());
    assert.equal(current.customName, 'Readers');
    assert.equal(current.isCustom, true);
    assert.equal(canChangeClub(current, unlock - 1), false);
    assert.equal(chooseClub(current, first, current.clubId, unlock).clubId, 'first');
    assert.equal(clubFromCloud('legacy', null).savedAt, 0);
    assert.equal(canChangeClub(clubFromCloud('legacy', null), start), true);
});
