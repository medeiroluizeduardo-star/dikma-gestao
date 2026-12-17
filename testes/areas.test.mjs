// Áreas novas criadas pela tela (config/areas): entram nas listas do conjunto sem trocar as referências usadas pelas telas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SETS, AREAS_ATIV, AREA_S, setDaArea, aplicarAreasExtras, limparNomeArea, nomeAreaPadrao, todasAsAreas } from '../public/contas/cal.js';

test('área nova entra no conjunto, em AREAS_ATIV e no nome curto, com as mesmas listas', () => {
  const ref = SETS.sinter.areas, ativ = AREAS_ATIV;
  assert.equal(aplicarAreasExtras({ sinter: ['SINTER 1', 'pátio de minério'], nomes: { 'SINTER 1': 'Sinter Um' } }), true);
  assert.equal(SETS.sinter.areas, ref); assert.equal(AREAS_ATIV, ativ);
  assert.deepEqual(SETS.sinter.areas, ['SINTER 1', 'PÁTIO DE MINÉRIO']);
  assert.ok(AREAS_ATIV.includes('SINTER 1'));
  assert.equal(AREA_S['SINTER 1'], 'Sinter Um');
  assert.equal(AREA_S['PÁTIO DE MINÉRIO'], 'Pátio de Minério');
  assert.equal(setDaArea('SINTER 1'), 'sinter');
  assert.ok(todasAsAreas().includes('SINTER'));
  assert.equal(aplicarAreasExtras({ sinter: ['SINTER 1', 'pátio de minério'], nomes: { 'SINTER 1': 'Sinter Um' } }), false);
});
test('não repete área fixa nem geral e limpa o nome', () => {
  aplicarAreasExtras({ patio: ['RECEBIMENTO', 'COQUERIA GERAL'], sinter: [] });
  assert.deepEqual(SETS.patio.areas, ['RECEBIMENTO', 'FINAL DO PÁTIO', 'PREPARAÇÃO', 'TRATAMENTO DE COQUE']);
  assert.deepEqual(SETS.sinter.areas, []);
  assert.ok(!AREAS_ATIV.includes('SINTER 1'));
  assert.equal(limparNomeArea('  sinter|2 / a '), 'SINTER 2 A');
  assert.equal(nomeAreaPadrao('CORREIA DO SINTER'), 'Correia do Sinter');
});
