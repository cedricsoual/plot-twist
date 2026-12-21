import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, closeBrowser } from './helpers.mjs';

after(closeBrowser);

test('la page charge le cœur et Plotly sans erreur', async () => {
  const page = await openPage();
  assert.equal(await page.evaluate(() => typeof window.PlotTwist), 'object');
  assert.equal(await page.evaluate(() => typeof window.Plotly), 'object');
  assert.deepEqual(page.errors, []);
});
