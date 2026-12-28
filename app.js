// firebase connection, shared lists, activity history and care schedule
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
const E = el, events = collection(db, 'careEvents'), plans = collection(db, 'careSchedule'), notes = collection(db, 'careHandoffs');
const zone = 'America/New_York', day = n => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(n)), clock = n => new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(n)), local = n => day(n) + 'T' + clock(n), fmt = n => new Date(n).toLocaleString('en-US', { timeZone: zone, dateStyle: 'medium', timeStyle: 'short' });
function stamp(s) {
    let n = Date.parse(s + 'Z');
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
let user = null, online = false, planRows = [], recent = [], handoffs = [], historyRows = [], monthRows = [], latest = [], unsubs = [], histUnsub, monthUnsub, scheduleUnsub, scheduleLogs = [], editingEvent = null, editingPlan = null, month = today().slice(0, 7), types = ['Physical therapy', 'Medication', 'Changed sides', 'Suction', 'Doctor visit', 'Morning care', 'Evening care'];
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
        e.append(new Option(x, x));
    if ([...e.options].some(x => x.value === v))
        e.value = v;
}
function refreshTypes() {
    let all = [...new Set([...types, ...latest.map(x => x.type), ...historyRows.map(x => x.type), ...planRows.map(x => x.text)])].sort();
    opts('eventType', [...all, 'Other / custom']);
    opts('filterType', all, 'All events');
}
;
refreshTypes();
E('eventType').onchange = () => E('customTypeLabel').hidden = E('eventType').value !== 'Other / custom';
function resetEvent() {
    editingEvent = null;
    E('eventForm').reset();
    E('eventTime').value = local(Date.now());
    E('eventCancel').hidden = true;
    E('customTypeLabel').hidden = true;
    say('eventSave', 'Log event');
}
resetEvent();
E('eventCancel').onclick = resetEvent;
function eventData(type, at, note, planId = '', occurrence = 0) {
    return { type, at, note, by: name(), uid: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), planId, occurrence, deleted: false };
}
E('eventForm').onsubmit = async (e) => {
    e.preventDefault();
    if (!guard())
        return;
    let type = (E('eventType').value === 'Other / custom' ? E('customType').value : E('eventType').value).trim(), at = stamp(E('eventTime').value), note = E('eventNote').value.trim();
    if (!type || type.length > 160 || !Number.isFinite(at) || at > Date.now() + 60000) {
        say('eventStatus', 'Enter a valid past event time and type.');
        return;
    }
    E('eventSave').disabled = true;
    try {
        if (editingEvent) {
            let ref = doc(events, editingEvent);
            await runTransaction(db, async (tx) => {
                let snap = await tx.get(ref);
                if (!snap.exists() || snap.data().deleted)
                    throw Error('Entry unavailable');
                let old = snap.data();
                tx.set(doc(collection(ref, 'revisions')), { ...old, changedBy: name(), changedAt: serverTimestamp() });
                tx.update(ref, { type, at, note, updatedAt: serverTimestamp() });
            });
        }
        else
            await addDoc(events, eventData(type, at, note));
        resetEvent();
        say('eventStatus', 'Saved.');
    }
    catch (e) {
        say('eventStatus', 'Not saved: ' + e.message);
    }
    finally {
        E('eventSave').disabled = false;
    }
};
function editEvent(x) {
    if (!guard())
        return;
    editingEvent = x.id;
    refreshTypes();
    E('eventType').value = x.type;
    if (!E('eventType').value) {
        E('eventType').value = 'Other / custom';
        E('customType').value = x.type;
    }
    E('eventType').onchange();
    E('eventTime').value = local(x.at);
    E('eventNote').value = x.note;
    E('eventCancel').hidden = false;
    say('eventSave', 'Save correction');
    E('eventPanel').open = true;
    E('eventPanel').scrollIntoView({ block: 'start' });
}
async function removeEvent(x) {
    if (!guard() || !confirm('Hide this event from history? A correction record is retained.'))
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
        say('eventStatus', friendlyError(e));
    }
}
async function revisions(x) {
    try {
        let snap = await getDocs(collection(doc(events, x.id), 'revisions'));
        alert(snap.docs.map(d => {
            let a = d.data();
            return `${fmt(a.at)} — ${a.type}\n${a.note}\nChanged by ${a.changedBy} ${a.changedAt ? fmt(a.changedAt.toMillis()) : ''}`;
        }).join('\n\n') || 'No corrections yet.');
    }
    catch (e) {
        alert(e.message);
    }
}
function eventCard(root, x, actions = false) {
    let c = card(root, x.type, fmt(x.at) + ' · ' + x.by, x.note);
    if (actions) {
        let r = node('div', null, 'row');
        r.append(btn('Edit', () => editEvent(x)), btn('Corrections', () => revisions(x)), btn('Remove', () => removeEvent(x)));
        c.append(r);
    }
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
E('historyDay').value = E('rangeEnd').value = E('scheduleDay').value = today();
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
        renderHistory();
    }, e => say('historyStatus', friendlyError(e)));
}
function filtered() {
    let q = E('historySearch').value.toLowerCase(), t = E('filterType').value;
    return historyRows.filter(x => (!t || x.type === t) && [x.type, x.note, x.by].join(' ').toLowerCase().includes(q)).sort((a, b) => E('historyOrder').value === 'asc' ? a.at - b.at : b.at - a.at);
}
function renderHistory() {
    let r = E('historyList');
    r.replaceChildren();
    let a = filtered();
    const range = E('historyMode').value === 'range';
    const dateLabel = value => value ? new Date(value + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : 'Select a date';
    say('historyHeading', range ? dateLabel(E('rangeStart').value) + ' – ' + dateLabel(E('rangeEnd').value) : dateLabel(E('historyDay').value));
    const filters = [range ? 'Date range' : '', E('filterType').value, E('historySearch').value.trim() ? 'Search active' : '', E('historyOrder').value === 'asc' ? 'Oldest first' : ''].filter(Boolean);
    E('filterSummary').hidden = !filters.length;
    say('filterSummary', filters.length ? 'Active filters: ' + filters.join(' · ') : '');
    if (!a.length)
        empty(r, 'No matching events.');
    else
        a.forEach(x => eventCard(r, x, true));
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
function addTime(v = '09:00') {
    let r = node('div', null, 'row'), i = node('input');
    i.type = 'time';
    i.required = false;
    i.value = v;
    r.append(i, btn('Remove', () => {
        if (E('planTimes').children.length > 1)
            r.remove();
    }));
    E('planTimes').append(r);
}
E('addTime').onclick = () => addTime('13:00');
function mode() {
    let m = E('planMode').value;
    E('fixedFields').hidden = m !== 'daily';
    E('dueFields').hidden = m === 'daily';
    E('intervalFields').hidden = m !== 'interval';
    updateBasisHelp();
}
function updateBasisHelp() {
    say('basisHelp', E('planBasis').value === 'completion'
        ? 'Example: if a 2-hour activity happens at 2:30 PM, the next reminder is at 4:30 PM.'
        : 'Example: if a 2-hour activity due at 2 PM happens at 2:30 PM, the next reminder is still at 4 PM.');
}
E('planBasis').onchange = updateBasisHelp;
E('planMode').onchange = mode;
function resetPlan() {
    editingPlan = null;
    E('planForm').reset();
    E('planStart').value = today();
    E('planDue').value = local(Date.now() + 60000);
    E('planTimes').replaceChildren();
    addTime();
    mode();
    say('planSave', 'Save activity');
}
resetPlan();
E('planCancel').onclick = resetPlan;
function normalized(p) {
    return { ...p, mode: p.mode || (p.repeatMs ? 'interval' : 'once'), basis: p.basis || 'completion', times: p.times || [], start: p.start || day(p.nextDue) };
}
function occurrences(p, d) {
    p = normalized(p);
    if (p.mode === 'daily')
        return d >= p.start ? p.times.map(t => stamp(d + 'T' + t)).filter(Number.isFinite) : [];
    return day(p.nextDue) === d ? [p.nextDue] : [];
}
function editPlan(p) {
    p = normalized(p);
    editingPlan = p.id;
    E('planName').value = p.text;
    E('planMode').value = p.mode;
    E('planStart').value = p.start;
    E('planDue').value = local(p.nextDue);
    E('planInterval').value = p.repeatMs / 60000 || 120;
    E('planBasis').value = p.basis;
    E('planTimes').replaceChildren();
    (p.times.length ? p.times : ['09:00']).forEach(addTime);
    mode();
    E('planEditor').open = true;
    say('planSave', 'Save changes');
    E('planEditor').scrollIntoView();
}
E('planForm').onsubmit = async (e) => {
    e.preventDefault();
    if (!guard())
        return;
    let text = E('planName').value.trim(), m = E('planMode').value, start = E('planStart').value, times = [...new Set([...E('planTimes').querySelectorAll('input')].map(x => x.value))].sort(), nextDue = m === 'daily' ? stamp(start + 'T' + times[0]) : stamp(E('planDue').value), repeatMs = m === 'interval' ? Number(E('planInterval').value) * 60000 : 0;
    if (!text || !Number.isFinite(nextDue) || !Number.isSafeInteger(repeatMs) || repeatMs < 0 || repeatMs > 604800000 || (m === 'interval' && repeatMs < 60000) || times.length > 24) {
        say('planStatus', 'Check dates, times and interval (1 minute–7 days).');
        return;
    }
    let data = { text, mode: m, start: m === 'daily' ? start : day(nextDue), times: m === 'daily' ? times : [], nextDue, repeatMs, basis: E('planBasis').value, lastDone: 0 };
    try {
        if (editingPlan) {
            if (!confirm('Replace future schedule settings? History is retained.'))
                return;
            await setDoc(doc(plans, editingPlan), data);
        }
        else
            await addDoc(plans, data);
        resetPlan();
        E('planEditor').open = false;
        say('planStatus', 'Saved.');
    }
    catch (e) {
        say('planStatus', friendlyError(e));
    }
};
async function complete(p, at) {
    if (!guard() || !confirm('Confirm this activity actually happened now?'))
        return;
    try {
        let ref = doc(plans, p.id), log = doc(events, p.id + '_' + at);
        await runTransaction(db, async (tx) => {
            let s = await tx.get(ref), l = await tx.get(log);
            if (!s.exists() || l.exists())
                throw Error('Already recorded or removed');
            let x = normalized(s.data()), now = Date.now();
            if (!occurrences(x, day(at)).includes(at) || now < at)
                throw Error('Schedule changed or not due');
            if (x.mode !== 'daily' && x.lastDone && x.mode === 'once')
                throw Error('Already completed');
            tx.set(log, eventData(x.text, now, '', p.id, at));
            if (x.mode === 'interval') {
                let next = x.basis === 'fixed' ? at + x.repeatMs : now + x.repeatMs;
                if (x.basis === 'fixed' && next <= now)
                    next += Math.floor((now - next) / x.repeatMs + 1) * x.repeatMs;
                tx.update(ref, { nextDue: next, lastDone: now });
            }
            else if (x.mode === 'once')
                tx.update(ref, { lastDone: now });
        });
        say('planStatus', 'Completion logged.');
    }
    catch (e) {
        say('planStatus', friendlyError(e));
    }
}
function watchScheduleDay() {
    if (scheduleUnsub)
        scheduleUnsub();
    scheduleLogs = [];
    renderSchedule();
    if (!user)
        return;
    let [lo, hi] = bounds(E('scheduleDay').value, E('scheduleDay').value);
    scheduleUnsub = onSnapshot(query(events, where('occurrence', '>=', lo), where('occurrence', '<', hi)), s => {
        scheduleLogs = s.docs.map(d => ({ ...d.data(), id: d.id }));
        renderSchedule();
    }, e => say('planStatus', friendlyError(e)));
}
function renderSchedule() {
    let r = E('dailyCare'), m = E('planList'), d = E('scheduleDay').value;
    r.replaceChildren();
    m.replaceChildren();
    let items = [];
    for (let raw of planRows) {
        let p = normalized(raw);
        for (let at of occurrences(p, d))
            items.push({ p, at });
        if (p.mode === 'interval' && d === today() && day(p.nextDue) < d)
            items.push({ p, at: p.nextDue });
        let c = card(m, p.text, p.mode === 'daily' ? 'Daily · ' + p.times.join(', ') : p.mode === 'once' ? 'Once · ' + fmt(p.nextDue) : 'Every ' + p.repeatMs / 60000 + ' min · ' + (p.basis === 'fixed' ? 'Scheduled time' : 'After completion'));
        let row = node('div', null, 'row');
        row.append(btn('Edit', () => {
            if (guard())
                editPlan(p);
        }), btn('Remove', async () => {
            if (guard() && confirm('Remove future schedule? History stays.'))
                try {
                    await deleteDoc(doc(plans, p.id));
                }
                catch (e) {
                    say('planStatus', friendlyError(e));
                }
        }));
        c.append(row);
    }
    for (let x of scheduleLogs) {
        if (!items.some(y => y.p.id === x.planId && y.at === x.occurrence))
            items.push({ p: { id: x.planId, text: x.type }, at: x.occurrence });
    }
    items.sort((a, b) => a.at - b.at);
    for (let { p, at } of items) {
        let log = scheduleLogs.find(x => x.planId === p.id && x.occurrence === at), done = !!log || (p.mode === 'once' && p.lastDone > 0), due = at <= Date.now(), c = card(r, p.text, fmt(at) + ' · ' + (done ? 'Completed' + (log?.deleted ? ' (log removed)' : '') : due ? 'Due / overdue' : 'Upcoming'));
        c.classList.add(done ? 'done' : due ? 'due' : 'upcoming');
        if (!done && due)
            c.append(btn('Confirm completed', () => complete(p, at)));
    }
    if (!items.length)
        empty(r, 'No activities for this day.');
    renderHome();
}
E('scheduleDay').onchange = watchScheduleDay;
E('schedulePrev').onclick = () => {
    E('scheduleDay').value = shiftDay(E('scheduleDay').value, -1);
    watchScheduleDay();
};
E('scheduleNext').onclick = () => {
    E('scheduleDay').value = shiftDay(E('scheduleDay').value, 1);
    watchScheduleDay();
};
E('scheduleToday').onclick = () => {
    E('scheduleDay').value = today();
    watchScheduleDay();
};
// keep the home page focused on quick actions and a short care overview
function renderHome() {
    const l = E('lastCare'), h = E('handoffList'), next = E('nextCare');
    l.replaceChildren();
    h.replaceChildren();
    latest.forEach(x => eventCard(l, x));
    handoffs.forEach(x => card(h, x.by, fmt(x.at), x.text));
    if (!latest.length)
        empty(l, user ? 'No recorded activities loaded.' : 'Sign in to see recorded activities.');
    if (!handoffs.length)
        empty(h, 'No handoff notes.');
    next.replaceChildren();
    if (!user) {
        empty(next, 'Sign in to see your shared schedule.');
        return;
    }
    const now = Date.now(), date = today(), upcoming = [], overdue = [];
    for (const raw of planRows) {
        const p = normalized(raw);
        if (p.mode === 'daily') {
            for (const at of occurrences(p, date)) {
                if (at > now)
                    upcoming.push({ p, at });
            }
        } else if (!(p.mode === 'once' && p.lastDone)) {
            if (p.nextDue <= now)
                overdue.push({ p, at: p.nextDue });
            else if (day(p.nextDue) === date)
                upcoming.push({ p, at: p.nextDue });
        }
    }
    upcoming.sort((a, b) => a.at - b.at);
    overdue.sort((a, b) => a.at - b.at);
    if (!upcoming.length)
        next.append(node('p', 'No upcoming activities for the rest of today.'));
    for (const { p, at } of upcoming.slice(0, 3))
        card(next, p.text, fmt(at));
    if (upcoming.length > 3)
        next.append(node('p', '+' + (upcoming.length - 3) + ' more in Schedule'));
    if (overdue.length)
        next.append(node('p', overdue.length + ' earlier scheduled ' + (overdue.length === 1 ? 'item needs' : 'items need') + ' review in Schedule.', 'overdue-note'));
}
E('handoffForm').onsubmit = async (e) => {
    e.preventDefault();
    if (!guard())
        return;
    let text = E('handoffText').value.trim();
    if (!text)
        return;
    try {
        await addDoc(notes, { text, by: name(), uid: user.uid, at: Date.now(), createdAt: serverTimestamp() });
        E('handoffText').value = '';
    }
    catch (e) {
        alert(e.message);
    }
};
// query latest per known type, including custom types discovered from recent records and schedules
let latestToken = 0;
async function loadLatest() {
    let token = ++latestToken;
    if (!user)
        return;
    let all = [...new Set([...types, ...recent.map(x => x.type), ...planRows.map(x => x.text), ...latest.map(x => x.type)])];
    try {
        let result = await Promise.all(all.map(async (type) => {
            let s = await getDocs(query(events, where('type', '==', type), where('deleted', '==', false), orderBy('at', 'desc'), limit(1)));
            return rows(s)[0];
        }));
        if (token === latestToken && user) {
            E('careError').hidden = true;
            E('lastRecordedPanel').classList.remove('has-error');
            latest = result.filter(Boolean).sort((a, b) => b.at - a.at);
            refreshTypes();
            renderHome();
        }
    }
    catch (e) {
        showCareError(e);
    }
}
onAuthStateChanged(auth, u => {
    unsubs.forEach(f => f());
    unsubs = [];
    for (let f of [histUnsub, monthUnsub, scheduleUnsub])
        if (f)
            f();
    user = u;
    E('careError').hidden = true;
    E('lastRecordedPanel').classList.remove('has-error');
    online = false;
    latestToken++;
    planRows = [];
    recent = [];
    latest = [];
    handoffs = [];
    historyRows = [];
    monthRows = [];
    scheduleLogs = [];
    resetEvent();
    resetPlan();
    renderHistory();
    renderCalendar();
    renderSchedule();
    if (!u) {
        say('careSync', 'Sign in for shared records.');
        return;
    }
    unsubs.push(onSnapshot(plans, { includeMetadataChanges: true }, s => {
        online = !s.metadata.fromCache && !s.metadata.hasPendingWrites;
        say('careSync', online ? 'Shared schedule connected' : 'Offline / syncing — records may be stale');
        planRows = s.docs.map(d => ({ ...d.data(), id: d.id }));
        refreshTypes();
        renderSchedule();
        if (online)
            loadLatest();
    }, e => {
        online = false;
        showCareError(e);
    }), onSnapshot(query(events, orderBy('at', 'desc'), limit(100)), s => {
        recent = rows(s);
        refreshTypes();
        renderHome();
        loadLatest();
    }, e => say('eventStatus', friendlyError(e))), onSnapshot(query(notes, orderBy('at', 'desc'), limit(30)), s => {
        handoffs = rows(s);
        renderHome();
    }, e => showCareError(e)));
    watchHistory();
    watchMonth();
    watchScheduleDay();
});
setInterval(() => {
    if (user)
        renderSchedule();
}, 30000);
// show database errors without stretching the layout
function friendlyError(error) {
    if (error.code === 'failed-precondition' && /index/i.test(error.message))
        return 'A database index is missing or still building. Check Firebase Indexes.';
    if (error.code === 'permission-denied')
        return 'Access denied. Check the family account and Firestore rules.';
    return error.message || 'Unable to connect. Try again.';
}
function showCareError(error) {
    const box = E('careError');
    box.hidden = false;
    E('lastRecordedPanel').classList.add('has-error');
    box.replaceChildren(node('span', friendlyError(error)));
    const match = (error.message || '').match(/https:\/\/console\.firebase\.google\.com\/[^\s]+/);
    if (match) {
        const link = node('a', 'Open Firebase index settings');
        link.href = match[0];
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        box.append(link);
    }
}
