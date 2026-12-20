// Boutique de test : un petit site ordinaire, suivi par le SDK d'Analytics Hub.
// Au lieu de partir sur Internet, les envois du SDK vont au tableau de bord ouvert dans le même navigateur.
const cle = new URLSearchParams(location.search).get('key');
const page = document.getElementById('page');
const produits = {
    chaussures: { nom: 'Chaussures de marche', prix: 89, image: '🥾', texte: 'Semelle crantée, tige montante.' },
    sacs: { nom: 'Sac à dos 20 L', prix: 59, image: '🎒', texte: 'Deux poches, toile imperméable.' }
};
let panier = [];

// Chemin enregistré dans les statistiques : /produits plutôt que /AnalyticsHub/boutique.html
window.cheminBoutique = () => location.hash.replace(/^#/, '').split('?')[0] || '/';

// ---------- Transport vers le tableau de bord ----------
const canal = new BroadcastChannel('analytics-hub-demo');
const attentes = new Map();
canal.onmessage = ({ data }) => {
    if (data.type !== 'recu') return;
    attentes.get(data.id)?.(new Response(data.body, { status: data.status }));
    attentes.delete(data.id);
};
function envoyer(body) {
    const id = crypto.randomUUID();
    canal.postMessage({ type: 'collecte', id, body });
    return new Promise((ok, ko) => {
        attentes.set(id, ok);
        setTimeout(() => {
            if (attentes.delete(id)) ko(new TypeError('Tableau de bord fermé'));
        }, 8000);
    });
}
window.fetch = (url, options) => envoyer(options.body);
navigator.sendBeacon = (url, blob) => {
    blob.text().then((body) => canal.postMessage({ type: 'collecte', id: crypto.randomUUID(), body }));
    return true;
};

// ---------- Pages ----------
const carte = (id) => `
    <article class="product">
        <a class="photo" href="#/produits/${id}" aria-label="${produits[id].nom}">${produits[id].image}</a>
        <h2>${produits[id].nom}</h2>
        <p>${produits[id].prix} €</p>
        <button type="button" class="btn" data-ajouter="${id}" data-ah-event="Ajouter au panier" data-ah-category="ecommerce" data-ah-prop-produit="${id}">Ajouter au panier</button>
    </article>`;
const catalogue = () => `<div class="products">${Object.keys(produits).map(carte).join('')}</div>`;
const total = () => panier.reduce((n, id) => n + produits[id].prix, 0);

const pages = {
    '/': () => `
        <h1>Tout pour la randonnée</h1>
        ${catalogue()}
        <form id="newsletter">
            <label>Recevoir les nouveautés <input name="email" type="email" placeholder="votre@email.fr" required></label>
            <button class="btn">S'inscrire</button>
        </form>
        <div class="actions">
            <a class="btn" href="catalogue-2026.pdf" download>Catalogue (PDF)</a>
            <button type="button" class="btn" id="erreur">Provoquer une erreur</button>
        </div>`,
    '/produits': () => `<h1>Produits</h1>${catalogue()}`,
    '/panier': () => panier.length
        ? `<h1>Panier</h1>
           <ul class="lines">${panier.map((id) => `<li><span>${produits[id].nom}</span><span>${produits[id].prix} €</span></li>`).join('')}<li><span>Total</span><span>${total()} €</span></li></ul>
           <div class="actions"><a class="btn main" href="#/commande">Commander</a><button type="button" class="btn" id="vider">Vider le panier</button></div>`
        : `<h1>Panier</h1><p>Votre panier est vide.</p><div class="actions"><a class="btn main" href="#/produits">Voir les produits</a></div>`,
    '/commande': () => panier.length
        ? `<h1>Commande</h1>
           <p>Total : ${total()} €</p>
           <form id="checkout">
               <label>Prénom <input name="prenom" required></label>
               <label>Ville <input name="ville" required></label>
               <p class="hint">Commande fictive. Ce que vous écrivez n'est ni enregistré ni transmis aux statistiques.</p>
               <button class="btn main">Payer ${total()} €</button>
           </form>`
        : pages['/panier'](),
    '/commande/confirmation': () => `<h1>Merci, commande confirmée</h1><p>L'achat compte maintenant comme une conversion dans le tableau de bord.</p><div class="actions"><a class="btn" href="#/">Retour à l'accueil</a></div>`,
    '/contact': () => `
        <h1>Contact</h1>
        <form id="contact">
            <label>E-mail <input name="email" type="email" required></label>
            <label>Message <textarea name="message" rows="4" required></textarea></label>
            <p class="hint">Les statistiques reçoivent « formulaire envoyé », jamais ce que vous écrivez.</p>
            <button class="btn main">Envoyer</button>
        </form>`
};

function afficher() {
    const chemin = window.cheminBoutique();
    const produit = /^\/produits\/(\w+)$/.exec(chemin)?.[1];
    if (Object.hasOwn(produits, produit)) {
        const p = produits[produit];
        page.innerHTML = `<div class="photo large ${produit}" aria-hidden="true">${p.image}</div><h1>${p.nom}</h1><p>${p.texte}</p><p><strong>${p.prix} €</strong></p>
            <div class="actions"><button type="button" class="btn main" data-ajouter="${produit}" data-ah-event="Ajouter au panier" data-ah-category="ecommerce" data-ah-prop-produit="${produit}">Ajouter au panier</button><a class="btn" href="#/panier">Voir le panier</a></div>`;
    } else page.innerHTML = (pages[chemin] || pages['/'])();
    document.getElementById('nb-panier').textContent = panier.length;
    document.querySelectorAll('header nav a').forEach((a) => {
        if (a.hash === '#' + chemin) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
    });
}

window.addEventListener('hashchange', () => {
    afficher();
    window.scrollTo(0, 0);
    page.focus({ preventScroll: true });
});

page.addEventListener('click', ({ target }) => {
    const ajout = target.closest('[data-ajouter]');
    if (ajout) {
        panier.push(ajout.dataset.ajouter);
        document.getElementById('nb-panier').textContent = panier.length;
        ajout.textContent = 'Ajouté ✓';
        setTimeout(() => (ajout.textContent = 'Ajouter au panier'), 1200);
    }
    if (target.id === 'vider') {
        panier = [];
        afficher();
    }
    if (target.id === 'erreur') {
        target.textContent = 'Erreur envoyée ✓';
        setTimeout(() => {
            throw new Error('Erreur de test provoquée par le visiteur');
        });
    }
});

page.addEventListener('submit', (e) => {
    e.preventDefault();
    const { id } = e.target;
    if (id === 'checkout') {
        // Une vente n'est comptée qu'une fois confirmée, pas au clic sur « Payer »
        window.AnalyticsHub.track('purchase_completed', { currency: 'EUR', items: panier.length }, { category: 'ecommerce', value: total() });
        panier = [];
        location.hash = '#/commande/confirmation';
        return;
    }
    if (id === 'newsletter') window.AnalyticsHub.track('newsletter_signup', {}, { category: 'marketing' });
    e.target.outerHTML = `<p class="ok" role="status">${id === 'contact' ? 'Message envoyé (fictif).' : 'Inscription enregistrée (fictive).'}</p>`;
});

afficher();
document.getElementById('sans-cle').hidden = Boolean(cle);
// Rien ne sort du navigateur : la démo fonctionne aussi avec l'option « Ne pas me pister ».
if (cle) window.AnalyticsHub.init({ key: cle, endpoint: location.origin + '/collect', flushInterval: 600, respectDoNotTrack: false });
