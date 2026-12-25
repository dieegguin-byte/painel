// A ANOTAÇÃO DO SERVIÇO NÃO SOME NUM TOQUE (25/12/2026). `servicos.proxima_acao` guarda o combinado do cliente (a anotação
// nova entra em cima da antiga) e os botões do app trocavam o campo inteiro: marcar um item da lista de compras, fechar,
// planejar material ou entregar apagava tudo, sem cópia. Nomes e textos são fictícios.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../nova.html'), 'utf8');
const source = html.match(/<script type="text\/plain" id="app-source">([\s\S]*?)<\/script>/)[1];
const trecho = (inicio, fim) => { const i = source.indexOf(inicio), f = source.indexOf(fim, i); assert.ok(i > 0 && f > i, `${inicio} sumiu do nova.html`); return source.slice(i, f); };
const ctx = vm.createContext({});
vm.runInContext([
  trecho('async function lerRegistro(', 'function trocarMetaEvento('),
  trecho('const ACOES_ESCRITAS_PELO_APP = ', '// A próxima ação tem que dizer o que acontece de verdade'),
  trecho('const SEPARA_ANOTACAO = ', '// TEXTO LONGO RECOLHIDO.'),
].join('\n'), ctx);
const f = (nome) => (...args) => vm.runInContext(nome, ctx)(...args);
const acaoPorCima = f('acaoPorCima'), acaoEhSobreMaterial = f('acaoEhSobreMaterial'), acaoDeAgora = f('acaoDeAgora');
const DIARIO = '[28/11 auditoria] Buscar o sofá no sábado, portão azul.\n[20/11] Tecido azul, entrada de R$ 100 no Pix.';

test('a frase do app entra em cima e o combinado fica embaixo', () => {
  const novo = acaoPorCima('Comprar o material', DIARIO);
  assert.equal(novo, 'Comprar o material\n' + DIARIO);
  assert.equal(acaoDeAgora(novo), 'Comprar o material');
  assert.equal(acaoPorCima('Entregue em 25/12/2026', novo), 'Entregue em 25/12/2026\n' + DIARIO, 'a frase antiga do app sai, o combinado fica');
});

test('frase do app em cima de frase do app não faz pilha, e repetir o toque também não', () => {
  assert.equal(acaoPorCima('Produzir e acompanhar o prazo', 'Comprar o material'), 'Produzir e acompanhar o prazo');
  assert.equal(acaoPorCima('Produzir e acompanhar o prazo', 'Planejar compra do material\nComprar o material\n' + DIARIO), 'Produzir e acompanhar o prazo\n' + DIARIO);
  assert.equal(acaoPorCima('Comprar o material', null), 'Comprar o material');
  const entregue = acaoPorCima('Entregue em 25/12/2026', DIARIO);
  assert.equal(acaoPorCima('Entregue em 25/12/2026', entregue), entregue);
});

test('quem libera a produção olha a ação de agora, com ou sem combinado embaixo', () => {
  assert.equal(acaoEhSobreMaterial('Comprar o material'), true);
  assert.equal(acaoEhSobreMaterial('Comprar o material\n' + DIARIO), true);
  assert.equal(acaoEhSobreMaterial(''), true);
  assert.equal(acaoEhSobreMaterial(DIARIO), false, 'etapa escrita por quem conhece o caso segura a produção');
});

test('tela com a cópia velha do serviço relê antes de gravar', async () => {
  const pedidos = [];
  const db = { from: (t) => ({ select: (c) => ({ eq: (k, id) => ({ maybeSingle: async () => { pedidos.push([t, c, id]); return { data: { proxima_acao: DIARIO }, error: null }; } }) }) }) };
  assert.equal(await f('acaoPorCimaDoBanco')(db, 's1', 'Remarcar — choveu'), 'Remarcar — choveu\n' + DIARIO);
  assert.deepEqual(pedidos, [['servicos', 'proxima_acao', 's1']]);
});

