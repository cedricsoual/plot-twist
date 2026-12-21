import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, closeBrowser } from './helpers.mjs';

let page;
before(async () => { page = await openPage(); });
after(closeBrowser);

/** Évalue une fonction dans la page avec window.PlotTwist en premier argument. */
const run = (fn, ...args) => page.evaluate(([src, a]) => new Function('C', 'args', `return (${src})(C, ...args)`)(window.PlotTwist, a), [fn.toString(), args]);
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

describe('parse', () => {
  test('détecte les paramètres dans l’ordre, sans doublon, hors x/fonctions/constantes', async () => {
    const r = await run((C) => C.parse('a*exp(-b*x) + c*x**2 + a + pi + e + omega + k1'));
    assert.equal(r.ok, true);
    assert.deepEqual(r.params, ['a', 'b', 'c', 'omega', 'k1']);
  });

  test('précédences Python : -x**2, puissance associative à droite, 2**-1', async () => {
    const v = await run((C) => {
      const ev = (s, x = 0) => C.compile(C.parse(s).ast)(x, {});
      return [ev('-x**2', 3), ev('2**3**2'), ev('2**-1'), ev('1 + 2*3 - 4/2'), ev('-7 % 3'), ev('(1+2)*3')];
    });
    assert.deepEqual(v, [-9, 512, 0.5, 5, 2, 9]);
  });

  test('préfixes np. et math. acceptés', async () => {
    const v = await run((C) => C.compile(C.parse('np.exp(x) + math.pi*0 + np.sqrt(4)').ast)(0, {}));
    assert.equal(v, 3);
  });

  test('erreurs en français', async () => {
    const errs = await run((C) => ['x^2', '2x', 'foo(x)', 'a(x+1)', '(x+1', 'x+1)', 'sin', 'x +', '', 'x $ 2', 'log(x, 2)']
      .map((s) => C.parse(s)));
    for (const e of errs) assert.equal(e.ok, false);
    assert.match(errs[0].error, /Utilisez \*\* pour la puissance/);
    assert.match(errs[1].error, /Multiplication implicite/);
    assert.match(errs[2].error, /Fonction inconnue : foo/);
    assert.match(errs[3].error, /a\*\(/);
    assert.match(errs[4].error, /Parenthèse fermante manquante/);
    assert.match(errs[5].error, /Parenthèse fermante en trop/);
    assert.match(errs[6].error, /sin est une fonction/);
    assert.equal(errs[0].position, 1);
  });
});

describe('variables par mode', () => {
  test('polaire : theta et θ sont la variable ; x devient un paramètre', async () => {
    const r = await run((C) => {
      const p = C.parse('a*cos(b*theta) + θ', ['theta|θ']);
      const q = C.parse('x*theta', ['theta|θ']);
      return { params: p.params, v: C.compile(p.ast)(Math.PI, { a: 2, b: 1 }), qparams: q.params };
    });
    assert.deepEqual(r.params, ['a', 'b']);
    assert.ok(Math.abs(r.v - (-2 + Math.PI)) < 1e-12);
    assert.deepEqual(r.qparams, ['x']);
  });

  test('3D : x et y sont les variables (y en 3e argument)', async () => {
    const r = await run((C) => {
      const p = C.parse('a*x + y**2', ['x', 'y']);
      return { params: p.params, v: C.compile(p.ast)(2, { a: 3 }, 4), cart: C.parse('y*x').params };
    });
    assert.deepEqual(r.params, ['a']);
    assert.equal(r.v, 22);
    assert.deepEqual(r.cart, ['y'], 'en cartésien, y reste un paramètre');
  });

  test('CSV avec noms de variable', async () => {
    const csv = await run((C) => C.toCsv({ xs: [0], series: [{ name: 'r', ys: [1.5] }] }, 'a*theta', { xName: 'θ', lhs: 'r' }));
    assert.equal(csv, '# r = a*theta\r\nθ;r\r\n0;1,5\r\n');
  });
});

describe('compile & sample', () => {
  test('NaN hors domaine, null dans l’échantillon', async () => {
    const r = await run((C) => {
      const f = C.compile(C.parse('log(x)').ast);
      const s = C.sample(f, {}, -1, 1, 3);
      return { nan: Number.isNaN(f(-1, {})), ys: s.ys, sq: Number.isNaN(C.compile(C.parse('sqrt(x)').ast)(-1)) };
    });
    assert.equal(r.nan, true);
    assert.equal(r.sq, true);
    assert.deepEqual(r.ys, [null, null, 0]);
  });

  test('paramètres pris dans paramValues', async () => {
    const v = await run((C) => C.compile(C.parse('a*x + b').ast)(2, { a: 3, b: 1 }));
    assert.equal(v, 7);
  });

  test('1/x et tan coupés à l’asymptote, x**3 et 1000*x non coupés', async () => {
    const r = await run((C) => {
      const cut = (s, xmin, xmax, span) => {
        const f = C.compile(C.parse(s).ast);
        const { ys } = C.sample(f, {}, xmin, xmax, 1000, span);
        let jumps = 0, nulls = 0;
        for (let i = 0; i < ys.length - 1; i++) {
          if (ys[i] === null) { nulls++; continue; }
          if (ys[i + 1] !== null && ys[i] * ys[i + 1] < 0 && Math.abs(ys[i + 1] - ys[i]) > span) jumps++;
        }
        return { jumps, nulls };
      };
      return { inv: cut('1/x', -10, 10, 4), tan: cut('tan(x)', -5, 5, 10), cube: cut('x**3', -10, 10, 20), steep: cut('1000*x', -10, 10, 20) };
    });
    assert.equal(r.inv.jumps, 0); assert.ok(r.inv.nulls >= 1);
    assert.equal(r.tan.jumps, 0); assert.ok(r.tan.nulls >= 3);
    assert.equal(r.cube.nulls, 0);
    assert.equal(r.steep.nulls, 0);
  });
});

describe('points remarquables', () => {
  test('zéros de x**2 - 1 → ±1', async () => {
    const pts = await run((C) => {
      const f = C.compile(C.parse('x**2 - 1').ast);
      return C.remarkablePoints(C.sample(f, {}, -10, 10), 'zeros', (x) => f(x, {}));
    });
    assert.equal(pts.length, 2);
    close(pts[0].x, -1); close(pts[1].x, 1);
  });

  test('extrema de sin en π/2 + kπ, avec min/max', async () => {
    const pts = await run((C) => {
      const f = C.compile(C.parse('sin(x)').ast);
      return C.remarkablePoints(C.sample(f, {}, -10, 10), 'extrema', (x) => f(x, {}));
    });
    assert.equal(pts.length, 6);
    for (const p of pts) {
      const k = Math.round((p.x - Math.PI / 2) / Math.PI);
      close(p.x, Math.PI / 2 + k * Math.PI, 1e-6);
      assert.equal(p.kind, p.y > 0 ? 'max' : 'min');
    }
  });

  test('extremum entre deux échantillons égaux (échantillonnage symétrique)', async () => {
    const pts = await run((C) => {
      const f = C.compile(C.parse('x**2 - 4').ast);
      return C.remarkablePoints(C.sample(f, {}, -10, 10), 'extrema', (x) => f(x, {}));
    });
    assert.equal(pts.length, 1);
    close(pts[0].x, 0, 1e-6); assert.equal(pts[0].kind, 'min');
  });

  test('saut de floor non pris pour un zéro ; fonction nulle → aucun ; pas de faux zéro près de 0', async () => {
    const r = await run((C) => {
      const z = (s) => { const f = C.compile(C.parse(s).ast); return C.remarkablePoints(C.sample(f, {}, -3.3, 3.3), 'zeros', (x) => f(x, {})); };
      return { floor: z('floor(x) - 0.5').length, zero: z('0*x').length, near: z('x**2 + 1e-3').length, pos: z('x**2 + 1').length };
    });
    assert.deepEqual(r, { floor: 0, zero: 0, near: 0, pos: 0 });
  });

  test('racines doubles : x**2 → 0, (x-1)**2 → 1, sin(x)**2 → kπ ; sans doublon avec x**3', async () => {
    const r = await run((C) => {
      const z = (s, a = -3.3, b = 3.3, n) => { const f = C.compile(C.parse(s).ast); return C.remarkablePoints(C.sample(f, {}, a, b, n), 'zeros', (x) => f(x, {})).map((p) => p.x); };
      return { sq: z('x**2'), sqOdd: z('x**2', -3, 3, 1001), shift: z('(x-1)**2'), sin2: z('sin(x)**2', -4, 4), cube: z('x**3') };
    });
    assert.equal(r.sq.length, 1); close(r.sq[0], 0, 1e-6);
    assert.equal(r.sqOdd.length, 1); close(r.sqOdd[0], 0, 1e-6);
    assert.equal(r.shift.length, 1); close(r.shift[0], 1, 1e-6);
    assert.equal(r.sin2.length, 3); r.sin2.forEach((x, i) => close(x, (i - 1) * Math.PI, 1e-6));
    assert.equal(r.cube.length, 1); close(r.cube[0], 0, 1e-4);
  });

  test('intersection tangente : x**2 et 0 en 0', async () => {
    const r = await run((C) => C.intersections((x) => x * x, () => 0, -5, 5));
    assert.equal(r.length, 1); close(r[0].x, 0, 1e-6); close(r[0].y, 0, 1e-9);
  });

  test('intersection de x et -x en 0 ; courbes confondues → aucune', async () => {
    const r = await run((C) => ({
      a: C.intersections((x) => x, (x) => -x, -10, 10),
      same: C.intersections((x) => Math.sin(x), (x) => Math.sin(x), -10, 10),
    }));
    assert.equal(r.a.length, 1); close(r.a[0].x, 0); close(r.a[0].y, 0);
    assert.deepEqual(r.same, []);
  });
});

describe('renameVar', () => {
  test('ne renomme que les identifiants entiers', async () => {
    const r = await run((C) => [
      C.renameVar('a*x + exp(x) - xmax*x**2', 'x', 't'),
      C.renameVar('np.exp(-x)+math.pi*x', 'x', 'u'),
      C.renameVar('a*cos(b*theta) + θ', 'theta|θ', 't'),
      C.renameVar('x^2 + x', 'x', 't'),
    ]);
    assert.deepEqual(r, ['a*t + exp(t) - xmax*t**2', 'np.exp(-u)+math.pi*u', 'a*cos(b*t) + t', 't^2 + t']);
  });

  test('noms de variable valides', async () => {
    const r = await run((C) => ['t', 'omega', 'x1', 'θ', 'exp', 'pi', 'e', 'np', '1x', 'a b', ''].map((n) => C.isValidVarName(n)));
    assert.deepEqual(r, [true, true, true, true, false, false, false, false, false, false, false]);
  });
});

describe('CSV et état', () => {
  test('CSV Excel FR', async () => {
    const csv = await run((C) => C.toCsv({ xs: [-1.5, 0, 2], series: [
      { name: 'référence', ys: [1, null, 0.25] }, { name: 'vivante', ys: [2.5, 3, 1e-7] }, { name: 'b = 2,5', ys: [0, 0, 0] },
    ] }, 'a*x + b'));
    assert.equal(csv, '# y = a*x + b\r\nx;référence;vivante;b = 2,5\r\n-1,5;1;2,5;0\r\n0;;3;0\r\n2;0,25;1e-7;0\r\n');
  });

  test('aller-retour de l’état ; état invalide → null', async () => {
    const r = await run((C) => {
      const st = { expr: 'a*x', values: { a: 2.5 }, ranges: { a: { min: -1, max: 3, step: 0.5 } }, studied: 'a', ref: 1,
        snapshots: [{ value: 2, color: '#ff7f0e' }], view: { xmin: -2, xmax: 2, ymin: -5, ymax: 5 }, show: { zeros: true, extrema: false, inter: true } };
      const h = C.encodeState(st);
      return { st, back: C.decodeState('#' + h), back2: C.decodeState(h), bad: [C.decodeState('#s=%7B'), C.decodeState(''), C.decodeState('#x=1')] };
    });
    assert.deepEqual(r.back, r.st);
    assert.deepEqual(r.back2, r.st);
    assert.deepEqual(r.bad, [null, null, null]);
  });
});
