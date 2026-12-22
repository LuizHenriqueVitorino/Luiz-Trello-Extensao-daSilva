const cardPresentations = new WeakMap();
const presentationOwners = new WeakMap();

function formatMetrics(points, hours) {
    const parts = [];
    if (points > 0) parts.push(`🧮 ${points} pts`);
    if (hours > 0) parts.push(`⏳ ${hours} h`);
    return parts.join('  ');
}

function removeCardPresentation(card) {
    const presentation = cardPresentations.get(card);
    if (presentation) {
        presentation.remove();
        cardPresentations.delete(card);
    }
    if (card.classList.contains('trello-metrics-original')) {
        card.classList.remove('trello-metrics-original');
    }
}

function processCardVisual(card) {
    // Keep Trello's title intact so subsequent edits remain observable.
    const title = card.textContent.trim();
    const metrics = parseCardMetrics(title);
    if (!metrics.hasMetrics) {
        removeCardPresentation(card);
        return;
    }

    const cleanTitle = title
        .replace(new RegExp(METRIC_PATTERNS.points.source, 'g'), '')
        .replace(new RegExp(METRIC_PATTERNS.hours.source, 'g'), '')
        .trim();
    const metricText = formatMetrics(metrics.points, metrics.hours);
    let presentation = cardPresentations.get(card);
    if (!presentation || presentation.parentNode !== card.parentNode) {
        if (presentation) presentation.remove();
        presentation = document.createElement('span');
        presentation.className = 'trello-card-presentation';
        const name = document.createElement('span');
        name.className = 'trello-card-clean-title';
        const badge = document.createElement('span');
        badge.className = 'trello-card-metrics';
        presentation.append(name, badge);
        presentationOwners.set(presentation, card);
        cardPresentations.set(card, presentation);
        card.after(presentation);
    }
    if (!card.classList.contains('trello-metrics-original')) {
        card.classList.add('trello-metrics-original');
    }
    const name = presentation.querySelector('.trello-card-clean-title');
    const badge = presentation.querySelector('.trello-card-metrics');
    const hidden = isExplicitlyHidden(card);
    if (presentation.hidden !== hidden) presentation.hidden = hidden;
    if (name.textContent !== cleanTitle) name.textContent = cleanTitle;
    if (badge.textContent !== metricText) badge.textContent = metricText;
}

function isExplicitlyHidden(card) {
    return card.hidden || card.getAttribute('aria-hidden') === 'true' ||
        card.style.display === 'none' || card.style.visibility === 'hidden';
}

function isVisibleCard(card) {
    if (isExplicitlyHidden(card)) return false;
    const presentation = cardPresentations.get(card);
    const element = presentation && presentation.isConnected ? presentation : card;
    return element.getClientRects().length > 0 &&
        getComputedStyle(element).visibility !== 'hidden';
}

function getVisibleCardTexts(listElement) {
    return Array.from(listElement.querySelectorAll('[data-testid="card-name"]'))
        .map(card => {
            processCardVisual(card);
            return card;
        })
        .filter(isVisibleCard)
        .map(card => card.textContent.trim());
}

function updateListHeader(listElement, totalPoints, totalHours) {
    const listTitle = listElement.querySelector('[data-testid="list-name"]');
    if (!listTitle) return;
    let badge = listTitle.querySelector('.trello-points-hours');
    const text = formatMetrics(totalPoints, totalHours);
    if (!text) {
        if (badge) badge.remove();
        return;
    }
    if (!badge) {
        badge = document.createElement('span');
        badge.className = 'trello-points-hours';
        listTitle.appendChild(badge);
    }
    if (badge.textContent !== text) badge.textContent = text;
}

function removeOrphanPresentations() {
    document.querySelectorAll('.trello-card-presentation').forEach(presentation => {
        const owner = presentationOwners.get(presentation);
        if (!owner || !owner.isConnected || owner.parentNode !== presentation.parentNode) {
            presentation.remove();
        }
    });
}
