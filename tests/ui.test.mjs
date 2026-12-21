import { test, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { openPage, closeBrowser, pageUrl } from './helpers.mjs';

after(closeBrowser);

const traces = (page) => page.evaluate(() => document.getElementById('plot').data.map((t) => ({
  meta: t.meta, name: t.name, x: Array.from(t.x), y: Array.from(t.y),
})));
const metas = async (page) => (await traces(page)).map((t) => t.meta);
const yRange = (page) => page.evaluate(() => document.getElementById('plot')._fullLayout.yaxis.range.slice());
const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const typeExpr = async (page, s) => { await page.fill('#expr', s); await settle(page); };
const setSlider = async (page, p, v) => {
  await page.evaluate(([p, v]) => {
    const s = document.getElementById('slider-' + p);
    s.value = String(v);
    s.dispatchEvent(new Event('input', { bubbles: true }));
  }, [p, v]);
  await settle(page);
};

describe('saisie, aperçu, tracé', () => {
  test('une expression valide est tracée et ses paramètres sont cliquables dans l’aperçu', async () => {
    const page = await openPage();
    await typeExpr(page, 'a*exp(-b*x) + c*x**2');
    assert.deepEqual(await metas(page), ['curve']);
    const params = await page.$$eval('#preview button.param', (bs) => bs.map((b) => b.dataset.param));
    assert.deepEqual(params, ['a', 'b', 'c']);
    assert.equal(await page.locator('#preview sup').count() >= 2, true);
    assert.equal(await page.inputValue('#value-a'), '1');
    assert.deepEqual(page.errors, []);
  });

  test('une saisie invalide affiche l’erreur et garde le dernier tracé valide', async () => {
    const page = await openPage();
    await typeExpr(page, 'x**2');
    const before = await traces(page);
    await typeExpr(page, 'x^2');
    assert.match(await page.textContent('#error'), /Utilisez \*\* pour la puissance/);
    assert.equal(await page.getAttribute('#expr', 'class'), 'invalid');
    assert.deepEqual(await traces(page), before);
    await typeExpr(page, 'x**3');
    assert.equal(await page.textContent('#error'), '');
  });
});

describe('étude d’un paramètre', () => {
  test('clic sur un paramètre → curseur ; seule la courbe vivante est tracée (pas de référence automatique)', async () => {
    const page = await openPage();
    await typeExpr(page, 'a*sin(b*x)');
    assert.equal(await page.locator('#slider-b').count(), 0);
    await page.click('#preview button.param[data-param="b"]');
    assert.equal(await page.locator('#slider-b').count(), 1);
    assert.equal(await page.getAttribute('#slider-b', 'min'), '-10');
    assert.equal(await page.getAttribute('#slider-b', 'max'), '10');
    assert.equal(await page.getAttribute('#slider-b', 'step'), '0.1');
    assert.equal(await page.locator('#preview button.param.studied').textContent(), 'b');
    const range0 = await yRange(page);
    const y0 = (await traces(page))[0].y;
    await setSlider(page, 'b', 2.5);
    const t = await traces(page);
    assert.deepEqual(t.map((x) => x.meta), ['live']);
    assert.notDeepEqual(t[0].y, y0);
    assert.match(t[0].name, /b = 2,5/);
    assert.deepEqual(await yRange(page), range0);
    assert.deepEqual(await page.$$eval('#curves li', (lis) => lis.map((l) => l.dataset.key)), ['live']);
  });

  test('un paramètre fixe met à jour la courbe vivante', async () => {
    const page = await openPage();
    await typeExpr(page, 'a*x + b');
    await page.click('#preview button.param[data-param="b"]');
    await setSlider(page, 'b', 3);
    await page.fill('#value-a', '2');
    await settle(page);
    const live = (await traces(page)).find((x) => x.meta === 'live');
    assert.ok(Math.abs(live.y[0] - (2 * live.x[0] + 3)) < 1e-9);
  });

  test('champs de fenêtre et bouton Ajuster', async () => {
    const page = await openPage();
    await typeExpr(page, 'x');
    await page.fill('#xmin', '0'); await page.press('#xmin', 'Tab');
    await page.fill('#xmax', '5'); await page.press('#xmax', 'Tab');
    await settle(page);
    const xr = await page.evaluate(() => document.getElementById('plot')._fullLayout.xaxis.range.slice());
    assert.deepEqual(xr, [0, 5]);
    await page.click('#fit');
    await settle(page);
    const [y0, y1] = await yRange(page);
    assert.ok(Math.abs(y0 - -0.5) < 1e-9 && Math.abs(y1 - 5.5) < 1e-9, `${y0} ${y1}`);
  });
});

describe('instantanés', () => {
  test('Figer jusqu’à 8, suppression, Tout effacer', async () => {
    const page = await openPage();
    await typeExpr(page, 'a*x');
    await page.click('#preview button.param[data-param="a"]');
    for (let i = 0; i < 8; i++) { await setSlider(page, 'a', i / 2); await page.click('#freeze'); }
    assert.equal(await page.isDisabled('#freeze'), true);
    assert.equal(await page.locator('#curves li.snap').count(), 8);
    assert.equal((await metas(page)).filter((m) => m === 'snap').length, 8);
    assert.match(await page.locator('#curves li.snap .label').nth(1).textContent(), /a = 0,5/);
    await page.locator('#curves li.snap button.remove').first().click();
    await settle(page);
    assert.equal(await page.locator('#curves li.snap').count(), 7);
    assert.equal(await page.isDisabled('#freeze'), false);
    await page.click('#clear-snaps');
    await settle(page);
    assert.equal(await page.locator('#curves li.snap').count(), 0);
    assert.equal((await metas(page)).includes('snap'), false);
  });

  test('un instantané reste figé quand on change de paramètre, de valeur fixe ou d’équation', async () => {
    const page = await openPage();
    await typeExpr(page, 'a*x + b');
    await page.click('#preview button.param[data-param="a"]');
    await setSlider(page, 'a', 2);
    await page.click('#freeze');
    const snapY = async () => (await traces(page)).find((t) => t.meta === 'snap').y;
    const y0 = await snapY();
    await page.click('#preview button.param[data-param="b"]');
    await setSlider(page, 'b', 5);
    await page.fill('#value-a', '-3');
    await settle(page);
    assert.deepEqual(await snapY(), y0);
    await typeExpr(page, 'a*x**2');
    assert.deepEqual(await snapY(), y0);
    assert.equal(await page.locator('#curves li.snap .eq').textContent(), 'y = a*x + b');
    assert.equal(await page.locator('#curves li.snap .vals').textContent(), 'a = 2');
    assert.equal(await page.locator('#curves li.live .eq').textContent(), 'y = a*x**2');
  });

  test('couleur et type de trait modifiables, conservés dans l’URL', async () => {
    const page = await openPage();
    await typeExpr(page, 'a*x');
    await page.click('#preview button.param[data-param="a"]');
    await page.click('#freeze');
    await page.locator('#curves li.live input[type=color]').fill('#00aa44');
    await page.locator('#curves li.live select').selectOption('dot');
    await page.locator('#curves li.snap select').selectOption('dashdot');
    await settle(page);
    const line = (meta) => page.evaluate((m) => document.getElementById('plot').data.find((t) => t.meta === m).line, meta);
    assert.equal((await line('live')).color, '#00aa44');
    assert.equal((await line('live')).dash, 'dot');
    assert.equal((await line('snap')).dash, 'dashdot');
    await page.waitForFunction(() => location.hash.includes('dashdot') && location.hash.includes('00aa44'));
    const page2 = await openPage(await page.evaluate(() => location.hash));
    assert.equal((await page2.evaluate(() => document.getElementById('plot').data.find((t) => t.meta === 'live').line.color)), '#00aa44');
    assert.equal(await page2.locator('#curves li.live select').inputValue(), 'dot');
  });
});

/** Coordonnées écran d'un point (x, y) du graphe. */
const toScreen = async (page, x, y) => {
  const box = await page.locator('#plot .nsewdrag').first().boundingBox();
  const [x0, x1] = await page.evaluate(() => document.getElementById('plot')._fullLayout.xaxis.range.slice());
  const [y0, y1] = await yRange(page);
  return { px: box.x + ((x - x0) / (x1 - x0)) * box.width, py: box.y + ((y1 - y) / (y1 - y0)) * box.height };
};
const shapes = (page) => page.evaluate(() => (document.getElementById('plot').layout.shapes || []).map((s) => ({
  xref: s.xref, yref: s.yref, x0: s.x0, y0: s.y0, color: s.line.color, dash: s.line.dash })));

describe('droites et points épinglés', () => {
  test('clic hors courbe → droite verticale qui suit la souris, re-clic → horizontale, double-clic → figée et éditable', async () => {
    const page = await openPage();
    await typeExpr(page, '0*x + 100'); // courbe hors de la zone cliquée
    await page.fill('#ymin', '-10'); await page.press('#ymin', 'Tab');
    await page.fill('#ymax', '10'); await page.press('#ymax', 'Tab');
    await settle(page);
    let p = await toScreen(page, 2, 3);
    await page.mouse.move(p.px, p.py);
    await page.mouse.click(p.px, p.py);
    await page.waitForTimeout(400);
    let sh = await shapes(page);
    assert.equal(sh.length, 1); assert.equal(sh[0].yref, 'paper'); assert.ok(Math.abs(sh[0].x0 - 2) < 0.1);
    p = await toScreen(page, -4, 3);
    await page.mouse.move(p.px, p.py, { steps: 5 });
    await settle(page);
    sh = await shapes(page);
    assert.ok(Math.abs(sh[0].x0 - -4) < 0.1, 'la droite suit la souris');
    await page.mouse.click(p.px, p.py);
    await page.waitForTimeout(400);
    sh = await shapes(page);
    assert.equal(sh[0].xref, 'paper'); assert.ok(Math.abs(sh[0].y0 - 3) < 0.1, 'horizontale');
    p = await toScreen(page, -4, 5);
    await page.mouse.move(p.px, p.py, { steps: 5 });
    await page.mouse.dblclick(p.px, p.py);
    await page.waitForTimeout(400);
    assert.equal(await page.locator('#lines li').count(), 1);
    assert.match(await page.inputValue('#lines li .line-eq'), /^y = 5(,0\d*)?|^y = 4,9/);
    // Édition : équation et couleur.
    await page.fill('#lines li .line-eq', 'x = 1,5');
    await page.locator('#lines li input[type=color]').fill('#ff0000');
    await settle(page);
    sh = await shapes(page);
    assert.equal(sh.length, 1);
    assert.deepEqual([sh[0].yref, sh[0].x0, sh[0].color], ['paper', 1.5, '#ff0000']);
    await page.fill('#lines li .line-eq', 'z = 2');
    assert.equal(await page.getAttribute('#lines li .line-eq', 'class'), 'line-eq invalid');
    await page.locator('#lines li button.remove').click();
    await settle(page);
    assert.equal((await shapes(page)).length, 0);
  });

  test('Échap annule la droite en cours', async () => {
    const page = await openPage();
    await typeExpr(page, '0*x + 100');
    await page.fill('#ymin', '-10'); await page.press('#ymin', 'Tab');
    await page.fill('#ymax', '10'); await page.press('#ymax', 'Tab');
    const p = await toScreen(page, 0, 0);
    await page.mouse.click(p.px, p.py);
    await page.waitForTimeout(400);
    assert.equal((await shapes(page)).length, 1);
    await page.keyboard.press('Escape');
    await settle(page);
    assert.equal((await shapes(page)).length, 0);
  });

  test('clic sur une courbe → point épinglé avec étiquette reliée, supprimable', async () => {
    const page = await openPage();
    await typeExpr(page, 'a*x');
    await page.click('#preview button.param[data-param="a"]');
    await setSlider(page, 'a', 0.5);
    const p = await toScreen(page, 4, 2);
    await page.mouse.click(p.px, p.py);
    await page.waitForTimeout(400);
    const ann = await page.evaluate(() => document.getElementById('plot').layout.annotations.map((a) => ({ x: a.x, y: a.y, text: a.text, showarrow: a.showarrow })));
    assert.equal(ann.length, 1);
    assert.ok(Math.abs(ann[0].x - 4) < 0.1 && Math.abs(ann[0].y - ann[0].x * 0.5) < 1e-9);
    assert.equal(ann[0].showarrow, true);
    assert.match(ann[0].text, /^y = a\*x \(a = 0,5\)<br>x = .*<br>y = /);
    assert.equal((await shapes(page)).length, 0, 'pas de droite créée');
    assert.equal(await page.locator('#pins li').count(), 1);
    // Figé : bouger le curseur ne change pas le point épinglé.
    await setSlider(page, 'a', 2);
    const ann2 = await page.evaluate(() => document.getElementById('plot').layout.annotations[0].y);
    assert.equal(ann2, ann[0].y);
    await page.locator('#pins li button.remove').click();
    await settle(page);
    assert.equal(await page.evaluate(() => document.getElementById('plot').layout.annotations.length), 0);
    assert.equal((await metas(page)).includes('pins'), false);
  });
});

describe('échantillonnage', () => {
  test('le nombre de points règle les courbes, le CSV, et est gardé dans l’URL', async () => {
    const page = await openPage();
    await typeExpr(page, 'x');
    assert.equal(await page.inputValue('#n-input'), '1000');
    await page.fill('#n-input', '250'); await page.press('#n-input', 'Tab');
    await settle(page);
    assert.equal((await traces(page))[0].x.length, 250);
    assert.equal(await page.textContent('#n-step'), '0,0803213');
    await page.fill('#n-input', '5'); await page.press('#n-input', 'Tab');
    assert.equal(await page.inputValue('#n-input'), '250', 'valeur hors bornes refusée');
    await page.waitForFunction(() => location.hash.includes('%22n%22%3A250'));
    const page2 = await openPage(await page.evaluate(() => location.hash));
    assert.equal((await traces(page2))[0].x.length, 250);
  });
});

describe('onglets cartésien / polaire / 3D', () => {
  test('chaque onglet a son équation ; les paramètres sont partagés', async () => {
    const page = await openPage();
    await typeExpr(page, 'a*x + b');
    await page.fill('#value-a', '3');
    await settle(page);
    await page.click('#tab-polar');
    await settle(page);
    assert.equal(await page.getAttribute('#tab-polar', 'aria-selected'), 'true');
    assert.equal(await page.textContent('#eq-lhs'), 'r');
    assert.equal(await page.inputValue('#expr'), 'a*cos(b*theta)');
    assert.equal(await page.inputValue('#value-a'), '3', 'a partagé');
    assert.equal(await page.isVisible('#lines'), false, 'droites : cartésien seulement');
    await page.click('#tab-surf');
    await settle(page);
    assert.equal(await page.textContent('#eq-lhs'), 'z');
    assert.equal(await page.inputValue('#expr'), 'a*sin(x)*cos(b*y)');
    await page.click('#tab-cart');
    await settle(page);
    assert.equal(await page.inputValue('#expr'), 'a*x + b');
    assert.equal((await traces(page))[0].y[0], 3 * -10 + 1);
    assert.deepEqual(page.errors, []);
  });

  test('polaire : r = f(θ), r < 0 tracé à l’opposé, curseur et figées propres à l’onglet', async () => {
    const page = await openPage();
    await page.click('#tab-polar');
    await typeExpr(page, 'a*cos(theta) - b');
    await page.click('#preview button.param[data-param="b"]');
    await setSlider(page, 'b', 2);
    const t = await page.evaluate(() => document.getElementById('plot').data.map((d) => ({ type: d.type, meta: d.meta, r: Array.from(d.r), theta: Array.from(d.theta) })));
    assert.equal(t[0].type, 'scatterpolar');
    assert.equal(t[0].meta, 'live');
    // θ = 0 : r = 1 - 2 = -1 → tracé avec r = 1 à θ = π.
    assert.ok(Math.abs(t[0].r[0] - 1) < 1e-12);
    assert.ok(Math.abs(t[0].theta[0] - Math.PI) < 1e-12);
    await page.click('#freeze');
    assert.equal(await page.locator('#curves li.snap').count(), 1);
    assert.match(await page.locator('#curves li.snap .eq').textContent(), /^r = a\*cos\(theta\) - b$/);
    await page.click('#tab-cart');
    await settle(page);
    assert.equal(await page.locator('#curves li.snap').count(), 0, 'figées propres au polaire');
  });

  test('polaire : θ min/max acceptent une expression', async () => {
    const page = await openPage();
    await page.click('#tab-polar');
    await page.fill('#tmax', '4*pi'); await page.press('#tmax', 'Tab');
    await settle(page);
    const theta = await page.evaluate(() => Array.from(document.getElementById('plot').data[0].customdata).map((c) => c[0]));
    assert.ok(Math.abs(theta[theta.length - 1] - 4 * Math.PI) < 1e-9);
    await page.fill('#tmax', 'nope'); await page.press('#tmax', 'Tab');
    assert.match(await page.getAttribute('#tmax', 'class'), /invalid/);
  });

  test('3D : surface z = f(x, y), grille réglable, figée en surface transparente, état dans l’URL', async () => {
    const page = await openPage();
    await page.click('#tab-surf');
    await typeExpr(page, 'a*x + y');
    let d = await page.evaluate(() => document.getElementById('plot').data.map((t) => ({ type: t.type, nz: t.z.length, nx: t.z[0].length, z00: t.z[0][0], opacity: t.opacity })));
    assert.equal(d[0].type, 'surface');
    assert.deepEqual([d[0].nz, d[0].nx], [60, 60]);
    assert.equal(d[0].z00, 1 * -5 + -5);
    await page.fill('#n-input', '25'); await page.press('#n-input', 'Tab');
    await settle(page);
    await page.click('#preview button.param[data-param="a"]');
    await setSlider(page, 'a', 2);
    await page.click('#freeze');
    d = await page.evaluate(() => document.getElementById('plot').data.map((t) => ({ meta: t.meta, nz: t.z.length, opacity: t.opacity })));
    assert.deepEqual(d.map((x) => [x.meta, x.nz]), [['live', 25], ['snap', 25]]);
    assert.equal(d[1].opacity, 0.55);
    await page.click('#export-toggle');
    assert.equal(await page.isVisible('#export-png'), true);
    assert.equal(await page.isVisible('#export-csv'), false, 'pas de CSV en 3D');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => location.hash.includes('%22mode%22%3A%22surf%22') && location.hash.includes('%22grid%22%3A25'));
    const page2 = await openPage(await page.evaluate(() => location.hash));
    assert.equal(await page2.getAttribute('#tab-surf', 'aria-selected'), 'true');
    assert.equal(await page2.inputValue('#expr'), 'a*x + y');
    assert.equal(await page2.locator('#curves li.snap').count(), 1);
    assert.deepEqual(page2.errors, []);
  });
});

