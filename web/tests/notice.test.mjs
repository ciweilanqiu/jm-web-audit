import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { audit, MAX_SOURCE } from '../dist/audit.mjs';

const IDS = ['source', 'sample', 'upload', 'file', 'clear', 'run', 'filter', 'language', 'export', 'notice',
  'score', 'ring', 'checks', 'passed', 'review', 'state', 'state-detail', 'findings', 'findings-list', 'length'];

class El {
  constructor(tag) {
    this.tagName = tag; this.text = ''; this.textWrites = 0; this.className = ''; this.value = ''; this.hidden = false;
    this.disabled = false; this.children = []; this.listeners = {}; this.attrs = {}; this.dataset = {}; this.files = [];
    this.style = { props: {}, setProperty(k, v) { this.props[k] = v; } };
  }
  get textContent() { return this.text; }
  set textContent(v) { this.text = String(v); this.textWrites++; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatch(type, event = {}) { for (const fn of this.listeners[type] || []) fn(event); }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(k, v) { this.attrs[k] = v; }
  focus() { this.focused = true; }
  click() { this.dispatch('click', {}); }
}

const html = '<!doctype html><html lang="en"><head><title>Example</title></head><body><h1>Hi</h1><img src="x"></body></html>';
let appCounter = 0;

async function loadApp() {
  const elements = new Map(IDS.map((id) => [id, new El('div')]));
  elements.get('filter').value = 'all';
  const i18n = ['heading', 'source', 'run', 'results'].map((key) => {
    const el = new El('span'); el.dataset.i18n = key; el.textContent = 'en:' + key; return el;
  });
  globalThis.document = {
    documentElement: { lang: 'en', dir: 'ltr' },
    getElementById(id) { if (!elements.has(id)) throw new Error('unexpected element ' + id); return elements.get(id); },
    querySelectorAll(sel) { return sel === '[data-i18n]' ? i18n : []; },
    createElement(tag) { return new El(tag); },
  };
  await import(`../dist/app.mjs?case=${++appCounter}`);
  return elements;
}

function runAudit(elements, sourceValue) {
  elements.get('source').value = sourceValue;
  elements.get('run').click();
}

test('the notice region is a polite status region and stays text-only', () => {
  const page = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  assert.match(page, /<div id="notice" class="notice" role="status" aria-live="polite"><\/div>/);
  const app = readFileSync(new URL('../dist/app.mjs', import.meta.url), 'utf8');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(app));
});

test('English audit completion announces score, passing and review counts', async () => {
  const elements = await loadApp();
  runAudit(elements, html);
  const result = audit(html);
  const passed = result.checks.length - result.summary.review;
  const message = elements.get('notice').textContent;
  assert.equal(message, `Audit complete. Score ${result.score} out of 100. Passing checks: ${passed}. Checks needing review: ${result.summary.review}.`);
  assert.equal(elements.get('score').textContent, String(result.score));
  assert.equal(elements.get('checks').textContent, String(result.checks.length));
  assert.equal(elements.get('passed').textContent, String(passed));
  assert.equal(elements.get('review').textContent, String(result.summary.review));
});

test('Arabic audit completion uses an equivalent Arabic message', async () => {
  const elements = await loadApp();
  elements.get('language').click();
  assert.equal(document.documentElement.lang, 'ar');
  runAudit(elements, html);
  const result = audit(html);
  const passed = result.checks.length - result.summary.review;
  assert.equal(elements.get('notice').textContent,
    `اكتمل الفحص. النتيجة ${result.score} من 100. الفحوصات الناجحة: ${passed}. الفحوصات التي تحتاج إلى مراجعة: ${result.summary.review}.`);
  assert.ok(!/Audit complete/.test(elements.get('notice').textContent));
});

test('filtering results and changing language do not announce completion again', async () => {
  const elements = await loadApp();
  runAudit(elements, html);
  const summary = elements.get('notice').textContent;
  assert.match(summary, /^Audit complete\./);
  const writes = elements.get('notice').textWrites;
  elements.get('filter').value = 'review';
  elements.get('filter').dispatch('change', {});
  assert.equal(elements.get('notice').textWrites, writes);
  assert.equal(elements.get('notice').textContent, summary);
  elements.get('language').click();
  assert.ok(!/اكتمل الفحص|Audit complete/.test(elements.get('notice').textContent));
  elements.get('language').click();
  assert.ok(!/اكتمل الفحص|Audit complete/.test(elements.get('notice').textContent));
});

test('typing after an audit replaces the summary with the changed-source notice', async () => {
  const elements = await loadApp();
  runAudit(elements, html);
  assert.match(elements.get('notice').textContent, /^Audit complete\./);
  elements.get('source').value = html + '<p>more</p>';
  elements.get('source').dispatch('input', {});
  assert.equal(elements.get('notice').textContent, 'Source changed. Run again to refresh results.');
  assert.equal(elements.get('score').textContent, '—');
});

test('existing notices are preserved and switching language does not announce completion', async () => {
  const elements = await loadApp();
  runAudit(elements, '   ');
  assert.equal(elements.get('notice').textContent, 'Paste or upload HTML first.');
  elements.get('source').value = 'x'.repeat(MAX_SOURCE + 1);
  elements.get('run').click();
  assert.equal(elements.get('notice').textContent, 'Source exceeds the size limit.');
  elements.get('sample').click();
  assert.equal(elements.get('notice').textContent, 'Example markup loaded.');
  elements.get('file').files = [{ size: 20, text: async () => html }];
  elements.get('file').dispatch('change', {});
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(elements.get('notice').textContent, 'File loaded.');
  assert.equal(elements.get('source').value, html);
  elements.get('language').click();
  assert.equal(elements.get('notice').textContent, 'تم تحميل الملف.');
  assert.ok(!/اكتمل الفحص|Audit complete/.test(elements.get('notice').textContent));
  elements.get('clear').click();
  assert.equal(elements.get('notice').textContent, '');
  assert.equal(elements.get('source').value, '');
});

test('empty input notice in Arabic keeps its original translation', async () => {
  const elements = await loadApp();
  elements.get('language').click();
  runAudit(elements, '');
  assert.equal(elements.get('notice').textContent, 'الصق أو افتح ملف HTML أولاً.');
});
