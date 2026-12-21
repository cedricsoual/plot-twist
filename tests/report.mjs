// Convertit test-results/junit.xml (reporter junit de node --test) en test-results/report.html.
import { readFileSync, writeFileSync } from 'node:fs';

const xml = readFileSync('test-results/junit.xml', 'utf8');
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const unxml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const attr = (tag, name) => { const m = new RegExp(`${name}="([^"]*)"`).exec(tag); return m ? unxml(m[1]) : ''; };

const suites = [];
const suiteRe = /<testsuite\b([^>]*)>([\s\S]*?)<\/testsuite>/g;
let m;
while ((m = suiteRe.exec(xml))) {
  const cases = [];
  const caseRe = /<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g;
  let c;
  while ((c = caseRe.exec(m[2]))) {
    const failure = c[2] && /<failure\b[^>]*>([\s\S]*?)<\/failure>/.exec(c[2]);
    const skipped = c[2] && /<skipped/.test(c[2]);
    cases.push({ name: attr(c[1], 'name'), time: Number(attr(c[1], 'time')), status: failure ? 'fail' : skipped ? 'skip' : 'pass', detail: failure ? unxml(failure[1]) : '' });
  }
  suites.push({ name: attr(m[1], 'name'), cases });
}
// Tests hors describe (ex. smoke) : testcase directement sous <testsuites>.
const loose = xml.replace(suiteRe, '');
const looseCases = [...loose.matchAll(/<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)].map((c) => {
  const failure = c[2] && /<failure\b[^>]*>([\s\S]*?)<\/failure>/.exec(c[2]);
  return { name: attr(c[1], 'name'), time: Number(attr(c[1], 'time')), status: failure ? 'fail' : 'pass', detail: failure ? unxml(failure[1]) : '' };
});
if (looseCases.length) suites.unshift({ name: 'Divers', cases: looseCases });

const all = suites.flatMap((s) => s.cases);
const count = (st) => all.filter((c) => c.status === st).length;
const total = all.reduce((a, c) => a + c.time, 0);
const ok = count('fail') === 0;

const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Rapport de tests</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
:root{--bg:#f6f7f9;--panel:#fff;--text:#1d2330;--muted:#6b7385;--border:#d9dde5;--pass:#1e8e3e;--fail:#c0392b;--skip:#b7791f}
body{margin:0;font:14px/1.5 system-ui,sans-serif;background:var(--bg);color:var(--text)}
.wrap{max-width:900px;margin:0 auto;padding:24px 16px}
h1{font-size:20px;margin:0 0 4px}.sub{color:var(--muted);margin-bottom:16px}
.summary{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:18px}
.tile{background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:10px 14px;min-width:110px}
.tile b{display:block;font-size:22px}.tile.pass b{color:var(--pass)}.tile.fail b{color:var(--fail)}
.suite{background:var(--panel);border:1px solid var(--border);border-radius:8px;margin-bottom:12px;overflow:hidden}
.suite h2{font-size:14px;margin:0;padding:8px 12px;border-bottom:1px solid var(--border);background:#fafbfc}
.case{display:flex;gap:8px;padding:6px 12px;border-bottom:1px solid #eef0f3;align-items:baseline}
.case:last-child{border-bottom:0}.case .t{margin-left:auto;color:var(--muted);font:12px ui-monospace,monospace}
.dot{font-weight:700}.pass .dot{color:var(--pass)}.fail .dot{color:var(--fail)}.skip .dot{color:var(--skip)}
pre{margin:0 12px 8px 30px;padding:8px;background:#fff5f4;border:1px solid #f3c7c1;border-radius:6px;white-space:pre-wrap;font-size:12px}
</style></head><body><div class="wrap">
<h1>${ok ? '✅' : '❌'} Rapport de tests — Plot Twist</h1>
<div class="sub">${esc(new Date().toLocaleString('fr-FR'))} · ${process.env.HEADED ? 'navigateur visible' : 'headless'}</div>
<div class="summary">
<div class="tile"><b>${all.length}</b>tests</div>
<div class="tile pass"><b>${count('pass')}</b>réussis</div>
<div class="tile fail"><b>${count('fail')}</b>échoués</div>
<div class="tile"><b>${total.toFixed(1)} s</b>durée</div>
</div>
${suites.map((s) => `<div class="suite"><h2>${esc(s.name)}</h2>${s.cases.map((c) => `<div class="case ${c.status}"><span class="dot">${c.status === 'pass' ? '✓' : c.status === 'fail' ? '✗' : '–'}</span><span>${esc(c.name)}</span><span class="t">${(c.time * 1000).toFixed(0)} ms</span></div>${c.detail ? `<pre>${esc(c.detail)}</pre>` : ''}`).join('')}</div>`).join('')}
</div></body></html>`;
writeFileSync('test-results/report.html', html);
console.log(`Rapport : test-results/report.html (${count('pass')}/${all.length} réussis)`);
