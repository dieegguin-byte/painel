// A DATA AO LADO DO SERVIÇO DIZ O QUE ELA É (25/12/2026). `servicos.prazo` muda de sentido com o status: retomar, buscar,
// entregar, entregue. O serviço perdido mostrava "retomar em ...", e a devolução na agenda aparecia como "Serviço no local".
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../nova.html'), 'utf8');
const source = html.match(/<script type="text\/plain" id="app-source">([\s\S]*?)<\/script>/)[1];
const trecho = (inicio, fim) => { const i = source.indexOf(inicio), f = source.indexOf(fim, i); assert.ok(i > 0 && f > i, `${inicio} sumiu do nova.html`); return source.slice(i, f); };
const ctx = vm.createContext({ compactDate: (d) => d });
vm.runInContext([
  trecho('function rotuloPrazo(', 'function mesISO('),
  trecho('function ehFollowUp(', '\n'), trecho('function ehFollowUpZapia(', '\n'),
  trecho('const SELOS_COMPROMISSO = ', '// Parada que consome estrada'),
].join('\n'), ctx);
const f = (nome) => (...args) => vm.runInContext(nome, ctx)(...args);

test('cada fase do serviço diz de que é a data', () => {
  const diz = (status) => f('prazoComRotulo')({ status, prazo: '2026-12-25' });
  assert.equal(diz('lead'), 'retomar em 2026-12-25');
  assert.equal(diz('agendado'), 'buscar em 2026-12-25');
  assert.equal(diz('producao'), 'entregar até 2026-12-25');
  assert.equal(diz('entregue'), 'entregue em 2026-12-25');
});

test('serviço perdido não manda retomar, e a tela não deixa um espaço vazio no lugar', () => {
  assert.equal(f('prazoComRotulo')({ status: 'perdido', prazo: '2026-12-25' }), '');
  assert.equal(f('prazoComRotulo')({ status: 'producao', prazo: null }), '');
  assert.doesNotMatch(source, /\bprazo && <time[^>]*>[^\n]{0,60}prazoComRotulo/);
});

test('devolver a peça do cliente aparece como Devolução', () => {
  const selo = (titulo) => f('seloCompromisso')({ titulo, tipo: 'presencial', cliente_id: 'c1' })[0];
  assert.equal(selo('Devolver o sofá da Fulana (dia provisório)'), '➜ Devolução');
  assert.equal(selo('Entregar o sofá da Fulana'), '➜ Entrega');
  assert.equal(selo('Buscar o sofá da Fulana'), '⤺ Retirada');
  assert.equal(selo('Devolver a espuma ao fornecedor'), '🛒 Compras');
});
