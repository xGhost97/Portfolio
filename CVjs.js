// ============================================
// TRADUCTION FR / EN
// ============================================
// Même principe que portfolio.js : le français est lu dans le HTML,
// l'anglais est défini ici. La langue choisie est partagée avec le portfolio.
const translations = {
    en: {
        'meta.title': 'Résumé - Pierluigi SOPHIE',
        'cv.download': 'Download the résumé (PDF)',
        'cv.pdf': './assets/CV_Pierluigi_SOPHIE_EN.pdf',
        'cv.back': 'Portfolio',
        'cv.certifications': 'See my certifications',
        'cv.subtitle': 'Full-Stack Web Developer',
        'cv.skills': 'Skills',
        'cv.languages': 'Languages',
        'cv.french': 'French',
        'cv.native': 'Native',
        'cv.english': 'English',
        'cv.professional': 'Professional',
        'cv.interests': 'Interests',
        'cv.games': '🎮 Gaming',
        'cv.reading': '📚 Reading',
        'cv.music': '🎵 Music',
        'cv.astronomy': '🔭 Astronomy',
        'cv.profile': 'Profile',
        'cv.profileText': 'Passionate web developer with expertise in JavaScript, React and Node.js. I build complete web applications, from the interface to online payments, such as LocAntilles, live at locantilles.fr. Always looking for new challenges and eager to learn the latest web technologies.',
        'cv.experience': 'Professional Experience',
        'cv.present': '2023 - Present',
        'cv.personalProjects': 'Personal Projects',
        'cv.fullStack': 'Full-Stack Developer',
        'cv.frontEnd': 'Front-End Developer',
        'cv.exp1a': 'LocAntilles: activity booking platform in Martinique, in production (Node.js/Express API, Stripe payments, provider dashboard)',
        'cv.exp1b': 'Bomb Island: 3D game playable in the browser, built with Three.js',
        'cv.exp1c': 'Analytics Hub: multi-project audience analytics tool (Node.js, SQLite, PWA)',
        'cv.exp2a': 'Building responsive websites with HTML/CSS/JavaScript',
        'cv.exp2b': 'Building interfaces with React',
        'cv.exp2c': 'Version control with Git and GitHub',
        'cv.education': 'Education',
        'cv.webDev': 'Web Developer',
        'cv.eduText': 'Intensive full-stack web development program covering HTML, CSS, JavaScript, React, Node.js and MongoDB.',
        'cv.projects': 'Main Projects',
        'cv.kasa': 'Kasa Project',
        'cv.kasaText': 'Rental application built entirely with React, featuring navigation and dynamic display of listings.',
        'cv.bluel': 'Sophie Bluel - Architect Portfolio',
        'cv.bluelText': 'Interactive portfolio website with user authentication, DOM manipulation and API integration for dynamic project management.',
        'cv.locText': 'Booking platform for activities and stays in Martinique: catalogue, online booking and payment, dashboard for local providers and a secured REST API (JWT).',
        'cv.bombText': '3D game playable right in the browser: real-time rendering, particle effects and a custom game interface.'
    },
    fr: {}
};

// Récupère le texte français d'origine depuis le HTML
translations.fr['meta.title'] = document.title;
document.querySelectorAll('[data-i18n]').forEach(el => {
    translations.fr[el.dataset.i18n] = el.textContent;
});
document.querySelectorAll('[data-i18n-title]').forEach(el => {
    translations.fr[el.dataset.i18nTitle] = el.title;
});
document.querySelectorAll('[data-i18n-href]').forEach(el => {
    translations.fr[el.dataset.i18nHref] = el.getAttribute('href');
});

function setLanguage(lang) {
    if (!translations[lang]) return;
    const t = key => translations[lang][key] !== undefined ? translations[lang][key] : translations.fr[key];

    document.documentElement.lang = lang;
    document.title = t('meta.title');
    document.querySelectorAll('[data-i18n]').forEach(el => {
        el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-title]').forEach(el => {
        el.title = t(el.dataset.i18nTitle);
    });
    document.querySelectorAll('[data-i18n-href]').forEach(el => {
        el.setAttribute('href', t(el.dataset.i18nHref));
    });
    document.querySelectorAll('.lang-btn').forEach(btn => {
        const isActive = btn.dataset.lang === lang;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', isActive);
    });

    try { localStorage.setItem('lang', lang); } catch (e) {}
}

document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.addEventListener('click', () => setLanguage(btn.dataset.lang));
});

// Langue demandée dans l'URL (?lang=en), sinon celle de la dernière visite
const urlLang = new URLSearchParams(location.search).get('lang');
if (translations[urlLang]) {
    setLanguage(urlLang);
} else {
    try {
        const savedLang = localStorage.getItem('lang');
        if (savedLang && savedLang !== 'fr') setLanguage(savedLang);
    } catch (e) {}
}

// Animation des barres de compétences au chargement
window.addEventListener('load', () => {
    const skillBars = document.querySelectorAll('.skill-progress');
    
    skillBars.forEach(bar => {
        const width = bar.style.width;
        bar.style.width = '0';
        
        setTimeout(() => {
            bar.style.width = width;
        }, 100);
    });
});

// Animation au scroll pour les éléments
const observerOptions = {
    threshold: 0.2,
    rootMargin: '0px'
};

const fadeInObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.style.opacity = '1';
            entry.target.style.transform = 'translateY(0)';
        }
    });
}, observerOptions);

// Observer les sections
document.querySelectorAll('.section').forEach(section => {
    section.style.opacity = '0';
    section.style.transform = 'translateY(20px)';
    section.style.transition = 'all 0.6s ease-out';
    fadeInObserver.observe(section);
});

// Fonction pour imprimer le CV
function printCV() {
    window.print();
}

// Ajouter un bouton d'impression si nécessaire
document.addEventListener('DOMContentLoaded', () => {
    // Vous pouvez ajouter un bouton d'impression ici si vous le souhaitez
    // Exemple :
    // const printBtn = document.createElement('button');
    // printBtn.textContent = 'Imprimer le CV';
    // printBtn.onclick = printCV;
    // document.body.appendChild(printBtn);
});