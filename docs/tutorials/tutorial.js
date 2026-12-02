const root = document.documentElement;
const theme = document.querySelector('#theme');
const preferredDark = window.matchMedia('(prefers-color-scheme: dark)');
let chosenTheme;
try {
    chosenTheme = localStorage.getItem('tta-theme');
} catch { /* The local file can still follow the system preference. */ }

function renderTheme() {
    const dark = chosenTheme ? chosenTheme === 'dark' : preferredDark.matches;
    root.dataset.theme = dark ? 'dark' : 'light';
    theme.setAttribute('aria-pressed', String(dark));
}
renderTheme();
theme.hidden = false;
preferredDark.addEventListener('change', renderTheme);
theme.addEventListener('click', () => {
    chosenTheme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    renderTheme();
    try { localStorage.setItem('tta-theme', chosenTheme); } catch { /* Session-only toggle. */ }
});

const shell = document.querySelector('.shell');
const sidebar = document.querySelector('#sidebar');
const menu = document.querySelector('#menu');
const mobile = window.matchMedia('(max-width: 800px)');
const filter = document.querySelector('#filter');
const links = [...sidebar.querySelectorAll('.contents a')];

function showSidebar(open) {
    sidebar.hidden = !open;
    shell.classList.toggle('nav-closed', !open);
    menu.setAttribute('aria-expanded', String(open));
}
root.classList.add('enhanced');
menu.hidden = false;
showSidebar(!mobile.matches);
mobile.addEventListener('change', () => showSidebar(!mobile.matches));
menu.addEventListener('click', () => {
    showSidebar(sidebar.hidden);
    if (!sidebar.hidden) filter.focus();
});

document.querySelector('.search-row').hidden = false;
filter.addEventListener('input', () => {
    const query = filter.value.trim().toLowerCase();
    for (const link of links) {
        link.parentElement.hidden = !link.textContent.toLowerCase().includes(query);
    }
    document.querySelector('#empty-filter').hidden = links.some(link => !link.parentElement.hidden);
});
document.addEventListener('keydown', event => {
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && event.target !== filter) {
        event.preventDefault();
        showSidebar(true);
        filter.focus();
    }
    if (event.key === 'Escape' && mobile.matches && !sidebar.hidden) {
        showSidebar(false);
        menu.focus();
    }
});
document.addEventListener('click', event => {
    if (mobile.matches && !sidebar.hidden && !menu.contains(event.target) &&
        (!sidebar.contains(event.target) || event.target.closest('a'))) {
        showSidebar(false);
    }
});

const sections = links.map(link => document.getElementById(link.hash.slice(1)));
const topbar = document.querySelector('.topbar');
let scheduled = false;
function markCurrentSection() {
    const threshold = topbar.offsetHeight + 18;
    let current = links[0];
    for (const [index, section] of sections.entries()) {
        if (section.getBoundingClientRect().top > threshold) break;
        current = links[index];
    }
    if (window.scrollY > 0 && window.scrollY + window.innerHeight >= root.scrollHeight - 1) {
        current = links[links.length - 1];
    }
    for (const link of links) {
        if (link === current) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
    }
    scheduled = false;
}
function scheduleSectionUpdate() {
    if (!scheduled) {
        scheduled = true;
        requestAnimationFrame(markCurrentSection);
    }
}
markCurrentSection();
window.addEventListener('scroll', scheduleSectionUpdate, { passive: true });
window.addEventListener('resize', scheduleSectionUpdate);

for (const block of document.querySelectorAll('.command')) {
    const code = block.querySelector('code');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy';
    button.textContent = 'Copy';
    button.setAttribute('aria-live', 'polite');
    block.classList.add('has-copy');
    block.prepend(button);

    let timer;
    button.addEventListener('click', async () => {
        clearTimeout(timer);
        try {
            await navigator.clipboard.writeText(code.textContent);
            button.textContent = 'Copied';
        } catch {
            const range = document.createRange();
            range.selectNodeContents(code);
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
            button.textContent = 'Selected for copying';
        }
        timer = setTimeout(() => { button.textContent = 'Copy'; }, 2200);
    });
}
