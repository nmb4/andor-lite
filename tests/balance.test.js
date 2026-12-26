import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateBalance } from '../scripts/balance.mjs';

test('Beide Schwierigkeitsgrade sind mit verschiedenen Bot-Routen gewinnbar', () => {
  const standard = simulateBalance('standard', 100);
  const relaxed = simulateBalance('relaxed', 100);
  console.log(`Balance Standard: ${standard.wins}/100, Ø Burg ${standard.averageCastleHp.toFixed(1)} LP.`);
  console.log(`Balance Entspannt: ${relaxed.wins}/100, Ø Burg ${relaxed.averageCastleHp.toFixed(1)} LP.`);
  assert.ok(standard.winRate >= 0.35 && standard.winRate <= 0.85, `Standard zu unausgewogen: ${standard.winRate}`);
  assert.ok(relaxed.winRate >= 0.55 && relaxed.winRate <= 0.98, `Entspannt zu unausgewogen: ${relaxed.winRate}`);
  assert.ok(relaxed.winRate >= standard.winRate, 'Entspannt darf nicht schwerer als Standard sein');
  assert.ok(standard.averageCastleHp < 12, 'Standard erzeugt keinen messbaren Burgdruck');
  assert.ok(relaxed.averageCastleHp > standard.averageCastleHp, 'Entspannt entlastet die Burg nicht');
});
