// navigation, theme and offline communication mode
function go(tab) {
    document.querySelectorAll('[data-tab]').forEach(section => {
        section.hidden = section.dataset.tab !== tab;
    });
    document.querySelectorAll('#nav button').forEach(button => {
        const active = button.dataset.go === tab;
        button.classList.toggle('active', active);
        if (active)
            button.setAttribute('aria-current', 'page');
        else
            button.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
}
const uiEl = id => document.getElementById(id);
document.querySelectorAll('[data-go]').forEach(button => button.onclick = () => {
    go(button.dataset.go);
    if (button.dataset.scroll) uiEl(button.dataset.scroll)?.scrollIntoView({ block: 'start' });
});
go('Home');
try {
    uiEl('careName').value = localStorage.getItem('careDisplayName') || '';
    document.body.classList.toggle('dark', localStorage.getItem('careTheme') === 'dark');
}
catch { }
uiEl('careName').onchange = () => {
    try {
        localStorage.setItem('careDisplayName', uiEl('careName').value.trim());
    }
    catch { }
};
uiEl('themeToggle').onclick = () => {
    document.body.classList.toggle('dark');
    try {
        localStorage.setItem('careTheme', document.body.classList.contains('dark') ? 'dark' : 'light');
    }
    catch { }
};
uiEl('todayLabel').textContent = new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'America/New_York' }).format(new Date()) + ' · Eastern time';
window.basicMode = false;
document.getElementById('offline').onclick = function () {
    window.basicMode = true;
    document.getElementById('gate').hidden = true;
    document.getElementById('appBody').hidden = false;
    document.getElementById('showLogin').hidden = false;
};
document.getElementById('showLogin').onclick = function () {
    window.basicMode = false;
    document.getElementById('gate').hidden = false;
    document.getElementById('appBody').hidden = true;
};
uiEl('offline').addEventListener('click', () => go('Communicate'));
