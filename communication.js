// alphabet, message editing, word suggestions and group audio
if (!Element.prototype.replaceChildren) {
    Element.prototype.replaceChildren = function () {
        while (this.firstChild)
            this.removeChild(this.firstChild);
        for (var i = 0; i < arguments.length; i++)
            this.appendChild(arguments[i]);
    };
}
const priority = "suction suctioning pain pressure position pillow please medicine medication mouth move mucus music massage more water warm wash wait cold comfortable cough clean change chest breathing breath back blanket bed better burning bathroom doctor dry difficult dizzy discomfort nurse neck need numb nose tired turn throat thirsty tingling tube temperature tight sleep sit scratch shoulder stomach sore stop start scared secretions swallow family foot feet finger face feel fan help head hand hot hurt hungry home heavy itch itchy ice leg left lower light lips lift right rest remove raise read relax eye eyes ear enough explain oxygen open okay again arm ankle adjust anxious ventilator uncomfortable up down I you my me want can cannot not is the a to and it in of for what when where why how".split(" ");
const $ = id => document.getElementById(id);
const msg = $('msg');
let history = [];
function load(k, d) {
    try {
        return (JSON.parse(localStorage.getItem(k)) || d);
    }
    catch (e) {
        return d;
    }
}
function save(k, v) {
    try {
        localStorage.setItem(k, JSON.stringify(v));
    }
    catch (e) {
        $('status').textContent = 'Device storage unavailable; changes may not persist.';
    }
}
let custom = [];
function button(t, f) {
    let b = document.createElement('button');
    b.type = 'button';
    b.textContent = t;
    b.onclick = f;
    return b;
}
function set(v) {
    history.push(msg.value);
    msg.value = v;
    predict();
}
function predict() {
    let p = (msg.value.match(/[a-zA-Z]+$/) || [''])[0];
    let pool = [...new Set([...custom, ...priority, ...dictionary])];
    let matches = p ? pool.filter(w => w.toLowerCase().startsWith(p.toLowerCase()) && w.toLowerCase() !== p.toLowerCase()).slice(0, 10) : ['I', 'please', 'need', 'want', 'my', 'pain', 'suction'];
    $('suggest').replaceChildren(...matches.map(w => button(w, () => set(msg.value.slice(0, msg.value.length - p.length) + w + ' '))));
    if (!matches.length)
        $('suggest').textContent = 'Continue spelling…';
}
msg.oninput = predict;
document.querySelectorAll('[data-letter]').forEach(function (b) {
    b.onclick = function () {
        set(msg.value + b.getAttribute('data-letter').toLowerCase());
    };
});
$('jswarning').style.display = 'none';
$('space').onclick = () => set(msg.value + ' ');
$('back').onclick = () => set(msg.value.slice(0, -1));
$('undo').onclick = () => {
    if (history.length) {
        msg.value = history.pop();
        predict();
    }
};
$('clear').onclick = () => {
    if (confirm('Clear the message?'))
        set('');
};
$('speak').onclick = () => {
    if ('speechSynthesis' in window) {
        speechSynthesis.cancel();
        speechSynthesis.speak(new SpeechSynthesisUtterance(msg.value));
    }
    else
        $('status').textContent = 'Speech unavailable in this browser.';
};
predict();
(function () {
    const status = document.getElementById('groupAudioStatus');
    let active = null;
    function stop() {
        if ('speechSynthesis' in window) {
            active = null;
            window.speechSynthesis.cancel();
        }
        status.textContent = '';
    }
    document.getElementById('stopGroups').addEventListener('click', stop);
    document.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', () => {
        if (!('speechSynthesis' in window)) {
            status.textContent = 'Speech is unavailable in this browser.';
            return;
        }
        stop();
        const u = new SpeechSynthesisUtterance(b.dataset.say.split('').join(', '));
        active = u;
        u.lang = 'en-US';
        u.rate = 1.15;
        u.onend = () => {
            if (active === u) {
                active = null;
                status.textContent = '';
            }
        };
        u.onerror = () => {
            if (active === u) {
                active = null;
                status.textContent = 'Audio unavailable. Try again or read aloud.';
            }
        };
        status.textContent = 'Reading ' + b.dataset.say.split('').join(' ');
        window.speechSynthesis.speak(u);
    }));
    document.querySelectorAll('[data-letter]').forEach(b => b.addEventListener('click', stop));
    document.getElementById('speak').addEventListener('click', () => {
        active = null;
        status.textContent = '';
    }, true);
})();
