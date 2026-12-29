// firebase connection, shared lists, activity history and care tracker
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, setPersistence, browserLocalPersistence } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import { getFirestore, collection, onSnapshot, addDoc, deleteDoc, doc, orderBy, query, serverTimestamp, runTransaction, updateDoc, where, limit, getDocs, setDoc } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
const config = { apiKey: "AIzaSyBRNeZqstXwLCVDX2yG-dIp5k2NsZiE0uc", authDomain: "communication-app-7ed69.firebaseapp.com", projectId: "communication-app-7ed69", storageBucket: "communication-app-7ed69.firebasestorage.app", messagingSenderId: "398639625629", appId: "1:398639625629:web:e0c63d3334eed93ea9ab74" };
const app = initializeApp(config), auth = getAuth(app), db = getFirestore(app), list = collection(db, 'recurringNeeds');
const vocab = collection(db, 'personalWords');
const el = id => document.getElementById(id), status = t => el('sync').textContent = t;
let unsub, ready = false, wordUnsub, wordReady = false;
function enable(v) {
    ready = v;
    el('newitem').disabled = !v;
    el('needCategory').disabled = !v;
    el('add').querySelector('button').disabled = !v;
    el('items').querySelectorAll('button').forEach(b => b.disabled = !v);
}
el('login').onsubmit = async (e) => {
    e.preventDefault();
    el('unlock').disabled = true;
    el('gateStatus').textContent = 'Signing in…';
    try {
        await setPersistence(auth, browserLocalPersistence);
        await signInWithEmailAndPassword(auth, "dishaadbhat@gmail.com", el('password').value);
        el('password').value = '';
    }
    catch (err) {
        el('gateStatus').textContent = 'Sign-in failed: ' + err.code;
        status('Sign-in failed: ' + err.code);
    }
    finally {
        el('unlock').disabled = false;
    }
};
el('logout').onclick = async () => {
    try {
        window.basicMode = false;
        await signOut(auth);
    }
    catch (e) {
        status('Sign-out failed. Try again.');
    }
};
onAuthStateChanged(auth, user => {
    if (unsub)
        unsub();
    el('items').replaceChildren();
    enable(false);
    el('gate').hidden = !!user || window.basicMode;
    el('appBody').hidden = !user && !window.basicMode;
    el('showLogin').hidden = !!user;
    el('unlock').disabled = false;
    el('gateStatus').textContent = 'Enter your family password.';
    el('shared').hidden = !user;
    el('logout').hidden = !user;
    if (!user) {
        status('Sign in to view the shared list.');
        return;
    }
    status('Loading shared list…');
    unsub = onSnapshot(query(list, orderBy('createdAt')), { includeMetadataChanges: true }, snap => {
        const root = el('items'), cats = ['Discomfort', 'Want to do something', 'Need assistance', 'Other / Unsorted'];
        const opened = new Map([...root.querySelectorAll('details')].map(x => [x.dataset.category, x.open]));
        root.replaceChildren();
        for (const cat of cats) {
            const group = document.createElement('details');
            group.dataset.category = cat;
            group.open = opened.get(cat) ?? true;
            const summary = document.createElement('summary');
            summary.textContent = cat;
            group.append(summary);
            let count = 0;
            snap.forEach(d => {
                const data = d.data(), category = cats.includes(data.category) ? data.category : 'Other / Unsorted';
                if (category !== cat)
                    return;
                count++;
                const row = document.createElement('div');
                row.className = 'item';
                const text = document.createElement('span');
                text.textContent = data.text;
                const btn = document.createElement('button');
                btn.textContent = 'Remove';
                btn.onclick = async () => {
                    if (!ready || !confirm('Remove this need for everyone?'))
                        return;
                    try {
                        await deleteDoc(doc(db, 'recurringNeeds', d.id));
                    }
                    catch (e) {
                        status('Removal failed: ' + e.code);
                    }
                };
                const move = document.createElement('button');
                move.textContent = 'Move';
                move.onclick = async () => {
                    if (!ready)
                        return;
                    const choice = prompt('Move to: 1. Discomfort, 2. Want to do something, 3. Need assistance, 4. Other / Unsorted');
                    if (!['1', '2', '3', '4'].includes(choice))
                        return;
                    try {
                        await updateDoc(doc(db, 'recurringNeeds', d.id), { category: cats[Number(choice) - 1] });
                    }
                    catch (e) {
                        status('Move failed: ' + e.code);
                    }
                };
                row.append(text, move, btn);
                group.append(row);
            });
            if (!count) {
                const p = document.createElement('p');
                p.textContent = 'No items yet.';
                group.append(p);
            }
            root.append(group);
        }
        enable(!snap.metadata.fromCache && !snap.metadata.hasPendingWrites);
        status(snap.metadata.hasPendingWrites ? 'Saving changes…' : snap.metadata.fromCache ? 'Offline or reconnecting — list may be outdated.' : 'Shared list up to date');
    }, err => {
        enable(false);
        el('items').replaceChildren();
        status('Shared list unavailable: ' + err.code + '. Check family access rules.');
    });
});
el('add').onsubmit = async (e) => {
    e.preventDefault();
    const t = el('newitem').value.trim();
    if (!ready || !t || t.length > 160)
        return;
    enable(false);
    try {
        await addDoc(list, { text: t, category: el('needCategory').value, createdAt: serverTimestamp() });
        el('newitem').value = '';
    }
    catch (e) {
        status('Add failed: ' + e.code);
        enable(true);
    }
};
const wordStatus = t => el('wordsync').textContent = t;
function enableWords(v) {
    wordReady = v;
    el('newword').disabled = !v;
    el('addword').querySelector('button').disabled = !v;
    el('custom').querySelectorAll('button').forEach(b => b.disabled = !v);
}
onAuthStateChanged(auth, user => {
    if (wordUnsub)
        wordUnsub();
    custom = [];
    predict();
    el('custom').replaceChildren();
    enableWords(false);
    if (!user) {
        wordStatus('Sign in above to load shared words.');
        return;
    }
    wordStatus('Loading shared words…');
    wordUnsub = onSnapshot(query(vocab, orderBy('createdAt', 'desc')), { includeMetadataChanges: true }, snap => {
        custom = [];
        el('custom').replaceChildren();
        snap.forEach(d => {
            const w = d.data().text;
            if (typeof w !== 'string')
                return;
            custom.push(w);
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = w + ' ×';
            b.onclick = async () => {
                if (!wordReady || !confirm('Remove this word for everyone?'))
                    return;
                try {
                    await deleteDoc(doc(db, 'personalWords', d.id));
                }
                catch (e) {
                    wordStatus('Removal failed: ' + e.code);
                }
            };
            el('custom').append(b);
        });
        predict();
        enableWords(!snap.metadata.fromCache && !snap.metadata.hasPendingWrites);
        wordStatus(snap.metadata.hasPendingWrites ? 'Saving changes…' : snap.metadata.fromCache ? 'Offline or reconnecting — words may be outdated.' : 'Shared words up to date');
    }, err => {
        custom = [];
        predict();
        el('custom').replaceChildren();
        enableWords(false);
        wordStatus('Shared words unavailable: ' + err.code + '. Check Firestore rules.');
    });
});
el('addword').onsubmit = async (e) => {
    e.preventDefault();
    const w = el('newword').value.trim();
    if (!wordReady || !w || w.length > 160)
        return;
    if (custom.some(x => x.toLowerCase() === w.toLowerCase())) {
        wordStatus('This word is already listed.');
        return;
    }
    enableWords(false);
    try {
        await addDoc(vocab, { text: w, createdAt: serverTimestamp() });
        el('newword').value = '';
    }
    catch (e) {
        wordStatus('Add failed: ' + e.code);
        enableWords(true);
    }
};
const E = el, events = collection(db, 'careEvents'), plans = collection(db, 'careSchedule'), notes = collection(db, 'careHandoffs'), trackers = collection(db, 'careTrackers');
const zone = 'America/New_York', day = n => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(n)), clock = n => new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(n)), local = n => day(n) + 'T' + clock(n), fmt = n => new Date(n).toLocaleString('en-US', { timeZone: zone, dateStyle: 'medium', timeStyle: 'short' });
function stamp(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return NaN;
    let n = Date.parse(s + 'Z');
    if (!Number.isFinite(n)) return NaN;
    for (let i = 0; i < 3; i++) {
        let delta = Date.parse(local(n) + 'Z') - Date.parse(s + 'Z');
        n -= delta;
    }
    return local(n) === s ? n : NaN;
}
const shiftDay = (d, n) => {
    let x = new Date(d + 'T12:00:00Z');
    x.setUTCDate(x.getUTCDate() + n);
    return x.toISOString().slice(0, 10);
}, today = () => day(Date.now());
// care data is shared; the history is the source of truth for recorded events
const defaults = ['Changed sides', 'Medication', 'Physical therapy', 'Oral care', 'Suction', 'Doctor visit'];
const otherType = 'Other / custom';
let user = null, online = false, trackerFresh = false, eventFresh = false;
let planRows = [], trackerRows = [], recent = [], handoffs = [], historyRows = [], monthRows = [];
let unsubs = [], histUnsub, monthUnsub, editingEvent = null, editingTracker = null;
let eventReturn = '', openMenuKey = '', lockedEventType = '', month = today().slice(0, 7), eventBusy = false;
const latestWatches = new Map();
function trackerKey(type) {
    const k = String(type || '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (['change sides', 'change side', 'changed sides', 'move side', 'move sides', 'changed side'].includes(k)) return 'changed sides';
    if (k === 'pt') return 'physical therapy';
    return k;
}
function canonical(type) {
    const key = trackerKey(type);
    return defaults.find(x => trackerKey(x) === key) || trackerRows.find(x => trackerKey(x.type) === key)?.type || String(type || '').trim().replace(/\s+/g, ' ');
}
const trackerId = type => 't_' + encodeURIComponent(trackerKey(type));
function trackerModel() {
    const m = new Map();
    for (const type of [...defaults, ...planRows.map(p => p.text)]) {
        if (!type || !trackerKey(type)) continue;
        const k = trackerKey(type);
        if (!m.has(k)) m.set(k, { type: canonical(type), mode: 'track', intervalMs: 0, times: [], dueAt: 0, since: 0, archived: false });
    }
    for (const t of trackerRows) m.set(trackerKey(t.type), t);
    return [...m.values()];
}
function displayName(t) {
    return t.label || t.type;
}
function displayType(type) {
    const t = trackerModel().find(x => trackerKey(x.type) === trackerKey(type));
    return t ? displayName(t) : type;
}
function activeTrackers() {
    return trackerModel().filter(t => !t.archived && !t.removed);
}
function resolveType(value) {
    const match = activeTrackers().find(t => trackerKey(displayName(t)) === trackerKey(value));
    return match ? match.type : canonical(value);
}
function knownTypes() {
    const raw = [...trackerModel().map(t => t.type), ...planRows.map(x => x.text), ...recent.map(x => x.type), ...historyRows.map(x => x.type)];
    const unique = new Map();
    for (const x of raw.filter(Boolean)) if (!unique.has(trackerKey(x))) unique.set(trackerKey(x), canonical(x));
    return [...unique.values()].sort((a,b) => a.localeCompare(b));
}

const say = (id, t) => E(id).textContent = t, name = () => E('careName').value.trim(), guard = () => {
    if (!user || !online || !navigator.onLine) {
        alert('Connect to the shared database first.');
        return false;
    }
    if (!name()) {
        alert('Enter your name in Settings first.');
        openSettings(true);
        E('careName').focus();
        return false;
    }
    return true;
};
function node(tag, text, cls) {
    let x = document.createElement(tag);
    if (text != null)
        x.textContent = text;
    if (cls)
        x.className = cls;
    return x;
}
function btn(text, fn) {
    let b = node('button', text);
    b.type = 'button';
    b.onclick = fn;
    return b;
}
function card(root, title, detail, note) {
    let c = node('div', null, 'careRow');
    c.append(node('strong', title), node('small', detail));
    if (note)
        c.append(node('p', note));
    root.append(c);
    return c;
}
function empty(root, text) {
    root.replaceChildren();
    root.append(node('p', text));
}
function opts(id, values, first) {
    let e = E(id), v = e.value;
    e.replaceChildren();
    if (first)
        e.append(new Option(first, ''));
    for (let x of values)
        e.append(new Option(x === otherType ? 'Other event (not tracked)' : displayType(x), x));
    if ([...e.options].some(x => x.value === v))
        e.value = v;
}
function refreshTypes() {
    const current = E('eventType').value;
    const active = activeTrackers().map(t => t.type);
    const allowed = editingEvent ? knownTypes() : active;
    opts('eventType', [...new Set([...allowed, ...(current && current !== otherType ? [current] : []), otherType])], 'Select an activity');
    opts('filterType', knownTypes(), 'All events');
}
function updateEventType() {
    const custom = E('eventType').value === otherType;
    E('customTypeLabel').hidden = !custom;
    E('customType').required = custom;
    E('eventType').required = !lockedEventType;
    E('eventTypeLabel').hidden = !!lockedEventType;
}
function resetEvent() {
    editingEvent = null;
    eventReturn = '';
    lockedEventType = '';
    E('eventForm').reset();
    E('eventType').value = '';
    refreshTypes();
    E('eventTime').value = local(Date.now());
    say('eventTitle', 'Log an event');
    say('eventSave', 'Log event');
    say('eventStatus', '');
    updateEventType();
}
function closeEvent() {
    if (E('eventPanel').open) E('eventPanel').close();
    resetEvent();
}
E('eventType').onchange = updateEventType;
resetEvent();
function openCareEvent(type) {
    if (eventBusy || !guard()) return;
    resetEvent();
    eventReturn = 'Care tracker';
    if (type) {
        lockedEventType = type;
        E('eventType').value = type;
        say('eventTitle', 'Log ' + displayType(type));
    }
    updateEventType();
    go('Care tracker');
    E('eventPanel').showModal();
}
window.openCareEvent = openCareEvent;
E('logTrackerEvent').onclick = () => openCareEvent();
E('eventCancel').onclick = () => { if (!eventBusy) closeEvent(); };
E('eventPanel').addEventListener('cancel', e => { e.preventDefault(); if (!eventBusy) closeEvent(); });
function eventData(type, at, note, planId = '', occurrence = 0) {
    return { type, at, note, by: name(), uid: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), planId, occurrence, deleted: false };
}
E('eventForm').onsubmit = async (e) => {
    e.preventDefault();
    if (!guard())
        return;
    let type = lockedEventType || (E('eventType').value === otherType ? resolveType(E('customType').value) : E('eventType').value), at = stamp(E('eventTime').value), note = E('eventNote').value.trim();
    if (!type || trackerKey(type) === trackerKey(otherType) || type.length > 160 || !Number.isFinite(at) || at > Date.now()) {
        say('eventStatus', 'Enter a valid past event time and type.');
        return;
    }
    if (eventBusy) return;
    eventBusy = true;
    E('eventSave').disabled = true;
    const dest = eventReturn;
    try {
        if (editingEvent) {
            let ref = doc(events, editingEvent);
            await runTransaction(db, async (tx) => {
                let snap = await tx.get(ref);
                if (!snap.exists() || snap.data().deleted)
                    throw Error('Entry unavailable');
                let old = snap.data();
                if (E('eventTime').value === local(old.at)) at = old.at;
                if (trackerKey(type) === trackerKey(old.type)) type = old.type;
                if (type === old.type && at === old.at && note === old.note) return;
                tx.set(doc(collection(ref, 'revisions')), { ...old, changedBy: name(), changedAt: serverTimestamp() });
                tx.update(ref, { type, at, note, updatedAt: serverTimestamp() });
            });
        }
        else {
            await addDoc(events, eventData(type, at, note));
        }
        closeEvent();
        if (dest) {
            say('trackerStatus', 'Event saved. History updated automatically.');
        } else {
            say('historyStatus', 'Changes saved.');
        }
    }
    catch (e) {
        say('eventStatus', 'Not saved: ' + friendlyError(e));
    }
    finally {
        eventBusy = false;
        E('eventSave').disabled = false;
    }
};
function editEvent(x) {
    if (eventBusy || !guard()) return;
    resetEvent();
    editingEvent = x.id;
    refreshTypes();
    E('eventType').value = canonical(x.type);
    if (!E('eventType').value) {
        E('eventType').value = otherType;
        E('customType').value = x.type;
    }
    updateEventType();
    E('eventTime').value = local(x.at);
    E('eventNote').value = x.note;
    say('eventTitle', 'Edit recorded event');
    say('eventSave', 'Save changes');
    E('eventPanel').showModal();
}
async function removeEvent(x) {
    if (!guard() || !confirm('Remove this event from the activity log? Its previous record will be retained.'))
        return;
    try {
        let ref = doc(events, x.id);
        await runTransaction(db, async (tx) => {
            let snap = await tx.get(ref);
            if (!snap.exists())
                return;
            tx.set(doc(collection(ref, 'revisions')), { ...snap.data(), changedBy: name(), changedAt: serverTimestamp() });
            tx.update(ref, { deleted: true, updatedAt: serverTimestamp() });
        });
    }
    catch (e) {
        say('historyStatus', friendlyError(e));
    }
}
// edit history is only offered when the saved timestamps indicate an edit
function hasEditHistory(x) {
    const created = x.createdAt, updated = x.updatedAt;
    if (!created || !updated) return false;
    if (typeof created.seconds === 'number' && typeof updated.seconds === 'number') {
        return updated.seconds > created.seconds ||
            (updated.seconds === created.seconds && updated.nanoseconds > created.nanoseconds);
    }
    return typeof created.toMillis === 'function' && typeof updated.toMillis === 'function'
        && updated.toMillis() > created.toMillis();
}
async function revisions(x) {
    try {
        const snap = await getDocs(collection(doc(events, x.id), 'revisions'));
        if (!user) return;
        const records = snap.docs.map(d => d.data()).sort((a, b) =>
            (b.changedAt?.toMillis() || 0) - (a.changedAt?.toMillis() || 0));
        alert(records.map(a => {
            return `${fmt(a.at)} — ${a.type}\n${a.note || 'No notes'}\nEdited by ${a.changedBy} ${a.changedAt ? fmt(a.changedAt.toMillis()) : ''}`;
        }).join('\n\n') || 'No edit history available.');
    } catch (e) {
        alert('Unable to load edit history: ' + friendlyError(e));
    }
}
const historyClock = new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hour: 'numeric', minute: '2-digit', hour12: true
});
function closeHistoryMenus(except = null) {
    E('historyList').querySelectorAll('.history-menu').forEach(menu => {
        if (menu === except) return;
        menu.querySelector('.tracker-menu-toggle').setAttribute('aria-expanded', 'false');
        menu.querySelector('.tracker-menu-items').hidden = true;
        menu.closest('.history-event').classList.remove('menu-open');
    });
}
function historyMenu(x) {
    const wrap = node('div', null, 'tracker-menu history-menu');
    const actions = node('div', null, 'tracker-menu-items');
    actions.hidden = true;
    const toggle = btn('⋯', () => {
        const open = actions.hidden;
        closeHistoryMenus(wrap);
        actions.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
        wrap.closest('.history-event').classList.toggle('menu-open', open);
    });
    toggle.className = 'tracker-menu-toggle';
    toggle.setAttribute('aria-label', 'Options for ' + displayType(x.type) + ' at ' + historyClock.format(x.at));
    toggle.setAttribute('aria-expanded', 'false');
    const action = (label, fn) => btn(label, () => {
        closeHistoryMenus();
        toggle.focus();
        fn();
    });
    actions.append(action('Edit', () => editEvent(x)));
    if (hasEditHistory(x)) actions.append(action('Edit history', () => revisions(x)));
    const remove = action('Delete', () => removeEvent(x));
    remove.className = 'danger-action';
    actions.append(remove);
    wrap.append(toggle, actions);
    return wrap;
}
document.addEventListener('click', e => {
    if (!e.target.closest('.history-menu')) closeHistoryMenus();
});
document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const open = E('historyList').querySelector('.history-menu .tracker-menu-toggle[aria-expanded="true"]');
    if (open) { closeHistoryMenus(); open.focus(); }
});
function eventCard(root, x) {
    const c = node('article', null, 'history-event');
    const top = node('div', null, 'history-event-top');
    const time = node('time', null, 'history-time');
    time.dateTime = new Date(x.at).toISOString();
    const parts = historyClock.formatToParts(x.at);
    const digits = parts.filter(p => p.type !== 'dayPeriod').map(p => p.value).join('').trim();
    time.append(node('span', digits), node('span', parts.find(p => p.type === 'dayPeriod')?.value || '', 'history-period'));
    top.append(time, historyMenu(x));
    c.append(top, node('h3', displayType(x.type), 'history-event-title'));
    if (x.note) c.append(node('p', x.note, 'history-event-note'));
    const meta = node('div', null, 'history-event-meta');
    meta.append(node('span', 'Logged by ' + x.by));
    if (hasEditHistory(x)) meta.append(node('span', 'Edited', 'history-edited'));
    c.append(meta);
    if (displayType(x.type) !== x.type) c.append(node('small', 'Originally recorded as: ' + x.type, 'history-original'));
    root.append(c);
}
function bounds(a, b) {
    return [stamp(a + 'T00:00'), stamp(shiftDay(b, 1) + 'T00:00')];
}
function rangeQuery(a, b) {
    let [lo, hi] = bounds(a, b);
    return query(events, where('at', '>=', lo), where('at', '<', hi), orderBy('at', 'desc'));
}
function rows(s) {
    return s.docs.map(d => ({ ...d.data(), id: d.id })).filter(x => !x.deleted);
}
E('historyDay').value = E('rangeEnd').value = today();
E('rangeStart').value = shiftDay(today(), -29);
function watchHistory() {
    if (histUnsub)
        histUnsub();
    historyRows = [];
    say('historyStatus', '');
    renderHistory();
    if (!user)
        return;
    let range = E('historyMode').value === 'range', a = range ? E('rangeStart').value : E('historyDay').value, b = range ? E('rangeEnd').value : a;
    if (!a || !b || a > b) {
        say('historyStatus', 'Choose a valid date range.');
        return;
    }
    histUnsub = onSnapshot(rangeQuery(a, b), s => {
        historyRows = rows(s);
        refreshTypes();
        syncLatestWatches();
        renderHistory();
    }, e => say('historyStatus', friendlyError(e)));
}
function filtered() {
    let q = E('historySearch').value.toLowerCase(), t = E('filterType').value;
    return historyRows.filter(x => (!t || trackerKey(x.type) === trackerKey(t)) && [x.type, displayType(x.type), x.note, x.by].join(' ').toLowerCase().includes(q)).sort((a, b) => E('historyOrder').value === 'asc' ? a.at - b.at : b.at - a.at);
}
function renderHistory() {
    let r = E('historyList');
    r.replaceChildren();
    let a = filtered();
    const range = E('historyMode').value === 'range';
    const dateLabel = value => value ? new Date(value + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : 'Select a date';
    say('historyHeading', range ? dateLabel(E('rangeStart').value) + ' – ' + dateLabel(E('rangeEnd').value) : dateLabel(E('historyDay').value));
    const filters = [range ? 'Date range' : '', E('filterType').value ? displayType(E('filterType').value) : '', E('historySearch').value.trim() ? 'Search active' : '', E('historyOrder').value === 'asc' ? 'Oldest first' : ''].filter(Boolean);
    E('filterSummary').hidden = !filters.length;
    say('filterSummary', filters.length ? 'Active filters: ' + filters.join(' · ') : '');
    if (!a.length)
        empty(r, 'No matching events.');
    else {
        // dates are separated when browsing more than one day
        let currentDay = '', timeline;
        for (const x of a) {
            const key = day(x.at);
            if (key !== currentDay) {
                currentDay = key;
                if (range) r.append(node('h3', dateLabel(key), 'history-date-label'));
                timeline = node('div', null, 'history-timeline');
                r.append(timeline);
            }
            eventCard(timeline, x);
        }
    }
}
function monthShift(n) {
    let d = new Date(month + '-01T12:00Z');
    d.setUTCMonth(d.getUTCMonth() + n);
    month = d.toISOString().slice(0, 7);
    watchMonth();
}
function watchMonth() {
    if (monthUnsub)
        monthUnsub();
    monthRows = [];
    renderCalendar();
    if (!user)
        return;
    let a = month + '-01', d = new Date(a + 'T12:00Z');
    d.setUTCMonth(d.getUTCMonth() + 1);
    let b = shiftDay(d.toISOString().slice(0, 10), -1);
    monthUnsub = onSnapshot(rangeQuery(a, b), s => {
        monthRows = rows(s);
        renderCalendar();
    }, e => say('historyStatus', friendlyError(e)));
}
function renderCalendar() {
    let r = E('calendar');
    r.replaceChildren();
    let d = new Date(month + '-01T12:00Z');
    say('monthLabel', d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }));
    for (let x of ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
        r.append(node('small', x));
    for (let i = 0; i < d.getUTCDay(); i++)
        r.append(node('span'));
    while (d.toISOString().slice(0, 7) === month) {
        let key = d.toISOString().slice(0, 10), count = monthRows.filter(x => day(x.at) === key).length, b = btn(String(d.getUTCDate()), () => {
            E('historyDay').value = key;
            E('historyFilters').open = false;
            E('historyMode').value = 'day';
            E('rangeFields').hidden = true;
            E('filterType').value = '';
            E('historySearch').value = '';
            renderCalendar();
            watchHistory();
        });
        if (key === E('historyDay').value)
            b.className = 'selected';
        if (count)
            b.append(node('small', '• ' + count));
        r.append(b);
        d.setUTCDate(d.getUTCDate() + 1);
    }
}
E('prevMonth').onclick = () => monthShift(-1);
E('nextMonth').onclick = () => monthShift(1);
E('calendarToday').onclick = () => {
    E('historyDay').value = today();
    month = today().slice(0, 7);
    E('historyMode').value = 'day';
    E('rangeFields').hidden = true;
    watchMonth();
    watchHistory();
};
E('historyDay').onchange = () => {
    if (!E('historyDay').value) return;
    E('historyMode').value = 'day';
    E('rangeFields').hidden = true;
    month = E('historyDay').value.slice(0, 7);
    watchMonth();
    watchHistory();
};
E('historyMode').onchange = () => {
    E('rangeFields').hidden = E('historyMode').value !== 'range';
    watchHistory();
};
for (let id of ['rangeStart', 'rangeEnd'])
    E(id).onchange = watchHistory;
