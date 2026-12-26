export const CLUB_WAIT_MS = 14 * 24 * 60 * 60 * 1000;

// Missing dates on legacy memberships must not start a new wait on every read.
export function clubTime(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    return Date.parse(value) || 0;
}

export function canChangeClub(club, now = Date.now()) {
    return !club || now >= clubTime(club.savedAt) + CLUB_WAIT_MS;
}

export function chooseClub(current, choice, replacing = null, now = Date.now()) {
    if (!choice?.clubId || (current?.clubId ?? null) !== replacing) return null;
    if (current?.clubId === choice.clubId || !canChangeClub(current, now)) return null;
    return { ...choice, savedAt: now, replaces: replacing };
}

// A cached badge is not a request to change the account. A queued change
// is valid only while the account still has the club the reader chose to replace.
export function shouldSendClub(local, remote) {
    if (!local?.clubId) return false;
    if (!remote?.clubId) return true;
    return local.clubId !== remote.clubId && local.replaces === remote.clubId &&
        canChangeClub(remote, clubTime(local.savedAt));
}

export function clubFromCloud(clubId, savedAt) {
    if (!clubId) return null;
    const club = { clubId, savedAt: clubTime(savedAt), isCustom: false };
    if (!clubId.startsWith('custom::')) return club;
    const [, name, contact, status] = clubId.split('::');
    return { ...club, isCustom: true, customName: name || 'Мой клуб',
        customContact: contact || '', status: status || 'pending' };
}