describe('thème', () => {
  test('le bouton bascule clair/sombre, recolore le graphe et le choix est mémorisé', async () => {
    const page = await openPage();
    const bg = () => page.evaluate(() => document.getElementById('plot')._fullLayout.paper_bgcolor);
    const before = await page.evaluate(() => document.documentElement.dataset.theme || 'système');
    await page.click('#theme-toggle');
    await settle(page);
    const t1 = await page.evaluate(() => document.documentElement.dataset.theme);
    assert.notEqual(t1, before);
    const dark = t1 === 'dark';
    assert.equal(await bg(), dark ? '#1b1f27' : '#ffffff');
    assert.match(await page.textContent('#theme-toggle'), dark ? /clair/ : /sombre/);
    await page.reload();
    await page.waitForFunction(() => window.PlotTwist?.ready);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), t1);
    assert.deepEqual(page.errors, []);
  });
});

describe('survol, points, exports', () => {
  test('lecture au survol avec écart vivante − figée', async () => {
    const page = await openPage();
    await typeExpr(page, 'a*x');
    await page.click('#preview button.param[data-param="a"]');
    await page.click('#freeze');
    await setSlider(page, 'a', 2);
    const box = await page.locator('#plot .nsewdrag').first().boundingBox();
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2);
    const txt = await page.textContent('#readout');
    assert.match(txt, /vivante/);
    assert.match(txt, /a = 1 : /);
    assert.doesNotMatch(txt, /référence/);
    const x = parseFloat(txt.match(/x = (\S+)/)[1].replace(',', '.'));
    const ecart = parseFloat(txt.match(/écart vivante − figée : ([^)\s]+)/)[1].replace(',', '.'));
    assert.ok(Math.abs(ecart - x) < 1e-3 * Math.max(1, Math.abs(x)), `${x} ${ecart}`);
  });

  test('points remarquables à la demande, recalculés au curseur', async () => {
    const page = await openPage();
    await typeExpr(page, 'x**2 - a');
    await page.click('#preview button.param[data-param="a"]');
    await page.click('#freeze'); // figée : x**2 - 1
    await page.check('#chk-zeros'); await page.check('#chk-extrema'); await page.check('#chk-inter');
    await settle(page);
    await setSlider(page, 'a', 4);
    const t = await traces(page);
    const zeros = t.find((x) => x.meta === 'zeros');
    assert.deepEqual(zeros.x.map((v) => Math.round(v * 1e6) / 1e6), [-2, 2]);
    const ext = t.find((x) => x.meta === 'extrema');
    assert.equal(ext.x.length, 1); assert.ok(Math.abs(ext.x[0]) < 1e-6);
    assert.deepEqual(t.find((x) => x.meta === 'inter').x, []); // paraboles décalées : pas d'intersection
    // Vivante 2*x contre la parabole figée x**2 - 1 : 2x = x² - 1 ⇔ x = 1 ± √2.
    await typeExpr(page, '2*x - a');
    await setSlider(page, 'a', 0);
    const inter = (await traces(page)).find((x) => x.meta === 'inter').x.map((v) => Math.round(v * 1e6) / 1e6);
    assert.deepEqual(inter, [Math.round((1 - Math.SQRT2) * 1e6) / 1e6, Math.round((1 + Math.SQRT2) * 1e6) / 1e6]);
    await page.uncheck('#chk-zeros');
    await settle(page);
    assert.equal((await metas(page)).includes('zeros'), false);
  });

  test('export CSV téléchargé au format Excel FR', async () => {
    const page = await openPage();
    await typeExpr(page, 'a*x');
    await page.click('#preview button.param[data-param="a"]');
    await setSlider(page, 'a', 2.5);
    await page.click('#freeze');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export-toggle').then(() => page.click('#export-csv'))]);
    assert.equal(dl.suggestedFilename(), 'plot-twist.csv');
    const csv = (await readFile(await dl.path(), 'utf8')).replace(/^﻿/, '');
    const lines = csv.trim().split('\r\n');
    assert.equal(lines[0], '# y = a*x');
    assert.equal(lines[1], 'x;vivante;a = 2,5');
    assert.equal(lines[2], '-10;-25;-25');
    assert.equal(lines.length, 2 + 1000);
  });

  test('export PNG déclenche un téléchargement', async () => {
    const page = await openPage();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export-toggle').then(() => page.click('#export-png'))]);
    assert.match(dl.suggestedFilename(), /^plot-twist\.png$/);
  });
});