test('nenhuma gravação do app troca a anotação inteira', () => {
  // Atualização de serviço que escreve `proxima_acao` passa por acaoPorCima. Ficam de fora: serviço novo (insert), o
  // encerrar e o desfazer da lista de leads (que já guardam o texto antigo) e o caminho sem botão que zera de propósito.
  // O corte no começo deixa de fora os dados de demonstração.
  const linhas = source.slice(source.indexOf('async function lerRegistro(')).split('\n').filter((l) => /proxima_acao[:=]|\.proxima_acao = /.test(l) && !/^\s*(\/\/|\*)/.test(l));
  const gravam = linhas.filter((l) => /update\(\{|patch\.proxima_acao = |const patch = \{ proxima_acao|^\s+proxima_acao: /.test(l));
  const soltas = gravam.filter((l) => !/acaoPorCima/.test(l) && !/insert\(/.test(l));
  const conhecidas = [/proxima_acao: proxima, /, /proxima_acao: a\.proxima_acao, /, /proxima_acao: null, atualizado_em/, /proxima_acao: patch\.proximaAcao !== undefined/];
  assert.deepEqual(soltas.filter((l) => !conhecidas.some((r) => r.test(l))).map((l) => l.trim().slice(0, 140)), []);
  assert.ok(gravam.length - soltas.length >= 11, 'os onze pontos que gravam pela frase do app');
  assert.match(source, /anotação que estava no serviço: /, 'concluir compromisso guarda no histórico o que tirou da ficha');
});

// ---- A porta única inteira, com um banco de mentira ----
const { webcrypto } = require('node:crypto');
function bancoDeMentira(tabelas) {
  const casa = (l, fs) => fs.every(([op, k, v]) => (op === 'eq' ? l[k] === v : op === 'in' ? v.includes(l[k]) : true));
  const consulta = (t) => {
    const q = { op: 'select', fs: [], um: false };
    const roda = () => {
      const linhas = (tabelas[t] = tabelas[t] || []);
      if (q.op === 'insert') {
        const novo = { ...q.v };
        if (linhas.some((l) => l.id === novo.id)) return { data: null, error: { code: '23505', message: 'duplicado' } };
        linhas.push(novo); return { data: q.um ? { ...novo } : [novo], error: null };
      }
      const achadas = linhas.filter((l) => casa(l, q.fs));
      if (q.op === 'update') achadas.forEach((l) => Object.assign(l, q.v));
      const copias = achadas.map((l) => ({ ...l }));
      return { data: q.um ? copias[0] || null : copias, error: null };
    };
    const b = { select: () => b, order: () => b, limit: () => b, is: () => b, neq: () => b, gte: () => b, not: () => b, or: () => b };
    b.eq = (k, v) => (q.fs.push(['eq', k, v]), b); b.in = (k, v) => (q.fs.push(['in', k, v]), b);
    b.insert = (v) => (q.op = 'insert', q.v = v, b); b.update = (v) => (q.op = 'update', q.v = v, b);
    b.single = () => (q.um = true, b); b.maybeSingle = b.single;
    b.then = (ok, nao) => Promise.resolve().then(roda).then(ok, nao);
    return b;
  };
  return { from: consulta };
}
const porta = vm.createContext({ crypto: webcrypto, TextEncoder, hojeISO: () => '2026-12-25', compactDate: (d) => d, parseMoedaBR: (v) => Number(v), console });
vm.runInContext([
  trecho('const CATEGORIA_MATERIAL =', '\n'), trecho('const MATERIAL_EM_MAOS_TAG =', '\n'), trecho('const MATERIAL_EM_TRANSITO_TAG =', '\n'),
  trecho('async function sha256(', '\n}\n') + '\n}',
  trecho('const TIPO_EVENTO_OPERACAO = ', 'const DIAS_SEMANA_MAP = '), trecho('const SEPARA_ANOTACAO = ', '// TEXTO LONGO RECOLHIDO.'),
  'function ultimaMetaRemarcacao() { return null; } function ehCompraMaterial() { return true; } function materialEstaEmMaos() { return false; }',
].join('\n'), porta);
const processar = (db, evento) => vm.runInContext('processarEventoOperacaoBahia', porta)(db, evento);
const entrega = (dados) => ({ tipo: 'entrega_concluida', eventoId: 'app-ficha-entrega-s1', dados: { servicoId: 's1', valor: 500, data: '2026-12-25', por: 'diego', recebimento: null, overrideMaterial: false, motivoOverrideMaterial: null, ...dados } });
const comServico = (extra) => ({ servicos: [{ id: 's1', status: 'producao', valor_orcamento: 500, proxima_acao: DIARIO, materiais_necessarios: [{ item: 'Percinta', comprado: false }], ...extra }], caixa_entrada: [], historico: [], agenda: [], financeiro: [] });

test('entrega com material em aberto: o segundo toque entrega, e a anotação fica', async () => {
  const t = comServico(), db = bancoDeMentira(t);
  await assert.rejects(processar(db, entrega()), /^Error: MATERIAL_PENDENTE/);
  assert.equal(t.servicos[0].status, 'producao');
  assert.equal(t.caixa_entrada[0].processado, true, 'recusa não vira RETOMAR na Caixa');
  await processar(db, entrega({ overrideMaterial: true, motivoOverrideMaterial: 'Confirmado no segundo clique' }));
  assert.equal(t.servicos[0].status, 'entregue');
  assert.equal(t.servicos[0].proxima_acao, 'Entregue em 25/12/2026\n' + DIARIO);
  assert.match(t.historico[0].detalhe, /ENTREGUE COM MATERIAL PENDENTE/);
  assert.equal((await processar(db, entrega({ overrideMaterial: true, motivoOverrideMaterial: 'Confirmado no segundo clique' }))).jaConcluido, true, 'toque repetido não entrega de novo');
});

test('recusada num dia, entregue no outro com o material resolvido', async () => {
  const t = comServico(), db = bancoDeMentira(t);
  await assert.rejects(processar(db, entrega()), /MATERIAL_PENDENTE/);
  t.servicos[0].materiais_necessarios = [{ item: 'Percinta', comprado: true }];
  await processar(db, entrega({ data: '2026-12-26' }));
  assert.equal(t.servicos[0].status, 'entregue');
  assert.match(t.servicos[0].proxima_acao, /^Entregue em 26\/12\/2026\n/);
});

test('falha de verdade continua presa aos dados do primeiro toque', async () => {
  const t = comServico({ materiais_necessarios: [] }), db = bancoDeMentira(t), original = db.from;
  db.from = (tab) => { const b = original(tab); if (tab === 'historico') b.insert = () => { throw new Error('caiu a rede'); }; return b; };
  await assert.rejects(processar(db, entrega()), /caiu a rede/);
  assert.equal(t.caixa_entrada[0].processado, false, 'falha no meio fica na Caixa pra retomar');
  db.from = original;
  await assert.rejects(processar(db, entrega({ valor: 900 })), /dados diferentes/);
  await processar(db, entrega());
  assert.equal(t.historico.length, 1);
  assert.equal(t.servicos[0].proxima_acao, 'Entregue em 25/12/2026\n' + DIARIO, 'a retomada não empilha a mesma frase duas vezes');
});

test('a data do serviço entregue é o dia da entrega, e o prazo antigo fica no histórico', async () => {
  const t = comServico({ prazo: '2026-12-10', materiais_necessarios: [] });
  await processar(bancoDeMentira(t), entrega());
  assert.equal(t.servicos[0].prazo, '2026-12-25');
  assert.match(t.historico[0].detalhe, / · o prazo era 10\/12\/2026/);
  const noDia = comServico({ prazo: '2026-12-25', materiais_necessarios: [] });
  await processar(bancoDeMentira(noDia), entrega());
  assert.doesNotMatch(noDia.historico[0].detalhe, /o prazo era/);
});

test('serviço sem anotação nenhuma continua sem próxima ação depois de entregue', async () => {
  const t = comServico({ proxima_acao: null, materiais_necessarios: [] });
  await processar(bancoDeMentira(t), entrega());
  assert.equal(t.servicos[0].proxima_acao, null);
});
