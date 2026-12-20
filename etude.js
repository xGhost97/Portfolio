// ============================================
// TRADUCTION FR / EN
// ============================================
// Même principe que portfolio.js : le français est lu dans le HTML,
// l'anglais est défini ici. Langue et thème sont partagés avec le portfolio.
const translations = {
    en: {
        'meta.title': 'LocAntilles, case study - Pierluigi SOPHIE',
        'theme.toLight': 'Switch to light mode',
        'theme.toDark': 'Switch to dark mode',
        'nav.back': 'All projects',
        'visit': 'Visit the website',
        'contact': 'Contact me',
        'rights': '© Pierluigi SOPHIE - All rights reserved',
        'lead': 'A platform to book and pay online for activities in Martinique with local providers. I designed it, built it and put it online.',
        'facts.role': 'Role',
        'facts.roleValue': 'Full-stack design and development',
        'facts.state': 'Status',
        'facts.stateValue': 'Live',
        'facts.stack': 'Technologies',
        'alt.map': '3D satellite map of Martinique showing the number of activities in each town',
        'cap.map': 'The 3D map groups activities by town.',
        'problem.title': 'The problem',
        'problem.p1': 'To book a boat trip or a hike, a visitor has to find a provider, check whether there is room on the right date, then pay. LocAntilles brings these three steps together on one website.',
        'problem.p2': 'The website also has to suit providers, who do not all work the same way: some accept bookings automatically, others want to approve each request. All of them need to be paid without handling payments themselves.',
        'alt.list': 'Activity catalogue with price and duration filters',
        'cap.list': 'The catalogue, with search and filters.',
        'alt.booking': 'Booking window with calendar, time slot and number of participants',
        'cap.booking': 'Booking: the calendar shows the remaining places.',
        'flow.title': 'How a booking works',
        'flow.s1': 'The customer picks a date, a time and a number of participants. The server checks opening days and remaining places.',
        'flow.s2': 'The place is held for 10 minutes while the customer pays.',
        'flow.s3': 'Depending on the provider’s choice, the card is charged straight away, or only authorised until the provider accepts the request, within 48 hours.',
        'flow.s4': 'The customer receives a ticket with a QR code by email. The commission is deducted and the rest is paid to the provider.',
        'choices.title': 'Technical choices',
        'choices.db': 'PostgreSQL and Prisma',
        'choices.dbText': 'Bookings, places and payments are linked and must stay consistent, which called for a relational database with transactions. Prisma keeps the schema readable and versioned with the code.',
        'choices.stripe': 'Stripe Connect',
        'choices.stripeText': 'Each provider connects their own Stripe account. Their share and the commission are split at the time of payment, with no manual transfer.',
        'choices.front': 'JavaScript without a framework',
        'choices.frontText': 'The interface is written in HTML, CSS and JavaScript, with no build step. A single Express server provides both the API and the pages.',
        'choices.seo': 'Server-rendered pages',
        'choices.seoText': 'Activity and category pages are rendered on the server, with an up-to-date sitemap, so that search engines can read them properly.',
        'hard.title': 'The difficulties',
        'hard.h1': 'Never selling the same place twice',
        'hard.p1a': 'Two customers can book the last place at the same moment. If the server reads the free places for both before saving, both bookings go through.',
        'hard.p1b': 'The check therefore runs in a transaction that locks the activity: the second request waits for the first to finish. Places taken are recalculated from the day’s bookings, rather than stored in a counter that could drift.',
        'hard.h2': 'One payment, three ways to confirm it',
        'hard.p2a': 'A payment can be confirmed by the customer’s browser, by a Stripe notification, or by the task that releases unpaid places. All three can happen at once, and the customer may close the tab right after paying.',
        'hard.p2b': 'I settled on one rule: the payment status at Stripe decides, not the age of the booking. Every status change is conditional, so only one of the three paths succeeds and sends the ticket:',
        'hard.p2c': 'If a payment still arrives for a cancelled booking, the customer is refunded automatically, and only once.',
        'hard.h3': 'Rejected Stripe notifications',
        'hard.p3': 'Stripe signs its notifications, and the signature covers the raw content of the request. Two server steps, JSON parsing and input cleaning, were changing that content before the check. I isolated this route so that the content reaches it intact.',
        'hard.h4': 'A 3D map under a strict security policy',
        'hard.p4': 'The website’s security policy blocked the map library from loading from an external service. Instead of loosening the rules, I host the library with the website and only load it when the map is opened.',
        'result.title': 'The result',
        'result.p1': 'LocAntilles is live, with around twenty activities: boat trips, diving, hiking, quad biking and tours. The website covers the whole journey, from search to ticket.',
        'result.p2': 'Providers manage their activities, time slots and bookings from their own dashboard. An admin area gives an overview of everything.',
        'alt.page': 'Page for an excursion with photo, price, duration and description',
        'cap.page': 'An activity page, rendered on the server.',
        'alt.mobile': 'LocAntilles home page on a phone',
        'cap.mobile': 'The home page on a phone.'
    },
    fr: {
        'theme.toLight': 'Passer en mode clair',
        'theme.toDark': 'Passer en mode sombre'
    }
};

// Récupère le texte français d'origine depuis le HTML
translations.fr['meta.title'] = document.title;
document.querySelectorAll('[data-i18n]').forEach(el => {
    translations.fr[el.dataset.i18n] = el.textContent;
});
document.querySelectorAll('[data-i18n-alt]').forEach(el => {
    translations.fr[el.dataset.i18nAlt] = el.alt;
});

let currentLang = 'fr';

function t(key) {
    const value = translations[currentLang][key];
    return value !== undefined ? value : translations.fr[key];
}

function setLanguage(lang) {
    if (!translations[lang]) return;
    currentLang = lang;
    document.documentElement.lang = lang;
    document.title = t('meta.title');
    document.querySelectorAll('[data-i18n]').forEach(el => {
        el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-alt]').forEach(el => {
        el.alt = t(el.dataset.i18nAlt);
    });
    document.querySelectorAll('.lang-btn').forEach(btn => {
        const isActive = btn.dataset.lang === lang;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', isActive);
    });
    updateThemeButton();
    try { localStorage.setItem('lang', lang); } catch (e) {}
}

// ============================================
// MODE CLAIR / SOMBRE
// ============================================
const themeToggle = document.getElementById('themeToggle');
const themeColorMeta = document.querySelector('meta[name="theme-color"]');

function isLightTheme() {
    return document.documentElement.dataset.theme === 'light';
}

function updateThemeButton() {
    themeToggle.setAttribute('aria-label', t(isLightTheme() ? 'theme.toDark' : 'theme.toLight'));
    themeToggle.title = themeToggle.getAttribute('aria-label');
    themeColorMeta.content = isLightTheme() ? '#f1f5f9' : '#0f172a';
}

themeToggle.addEventListener('click', () => {
    const theme = isLightTheme() ? 'dark' : 'light';
    if (theme === 'light') {
        document.documentElement.dataset.theme = 'light';
    } else {
        delete document.documentElement.dataset.theme;
    }
    updateThemeButton();
    try { localStorage.setItem('theme', theme); } catch (e) {}
});

document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.addEventListener('click', () => setLanguage(btn.dataset.lang));
});

updateThemeButton();

// Applique la langue mémorisée lors de la dernière visite
try {
    const savedLang = localStorage.getItem('lang');
    if (savedLang && savedLang !== 'fr') setLanguage(savedLang);
} catch (e) {}