describe('URL et aide-mémoire', () => {
  test('rechargement avec le hash → même équation, paramètre, valeur, instantanés', async () => {
    const page = await openPage();
    await typeExpr(page, 'a*sin(b*x)');
    await page.click('#preview button.param[data-param="b"]');
    await setSlider(page, 'b', 1.7);
    await page.click('#freeze');
    await page.check('#chk-zeros');
    await page.waitForFunction(() => location.hash.includes('1.7') && location.hash.includes('zeros%22%3Atrue'));
    const hash = await page.evaluate(() => location.hash);
    const page2 = await openPage(hash);
    assert.equal(await page2.inputValue('#expr'), 'a*sin(b*x)');
    assert.equal(await page2.inputValue('#slider-b'), '1.7');
    assert.equal(await page2.isChecked('#chk-zeros'), true);
    assert.deepEqual(await metas(page2), ['live', 'snap', 'zeros']);
    assert.deepEqual(await yRange(page2), await yRange(page));
    assert.deepEqual(page2.errors, []);
  });

  test('hash invalide → état par défaut sans erreur', async () => {
    const page = await openPage('#s=%7Bnope');
    assert.equal(await page.inputValue('#expr'), 'a*sin(b*x + c)');
    assert.deepEqual(page.errors, []);
  });

  test('exemple cliquable de l’aide → champ rempli, paramètres par défaut', async () => {
    const page = await openPage();
    await page.click('#help-open');
    await page.click('button.example[data-expr="a*exp(-b*x)"]');
    await settle(page);
    assert.equal(await page.inputValue('#expr'), 'a*exp(-b*x)');
    assert.deepEqual(await page.$$eval('#preview button.param', (bs) => bs.map((b) => b.dataset.param)), ['a', 'b']);
    assert.equal(await page.inputValue('#value-b'), '1');
  });
});