for (let id of ['filterType', 'historyOrder', 'historySearch'])
    E(id).oninput = renderHistory;
E('clearFilters').onclick = () => {
    E('historyMode').value = 'day';
    E('rangeFields').hidden = true;
    E('filterType').value = '';
    E('historySearch').value = '';
    E('historyOrder').value = 'desc';
    E('historyFilters').open = false;
    watchHistory();
};
E('exportCare').onclick = () => {
    if (!guard())
        return;
    let esc = v => '"' + String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""') + '"', csv = [['Event', 'Occurred (Eastern)', 'Occurred (UTC)', 'Logged by', 'Notes', 'Entered (UTC)'], ...filtered().map(x => [x.type, fmt(x.at), new Date(x.at).toISOString(), x.by, x.note, x.createdAt?.toDate().toISOString() || ''])].map(r => r.map(esc).join(',')).join('\r\n');
    let url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), a = node('a');
    a.href = url;
    a.download = 'care-history.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};
// tracker settings are separate from the event log; last occurrence is derived from real records
function trackerAliases(t) {
    const key = trackerKey(t.type);
    const candidates = [t.type, canonical(t.type), ...planRows.map(p => p.text), ...recent.map(x => x.type), ...historyRows.map(x => x.type), ...latestWatches.keys()];
    if (key === 'changed sides') candidates.push('Change sides', 'Change side', 'Changed sides', 'Move side', 'Move sides', 'Changed side');
    if (key === 'physical therapy') candidates.push('PT', 'pt', 'Physical Therapy');
    return [...new Set(candidates.filter(x => x && trackerKey(x) === key))];
}
function latestState(t) {
    const watches = trackerAliases(t).map(x => latestWatches.get(x));
    const entries = watches.map(w => w?.entry).filter(Boolean).sort((a,b) => b.at - a.at);
    return {
        entry: entries[0],
        ready: watches.length > 0 && watches.every(w => w?.fresh),
        failed: watches.some(w => w?.error)
    };
}
function syncLatestWatches() {
    if (!user) return;
    const wanted = new Set(activeTrackers().flatMap(trackerAliases));
    for (const [type, watch] of latestWatches) {
        if (!wanted.has(type)) {
            watch.stop?.();
            latestWatches.delete(type);
        }
    }
    for (const type of wanted) {
        if (latestWatches.has(type)) continue;
        const watch = { fresh: false, entry: null, error: false, stop: null };
        latestWatches.set(type, watch);
        watch.stop = onSnapshot(query(events, where('type', '==', type), where('deleted', '==', false), orderBy('at', 'desc'), limit(1)), { includeMetadataChanges: true }, snap => {
            if (latestWatches.get(type) !== watch) return;
            watch.entry = rows(snap)[0] || null;
            watch.fresh = !snap.metadata.fromCache && !snap.metadata.hasPendingWrites;
            watch.error = false;
            renderTracker();
        }, err => {
            if (latestWatches.get(type) !== watch) return;
            watch.fresh = false;
            watch.error = true;
            showCareError(err);
            renderTracker();
        });
    }
}
function elapsed(at, now = Date.now()) {
    const mins = Math.floor((now - at) / 60000);
    if (mins < 0) return 'Recorded time is in the future';
    if (mins < 1) return 'Just now';
    if (mins < 60) return mins + ' min ago';
    const hrs = Math.floor(mins / 60), days = Math.floor(hrs / 24);
    if (days) return days + (days === 1 ? ' day' : ' days') + (hrs % 24 ? ' ' + hrs % 24 + ' hr' : '') + ' ago';
    return hrs + ' hr' + (mins % 60 ? ' ' + mins % 60 + ' min' : '') + ' ago';
}
function intervalLabel(ms) {
    for (const [unit, size] of [['day',86400000], ['hour',3600000], ['minute',60000]]) {
        if (ms >= size && ms % size === 0) {
            const n = ms / size;
            return n + ' ' + unit + (n === 1 ? '' : 's');
        }
    }
    return ms / 60000 + ' minutes';
}
function reminderFor(t, state, now = Date.now()) {
    if (t.mode === 'track') return null;
    // never interpret missing/offline history as overdue care
    if (!state.ready || !online || !navigator.onLine) return { label: 'Reminder unavailable until synced', at: 0, due: false };
    const last = state.entry?.at || 0;
    if (t.mode === 'interval') {
        if (!last) return { label: 'Starts after the first recorded event', at: 0, due: false };
        const at = last + t.intervalMs;
        return { at, due: at <= now, label: at <= now ? 'Check-in reminder · ' + fmt(at) : 'Next check-in · ' + fmt(at) };
    }
    if (t.mode === 'once') {
        if (last >= t.dueAt) return { label: 'Recorded after the reminder time', at: 0, due: false };
        return { at: t.dueAt, due: t.dueAt <= now, label: (t.dueAt <= now ? 'Check-in reminder · ' : 'Reminder · ') + fmt(t.dueAt) };
    }
    // fixed daily reminders: show the most recent elapsed slot and next upcoming slot
    // older missed slots are not piled up or marked as completed
    const date = day(now), slots = [shiftDay(date,-1), date, shiftDay(date,1)]
        .flatMap(d => t.times.map(time => stamp(d + 'T' + time)))
        .filter(at => Number.isFinite(at) && at >= t.since).sort((a,b) => a-b);
    const previous = slots.filter(at => at <= now).at(-1);
    if (previous && last < previous) return { at: previous, due: true, label: 'Check-in reminder · ' + fmt(previous) };
    const next = slots.find(at => at > now);
    return next ? { at: next, due: false, label: 'Next check-in · ' + fmt(next) } : null;
}
function modeLabel(t) {
    if (t.mode === 'interval') return 'Check every ' + intervalLabel(t.intervalMs) + ' after last record';
    if (t.mode === 'fixed') return 'Daily check-ins · ' + t.times.map(time => {
        const at = stamp(today() + 'T' + time);
        return Number.isFinite(at) ? new Date(at).toLocaleTimeString('en-US', {timeZone: zone, hour:'numeric',minute:'2-digit'}) : time;
    }).join(', ');
    if (t.mode === 'once') return 'One-time check-in · ' + fmt(t.dueAt);
    return 'Track only';
}
const iconPaths = {
    'changed sides': '<path d="M4 7h15l-4-4m4 14H4l4 4M19 7l-4 4M4 17l4-4"/>',
    'medication': '<path d="M8 20a5.7 5.7 0 0 1-4-9.7l6.3-6.3a5.7 5.7 0 0 1 8 8L12 18.3A5.7 5.7 0 0 1 8 20Z"/><path d="m7 7 10 10"/>',
    'physical therapy': '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
    'oral care': '<path d="M12 3c3 5 6 8 6 12a6 6 0 1 1-12 0c0-4 3-7 6-12Z"/>',
    'suction': '<path d="M3 8h12a3 3 0 1 0-3-3M3 12h17a2 2 0 1 1-2 2M3 16h10a3 3 0 1 1-3 3"/>',
    'doctor visit': '<path d="M5 3v5a5 5 0 0 0 10 0V3M8 3H5m10 0h-3M10 13v3a4 4 0 0 0 8 0v-2"/><circle cx="18" cy="11" r="3"/>'
};
function careIcon(type) {
    const box = node('span', null, 'tracker-icon');
    box.setAttribute('aria-hidden','true');
    // all paths are static, never interpolated user content
    box.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (iconPaths[trackerKey(type)] || '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 10h6M9 15h6"/>') + '</svg>';
    return box;
}
function openActivityHistory(type) {
    go('Activity log');
    E('historyMode').value = 'range';
    E('rangeFields').hidden = false;
    E('rangeStart').value = shiftDay(today(), -29);
    E('rangeEnd').value = today();
    E('historySearch').value = '';
    E('historyOrder').value = 'desc';
    refreshTypes();
    E('filterType').value = canonical(type);
    E('historyFilters').open = false;
    watchHistory();
    E('historyHeading').scrollIntoView({block:'start'});
}
function renderTracker() {
    const root = E('trackerList'), archive = E('archivedList');
    root.replaceChildren(); archive.replaceChildren();
    if (!user) {
        empty(root, 'Sign in to see shared care activities.');
        renderHome(); return;
    }
    for (const t of activeTrackers()) {
        const state = latestState(t), last = state.entry;
        const c = node('article', null, 'panel tracker-card');
        c.dataset.activity = trackerKey(t.type);
        c.classList.toggle('menu-open', openMenuKey === c.dataset.activity);
        const heading = node('div', null, 'tracker-card-heading');
        const titles = node('div', null, 'tracker-title');
        titles.append(node('h3', displayName(t)), node('small', modeLabel(t)));
        heading.append(careIcon(t.type), titles, trackerMenu(t));
        c.append(heading);
        const record = node('div', null, 'tracker-record');
        record.append(node('small', 'Last recorded'), node('strong', last ? elapsed(last.at) : state.ready ? 'No record yet' : state.failed ? 'History unavailable' : 'Loading history…', 'tracker-elapsed'));
        if (last) {
            record.append(node('small', fmt(last.at) + ' · ' + last.by));
            if (last.note) record.append(node('p', last.note));
        }
        if (!state.ready && last) record.append(node('small','Not fully synced — timestamp may be outdated.','tracker-warning'));
        c.append(record);
        const reminder = reminderFor(t,state);
        if (reminder) c.append(node('p', reminder.label, 'tracker-reminder' + (reminder.due ? ' reminder-due' : '')));
        const log = btn('+ Log occurrence', () => openCareEvent(t.type));
        log.className = 'primary tracker-log';
        log.disabled = !online || !navigator.onLine;
        c.append(log);
        root.append(c);
    }
    if (!root.children.length) empty(root, 'No tracked activities. Add one to get started.');
    for (const t of trackerModel().filter(x => x.archived && !x.removed)) {
        const row = card(archive, displayName(t), 'Hidden from tracker · history retained');
        row.append(btn('Restore', () => archiveTracker(t,false)));
    }
    E('archivedPanel').hidden = !archive.children.length;
    renderHome();
}
function setMenu(key) {
    openMenuKey = key;
    E('trackerList').querySelectorAll('.tracker-menu').forEach(menu => {
        const open = menu.dataset.key === key;
        menu.querySelector('.tracker-menu-toggle').setAttribute('aria-expanded', String(open));
        menu.querySelector('.tracker-menu-items').hidden = !open;
        menu.closest('.tracker-card').classList.toggle('menu-open', open);
    });
}
function trackerMenu(t) {
    const key = trackerKey(t.type), wrap = node('div', null, 'tracker-menu');
    wrap.dataset.key = key;
    const toggle = btn('⋯', () => setMenu(openMenuKey === key ? '' : key));
    toggle.className = 'tracker-menu-toggle';
    toggle.setAttribute('aria-label', 'Options for ' + displayName(t));
    toggle.setAttribute('aria-expanded', String(openMenuKey === key));
    const actions = node('div', null, 'tracker-menu-items');
    actions.hidden = openMenuKey !== key;
    const action = (label, fn) => btn(label, () => { setMenu(''); fn(); });
    const edit = action('Edit', () => openTrackerEditor(t));
    const hide = action('Hide', () => archiveTracker(t,true));
    const remove = action('Delete', () => deleteTracker(t));
    remove.className = 'danger-action';
    edit.disabled = hide.disabled = remove.disabled = !online || !navigator.onLine;
    actions.append(edit, hide, remove, action('View history', () => openActivityHistory(t.type)));
    wrap.append(toggle,actions);
    return wrap;
}
document.addEventListener('click', e => { if (!e.target.closest('.tracker-menu')) setMenu(''); });
document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && openMenuKey) {
        const menu = [...E('trackerList').querySelectorAll('.tracker-menu')].find(x => x.dataset.key === openMenuKey);
        setMenu(''); menu?.querySelector('button').focus();
    }
});
function renderHome() {
    const h = E('handoffList'), next = E('nextCare');
    h.replaceChildren(); next.replaceChildren();
    if (!user) {
        empty(h,'Sign in to see handoff notes.'); empty(next,'Sign in to see shared reminders.'); return;
    }
    handoffs.forEach(x => card(h,x.by,fmt(x.at),x.text));
    if (!handoffs.length) empty(h,'No handoff notes.');
    const enabled = activeTrackers().filter(t => t.mode !== 'track');
    const entries = enabled.map(t => ({t, r: reminderFor(t, latestState(t))})).filter(x => x.r?.at).sort((a,b) => Number(b.r.due)-Number(a.r.due) || a.r.at-b.r.at);
    for (const {t,r} of entries.slice(0,3)) {
        const c = card(next,displayName(t),r.label);
        if (r.due) c.classList.add('reminder-due');
    }
    if (entries.length > 3) next.append(node('p','+' + (entries.length-3) + ' more in Care tracker'));
    if (!entries.length) empty(next, enabled.length ? 'No active check-ins to show yet. See Care tracker for details.' : 'No reminders set. You can enable them in Care tracker if needed.');
    if (enabled.some(t => !latestState(t).ready) || !online) next.append(node('p','Records may be loading or offline. Confirm care with staff.','tracker-warning'));
}
// add/edit/hide tracker preferences without altering patient event history
function addTrackerTime(value = '') {
    if (E('trackerTimes').children.length >= 24) return;
    const row = node('div',null,'row');
    const input = node('input'); input.type = 'time'; input.value = value;
    input.setAttribute('aria-label','Daily reminder time');
    row.append(input,btn('Remove', () => {
        if (E('trackerTimes').children.length > 1) row.remove();
    }));
    E('trackerTimes').append(row);
}
function updateTrackerMode() {
    const mode = E('trackerMode').value;
    E('trackerIntervalFields').hidden = mode !== 'interval';
    E('trackerFixedFields').hidden = mode !== 'fixed';
    E('trackerOnceFields').hidden = mode !== 'once';
    E('trackerInterval').required = mode === 'interval';
    E('trackerInterval').disabled = mode !== 'interval';
    E('trackerDue').required = mode === 'once';
    E('trackerDue').disabled = mode !== 'once';
}
function resetTrackerEditor() {
    editingTracker = null;
    E('trackerForm').reset();
    E('renameHelp').hidden = true;
    say('trackerEditorTitle','Add activity');
    E('trackerTimes').replaceChildren(); addTrackerTime();
    E('trackerDue').value = '';
    say('trackerFormStatus',''); say('trackerSave','Save activity');
    updateTrackerMode();
}
function openTrackerEditor(t = null) {
    if (!guard()) return;
    resetTrackerEditor();
    if (t) {
        editingTracker = t;
        E('trackerName').value = displayName(t);
        E('renameHelp').hidden = false;
        say('trackerEditorTitle','Edit activity');
        E('trackerMode').value = t.mode;
        if (t.intervalMs) {
            const size = [86400000,3600000,60000].find(n => t.intervalMs % n === 0) || 60000;
            E('trackerUnit').value = String(size); E('trackerInterval').value = String(t.intervalMs/size);
        }
        if (t.times.length) { E('trackerTimes').replaceChildren(); t.times.forEach(addTrackerTime); }
        if (t.dueAt) E('trackerDue').value = local(t.dueAt);
        say('trackerSave','Save changes'); updateTrackerMode();
    }
    E('trackerEditor').showModal();
}
E('addTracker').onclick = () => openTrackerEditor();
E('trackerAddTime').onclick = () => addTrackerTime();
E('trackerMode').onchange = updateTrackerMode;
function closeTrackerEditor() {
    if (E('trackerEditor').open) E('trackerEditor').close();
    resetTrackerEditor();
}
E('trackerCancel').onclick = () => { if (!E('trackerSave').disabled) closeTrackerEditor(); };
E('trackerEditor').addEventListener('cancel', e => { e.preventDefault(); if (!E('trackerSave').disabled) closeTrackerEditor(); });
resetTrackerEditor();
function settingsData(t) {
    return { type:t.type, mode:t.mode, intervalMs:t.intervalMs, times:t.times, dueAt:t.dueAt, since:t.since, archived:t.archived, label:displayName(t), removed:!!t.removed };
}
async function deleteTracker(t) {
    if (!guard() || !confirm('Delete this tracked activity and its reminders? Past logged events will stay in Activity history.')) return;
    try {
        // persist a removal marker so built-in and former schedule activities do not reappear
        await setDoc(doc(trackers,trackerId(t.type)),settingsData({...t,mode:'track',intervalMs:0,times:[],dueAt:0,archived:true,removed:true}));
        say('trackerStatus','Activity deleted from tracker. History retained.');
    } catch(e) { say('trackerStatus',friendlyError(e)); }
}
async function archiveTracker(t, archived) {
    if (!guard()) return;
    if (archived && !confirm('Hide this activity and its reminders? Its recorded history will remain.')) return;
    try {
        await setDoc(doc(trackers,trackerId(t.type)),settingsData({...t,archived,removed:false}));
        say('trackerStatus', archived ? 'Activity hidden. History retained.' : 'Activity restored.');
    } catch(e) { say('trackerStatus',friendlyError(e)); }
}
E('trackerForm').onsubmit = async e => {
    e.preventDefault(); if (!guard()) return;
    const label = E('trackerName').value.trim().replace(/\s+/g,' '), mode = E('trackerMode').value;
    const key = trackerKey(label);
    const existing = trackerModel().find(t => trackerKey(t.type) === key || trackerKey(displayName(t)) === key);
    const type = editingTracker?.type || (existing?.removed ? existing.type : canonical(label));
    const intervalMs = mode === 'interval' ? Number(E('trackerInterval').value)*Number(E('trackerUnit').value) : 0;
    const times = mode === 'fixed' ? [...new Set([...E('trackerTimes').querySelectorAll('input')].map(i => i.value))].sort() : [];
    const dueAt = mode === 'once' ? stamp(E('trackerDue').value) : 0;
    if (!label || key === trackerKey(otherType) || label.length > 160 || !type || type.length > 160 || (mode === 'interval' && (!Number.isSafeInteger(intervalMs) || intervalMs < 60000 || intervalMs > 31536000000)) || (mode === 'fixed' && (!times.length || times.length > 24 || times.some(t => !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)))) || (mode === 'once' && (!Number.isSafeInteger(dueAt) || dueAt <= 0))) {
        say('trackerFormStatus','Check the name, reminder times or interval (1 minute–365 days).'); return;
    }
    if (existing && (!editingTracker ? !existing.removed : trackerKey(existing.type) !== trackerKey(editingTracker.type))) {
        say('trackerFormStatus', existing.archived && !existing.removed ? 'This activity is hidden. Restore it in Hidden activities first.' : 'That name is already used by an activity. Choose a different name.');
        return;
    }
    if (editingTracker && knownTypes().some(x => trackerKey(x) === key && trackerKey(x) !== trackerKey(type))) {
        say('trackerFormStatus','That name is already used in activity history. Choose a different name to keep records separate.');
        return;
    }
    E('trackerSave').disabled = true;
    try {
        const same = editingTracker && editingTracker.mode === mode && editingTracker.intervalMs === intervalMs && editingTracker.dueAt === dueAt && JSON.stringify(editingTracker.times) === JSON.stringify(times);
        await setDoc(doc(trackers,trackerId(type)), {type,label,mode,intervalMs,times,dueAt,since:same ? editingTracker.since : Date.now(),archived:false,removed:false});
        closeTrackerEditor();
        say('trackerStatus','Activity settings saved.');
    } catch(e) { say('trackerFormStatus',friendlyError(e)); }
    finally { E('trackerSave').disabled = false; }
};
E('handoffForm').onsubmit = async e => {
    e.preventDefault(); if (!guard()) return;
    const text = E('handoffText').value.trim(); if (!text) return;
    try {
        await addDoc(notes,{text,by:name(),uid:user.uid,at:Date.now(),createdAt:serverTimestamp()});
        E('handoffText').value = '';
    } catch(e) { alert(friendlyError(e)); }
};
function friendlyError(error) {
    if (error.code === 'failed-precondition' && /index/i.test(error.message)) return 'A database index is missing or still building. Check Firebase Indexes.';
    if (error.code === 'permission-denied') return 'Access denied. Check family access and Firestore rules.';
    return error.message || 'Unable to connect. Try again.';
}
function showCareError(error) {
    const box = E('careError'); box.hidden = false;
    box.replaceChildren(node('span',friendlyError(error)));
    const match = (error.message || '').match(/https:\/\/console\.firebase\.google\.com\/[^\s]+/);
    if (match) {
        const link = node('a','Open Firebase index settings');
        link.href = match[0]; link.target = '_blank'; link.rel = 'noopener noreferrer'; box.append(link);
    }
}
function updateConnection() {
    online = !!user && trackerFresh && eventFresh;
    say('careSync', !user ? 'Sign in for shared records.' : online && navigator.onLine ? 'Shared care records connected' : 'Offline / syncing — records may be stale');
    E('addTracker').disabled = E('logTrackerEvent').disabled = !online || !navigator.onLine;
}
function refreshCare() {
    refreshTypes(); syncLatestWatches(); updateConnection(); renderTracker(); renderHistory();
}
onAuthStateChanged(auth, u => {
    unsubs.forEach(f => f()); unsubs = [];
    for (const f of [histUnsub,monthUnsub]) if (f) f();
    for (const watch of latestWatches.values()) watch.stop?.();
    latestWatches.clear();
    user = u; trackerFresh = eventFresh = online = false;
    planRows = []; trackerRows = []; recent = []; handoffs = []; historyRows = []; monthRows = [];
    E('careError').hidden = true;
    say('trackerStatus',''); say('eventStatus',''); E('handoffText').value = '';
    closeEvent(); closeTrackerEditor(); openMenuKey = '';
    refreshTypes(); renderHistory(); renderCalendar(); updateConnection(); renderTracker();
    if (!u) return;
    unsubs.push(onSnapshot(trackers,{includeMetadataChanges:true},s => {
        trackerFresh = !s.metadata.fromCache && !s.metadata.hasPendingWrites;
        trackerRows = s.docs.map(d => ({...d.data(),id:d.id})); refreshCare();
    }, e => { trackerFresh = false; updateConnection(); showCareError(e); renderTracker(); }));
    // old scheduler is intentionally read-only in this interface
    unsubs.push(onSnapshot(plans,s => { planRows = s.docs.map(d => ({...d.data(),id:d.id})); refreshCare(); },showCareError));
    unsubs.push(onSnapshot(query(events,orderBy('at','desc'),limit(100)),{includeMetadataChanges:true},s => {
        eventFresh = !s.metadata.fromCache && !s.metadata.hasPendingWrites;
        recent = rows(s); refreshCare();
    },e => { eventFresh = false; updateConnection(); showCareError(e); renderTracker(); say('trackerStatus',friendlyError(e)); }));
    unsubs.push(onSnapshot(query(notes,orderBy('at','desc'),limit(30)),s => { handoffs = rows(s); renderHome(); },showCareError));
    watchHistory(); watchMonth();
});
setInterval(() => { if (user) renderTracker(); },30000);
window.addEventListener('online',() => {updateConnection(); renderTracker();});
window.addEventListener('offline',() => {updateConnection(); renderTracker();});
document.addEventListener('visibilitychange',() => {if (!document.hidden && user) renderTracker();});
