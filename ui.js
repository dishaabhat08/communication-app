// navigation, settings, theme and offline communication mode
const uiEl = id => document.getElementById(id);

function openSettings(open) {
    uiEl('settingsPanel').hidden = !open;
    uiEl('settingsToggle').setAttribute('aria-expanded', String(open));
    if (open)
        uiEl('settingsPanel').scrollIntoView({ block: 'nearest' });
}

function go(tab) {
    openSettings(false);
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

document.querySelectorAll('[data-go]').forEach(button => {
    button.onclick = () => {
        go(button.dataset.go);
        if (button.dataset.open === 'eventPanel' && window.openCareEvent) {
            window.openCareEvent();
            return;
        }
        if (button.dataset.open) {
            const panel = uiEl(button.dataset.open);
            panel.open = true;
            panel.scrollIntoView({ block: 'start' });
        }
        if (button.dataset.scroll) {
            // don't hide a correction or an unfinished draft
            uiEl(button.dataset.scroll)?.scrollIntoView({ block: 'start' });
        }
    };
});

uiEl('settingsToggle').onclick = () => openSettings(uiEl('settingsPanel').hidden);
uiEl('settingsClose').onclick = () => {
    openSettings(false);
    uiEl('settingsToggle').focus();
};
go('Home');

try {
    uiEl('careName').value = localStorage.getItem('careDisplayName') || '';
    document.body.classList.toggle('dark', localStorage.getItem('careTheme') === 'dark');
} catch { }

uiEl('careName').oninput = () => {
    try {
        localStorage.setItem('careDisplayName', uiEl('careName').value.trim());
    } catch { }
};

function updateThemeButton() {
    uiEl('themeToggle').textContent = document.body.classList.contains('dark')
        ? 'Switch to light mode' : 'Switch to dark mode';
}
uiEl('themeToggle').onclick = () => {
    document.body.classList.toggle('dark');
    updateThemeButton();
    try {
        localStorage.setItem('careTheme', document.body.classList.contains('dark') ? 'dark' : 'light');
    } catch { }
};
updateThemeButton();

uiEl('todayLabel').textContent = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'full', timeZone: 'America/New_York'
}).format(new Date()) + ' · Eastern time';

window.basicMode = false;
uiEl('offline').onclick = () => {
    window.basicMode = true;
    uiEl('gate').hidden = true;
    uiEl('appBody').hidden = false;
    uiEl('showLogin').hidden = false;
    go('Communicate');
};
uiEl('showLogin').onclick = () => {
    window.basicMode = false;
    uiEl('gate').hidden = false;
    uiEl('appBody').hidden = true;
    go('Home');
};