describe('plein écran', () => {
  test('le graphe couvre la page, le curseur du bas pilote la courbe, ✕, Échap ou F en sort', async () => {
    const page = await openPage();
    await page.click('#preview button.param[data-param="b"]');
    await page.click('#fs-toggle');
    await page.waitForFunction(() => document.body.classList.contains('fs'));
    const box = await page.evaluate(() => {
      const r = document.querySelector('.plot-wrap').getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight };
    });
    assert.equal(box.w, box.vw);
    assert.equal(box.h, box.vh);
    assert.equal(await page.isVisible('#fs-bar'), true);
    assert.equal(await page.textContent('#fs-label'), 'b');
    await page.evaluate(() => {
      const r = document.getElementById('fs-range');
      r.value = '3';
      r.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle(page);
    assert.equal(await page.inputValue('#value-b'), '3');
    assert.equal(await page.textContent('#fs-value'), '3');
    await page.click('#fs-freeze');
    assert.deepEqual(await metas(page), ['live', 'snap']);
    await page.click('#fs-exit');
    await page.waitForFunction(() => !document.body.classList.contains('fs'));
    assert.equal(await page.isVisible('#fs-exit'), false);
    await page.click('#fs-toggle');
    await page.waitForFunction(() => document.body.classList.contains('fs'));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.body.classList.contains('fs'));
    await page.keyboard.press('f');
    await page.waitForFunction(() => document.body.classList.contains('fs'));
    await page.keyboard.press('f');
    await page.waitForFunction(() => !document.body.classList.contains('fs'));
    await page.focus('#expr');
    await page.keyboard.press('f');
    assert.equal(await page.evaluate(() => document.body.classList.contains('fs')), false, 'F dans un champ : pas de bascule');
    assert.deepEqual(page.errors, []);
  });

  test('sans paramètre étudié, pas de barre de curseur', async () => {
    const page = await openPage();
    await page.click('#fs-toggle');
    await page.waitForFunction(() => document.body.classList.contains('fs'));
    assert.equal(await page.isVisible('#fs-bar'), false);
  });
});
