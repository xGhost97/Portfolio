// ============================================
// DÉMO D'ANALYTICS HUB
// ============================================
// Trois pages dans le même navigateur : cette page, le tableau de bord (app/)
// et la boutique de test (boutique.html). Le serveur d'Analytics Hub tourne
// dans un Web Worker lancé par app/ ; voir source/ pour sa construction.
const translations = {
    en: {
        'title': 'Analytics Hub, demo - Pierluigi SOPHIE',
        'back': 'Portfolio',
        'tag': 'Demo',
        'note': 'Made-up visits. Nothing is sent: everything stays in your browser. The app itself is in French.',
        'tabs': 'View',
        'tab.app': 'Dashboard',
        'tab.shop': 'Test shop',
        'shop.title': 'Test shop',
        'shop.intro': 'Browse and click: every action shows up live in the dashboard.',
        'shop.open': 'Show the shop',
        'shop.close': 'Hide the shop',
        'feed.title': 'Received by Analytics Hub',
        'feed.live': 'See it live',
        'feed.loading': 'Getting the dashboard ready…',
        'feed.empty': 'Your clicks in the shop will appear here.',
        'failure': 'The demo could not start in this browser. Try a recent version of Chrome, Edge, Firefox or Safari.',
        'failure.back': 'Back to projects',
        'ev.pageview': 'Page view',
        'ev.click': 'Click',
        'ev.link_click': 'Link',
        'ev.download': 'Download',
        'ev.form_start': 'Form started',
        'ev.form_submit': 'Form sent',
        'ev.error': 'Error',
        'ev.performance': 'Load time',
        'ev.custom': 'Event'
    },
    fr: {
        'title': document.title,
        'shop.open': 'Afficher la boutique',
        'feed.empty': 'Vos clics dans la boutique apparaîtront ici.',
        'ev.pageview': 'Page vue',
        'ev.click': 'Clic',
        'ev.link_click': 'Lien',
        'ev.download': 'Téléchargement',
        'ev.form_start': 'Formulaire commencé',
        'ev.form_submit': 'Formulaire envoyé',
        'ev.error': 'Erreur',
        'ev.performance': 'Temps de chargement',
        'ev.custom': 'Événement'
    }
};

const $ = (id) => document.getElementById(id);
const main = document.querySelector('main');
const appFrame = $('app-frame');
const shopToggle = $('shop-toggle');
let projectId = null;
let lang = 'fr';
try {
    if (localStorage.getItem('lang') === 'en') lang = 'en';
} catch (e) {}

// Le français est lu une fois dans le HTML
document.querySelectorAll('[data-i18n]').forEach((el) => {
    translations.fr[el.dataset.i18n] ??= el.textContent;
});
document.querySelectorAll('[data-i18n-label]').forEach((el) => {
    translations.fr[el.dataset.i18nLabel] ??= el.getAttribute('aria-label');
});
const t = (key) => translations[lang][key];

function applyLanguage() {
    document.documentElement.lang = lang;
    document.title = t('title');
    document.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
    document.querySelectorAll('[data-i18n-label]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nLabel)));
    $('lang').textContent = lang === 'fr' ? 'EN' : 'FR';
    $('lang').setAttribute('aria-label', lang === 'fr' ? 'Switch to English' : 'Passer en français');
}

$('lang').addEventListener('click', () => {
    lang = lang === 'fr' ? 'en' : 'fr';
    try {
        localStorage.setItem('lang', lang);
    } catch (e) {}
    applyLanguage();
});

// Affichage du panneau (ordinateur) ou de l'un des deux côtés (mobile)
shopToggle.addEventListener('click', () => {
    const closed = document.body.classList.toggle('shop-closed');
    shopToggle.setAttribute('aria-expanded', String(!closed));
    shopToggle.dataset.i18n = closed ? 'shop.open' : 'shop.close';
    shopToggle.textContent = t(shopToggle.dataset.i18n);
});

function show(view) {
    main.dataset.view = view;
    document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
}
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));

$('live').addEventListener('click', () => {
    appFrame.contentWindow.location.hash = `#/projects/${projectId}/realtime`;
    show('app');
});

// Messages du tableau de bord
window.addEventListener('message', ({ origin, source, data }) => {
    if (origin !== location.origin || source !== appFrame.contentWindow || data?.source !== 'analytics-hub-demo') return;

    if (data.type === 'pret') {
        projectId = data.projet;
        $('live').disabled = false;
        $('feed').replaceChildren(); // démo réinitialisée : la boutique repart aussi de zéro
        $('feed-empty').dataset.i18n = 'feed.empty';
        $('feed-empty').textContent = t('feed.empty');
        // replace() : recharger la boutique n'ajoute pas d'étape au bouton « Précédent »
        $('shop-frame').contentWindow.location.replace(`boutique.html?key=${encodeURIComponent(data.cle)}&utm_source=portfolio&utm_medium=demo`);
    } else if (data.type === 'evenements') {
        for (const ev of data.evenements) {
            const label = t('ev.' + ev.type);
            if (!label) continue; // mesures internes (durée de visite…)
            const li = document.createElement('li');
            li.textContent = `${label}${lang === 'fr' ? ' :' : ':'} ${ev.type === 'performance' ? ev.path : ev.name}`;
            li.title = li.textContent;
            $('feed').prepend(li);
        }
        while ($('feed').children.length > 4) $('feed').lastChild.remove();
    } else if (data.type === 'echec') {
        $('failure').hidden = false;
    }
});

applyLanguage();
