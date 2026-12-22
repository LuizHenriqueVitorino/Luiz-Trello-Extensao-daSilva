const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Minimal DOM for testing the extension's rendering and update logic.
class Element {
    constructor(tag = 'span') {
        this.tag = tag;
        this.children = [];
        this.parentNode = null;
        this.className = '';
        this.testId = '';
        this.value = '';
        this.hidden = false;
        this.style = {};
        this.classList = {
            contains: name => this.className.split(' ').includes(name),
            add: name => { if (!this.classList.contains(name)) this.className = (this.className + ' ' + name).trim(); },
            remove: name => { this.className = this.className.split(' ').filter(x => x !== name).join(' '); }
        };
    }
    get isConnected() { return this === body || Boolean(this.parentNode && this.parentNode.isConnected); }
    getAttribute(name) { return null; }
    get textContent() { return this.value + this.children.map(x => x.textContent).join(''); }
    set textContent(value) {
        this.children.forEach(x => { x.parentNode = null; });
        this.children = [];
        this.value = value;
    }
    append(...nodes) { nodes.forEach(node => this.appendChild(node)); }
    appendChild(node) { node.remove(); node.parentNode = this; this.children.push(node); return node; }
    remove() {
        if (!this.parentNode) return;
        const siblings = this.parentNode.children;
        siblings.splice(siblings.indexOf(this), 1);
        this.parentNode = null;
    }
    after(node) {
        if (!this.parentNode) return;
        const parent = this.parentNode;
        node.remove();
        node.parentNode = parent;
        parent.children.splice(parent.children.indexOf(this) + 1, 0, node);
    }
    matches(selector) {
        if (selector.startsWith('.')) return this.classList.contains(selector.slice(1));
        const match = selector.match(/^\[data-testid="(.+)"\]$/);
        return Boolean(match && this.testId === match[1]);
    }
    querySelectorAll(selector) {
        return this.children.flatMap(child => [
            ...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)
        ]);
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    getClientRects() {
        if (this.hidden || this.classList.contains('trello-metrics-original')) return [];
        if (this.parentNode && !this.parentNode.getClientRects().length) return [];
        return [{}];
    }
}

let body;
function setup() {
    body = new Element('body');
    const timers = [];
    let observer;
    const document = {
        body,
        createElement: tag => new Element(tag),
        querySelectorAll: selector => body.querySelectorAll(selector)
    };
    class MutationObserver {
        constructor(callback) { this.callback = callback; observer = this; }
        observe(target, options) { this.options = options; }
    }
    const context = vm.createContext({
        document, MutationObserver,
        getComputedStyle: () => ({ visibility: 'visible' }),
        setTimeout: callback => timers.push(callback)
    });
    for (const file of ['trello-dom.js', 'calculator.js', 'observer.js', 'main.js']) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/js', file), 'utf8'), context);
    }
    function element(id, text = '') {
        const node = new Element();
        node.testId = id;
        node.textContent = text;
        return node;
    }
    function list() {
        const node = element('list');
        const title = element('list-name', 'Lista');
        node.append(title);
        body.append(node);
        return node;
    }
    function change() {
        observer.callback();
        while (timers.length) timers.shift()();
    }
    function badge(node) { return node.querySelector('.trello-points-hours')?.textContent || ''; }
    return { context, element, list, change, badge, get observer() { return observer; } };
}

test('sums decimals and handles missing metrics', () => {
    const { context } = setup();
    const result = context.calculatePointsAndHours(['(0.1) A [1.5]', '(0.2) B [2]', 'C']);
    assert.equal(result.totalPoints, 0.3);
    assert.equal(result.totalHours, 3.5);
});

test('accepts comma and dot decimals together', () => {
    const { context } = setup();
    const result = context.calculatePointsAndHours([
        '(0,1) A [1,75]', '(0.2) B [0.25]', '(1,5) C [2]'
    ]);
    assert.equal(result.totalPoints, 1.8);
    assert.equal(result.totalHours, 4);
    assert.equal(context.parseCardMetrics('(1,5) [2,75]').hours, 2.75);
});

test('updates presentation and totals after comma decimal edits', () => {
    const env = setup();
    const column = env.list();
    const card = env.element('card-name', '(1,5) Tarefa [2,75]');
    column.append(card);
    env.change();
    assert.equal(env.badge(column), '🧮 1.5 pts  ⏳ 2.75 h');
    assert.equal(column.querySelector('.trello-card-clean-title').textContent, 'Tarefa');
    card.textContent = '(2,5) Tarefa [1.25]';
    env.change();
    assert.equal(env.badge(column), '🧮 2.5 pts  ⏳ 1.25 h');
});

test('ignores malformed decimal notation', () => {
    const { context } = setup();
    assert.equal(context.parseCardMetrics('(1,2.3) [2,]').hasMetrics, false);
});

test('updates after edits, removal, and moving cards', () => {
    const { element, list, change, badge } = setup();
    const first = list();
    const second = list();
    const card = element('card-name', '(5) Tarefa [1]');
    first.append(card);
    change();
    assert.equal(badge(first), '🧮 5 pts  ⏳ 1 h');
    assert.equal(card.textContent, '(5) Tarefa [1]');
    card.textContent = '(8) Tarefa [2]';
    change();
    assert.equal(badge(first), '🧮 8 pts  ⏳ 2 h');
    assert.equal(first.querySelector('.trello-card-clean-title').textContent, 'Tarefa');
    second.append(card);
    change();
    assert.equal(badge(first), '');
    assert.equal(badge(second), '🧮 8 pts  ⏳ 2 h');
    card.textContent = 'Tarefa';
    change();
    assert.equal(badge(second), '');
    assert.equal(second.querySelector('.trello-card-presentation'), null);
    assert.equal(first.querySelector('.trello-card-presentation'), null);
});

test('excludes hidden cards and observes text and visibility changes', () => {
    const env = setup();
    const column = env.list();
    const card = env.element('card-name', '(3) A');
    column.append(card);
    env.change();
    assert.equal(env.badge(column), '🧮 3 pts');
    card.hidden = true;
    env.change();
    assert.equal(env.badge(column), '');
    card.hidden = false;
    env.change();
    assert.equal(env.badge(column), '🧮 3 pts');
    assert.equal(env.observer.options.characterData, true);
    assert.equal(env.observer.options.attributes, true);
});
