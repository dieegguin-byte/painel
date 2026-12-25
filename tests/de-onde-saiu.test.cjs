// DINHEIRO SÓ VIRA PAGO DIZENDO A CONTA (25/12/2026). "Em caixa" soma só lançamento com conta. Os botões Paguei, Marcar pago,
// Recebi, material, entrega e acerto gravavam pago sem perguntar: o valor saía de A pagar, o caixa não mexia e a Sobra subia.
// E o Marcar pago gravava no primeiro toque. Este teste roda a porta única com um banco de mentira que recusa conta que o
// banco de verdade recusa. Valores e textos são fictícios. Roda sem instalar nada: node --test tests/de-onde-saiu.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { webcrypto } = require('node:crypto');

const html = fs.readFileSync(path.join(__dirname, '../nova.html'), 'utf8');
const source = html.match(/<script type="text\/plain" id="app-source">([\s\S]*?)<\/script>/)[1];
const trecho = (inicio, fim) => { const i = source.indexOf(inicio), f = source.indexOf(fim, i); assert.ok(i > 0 && f > i, `${inicio} sumiu do nova.html`); return source.slice(i, f); };
// Trava financeiro_conta_check do banco, conferida em 25/12/2026.
const CONTAS_DO_BANCO = ['nubank_pj', 'nubank_pf', 'infinitepay', 'dinheiro_pj', 'dinheiro_pessoal'];

function bancoDeMentira(tabelas) {
  const casa = (l, filtros) => filtros.every(([op, k, v]) => (op === 'eq' ? l[k] === v : op === 'in' ? v.includes(l[k]) : true));
  const recusaConta = (t, v) => t === 'financeiro' && v.conta != null && !CONTAS_DO_BANCO.includes(v.conta);
  const consulta = (t) => {
    const q = { op: 'select', filtros: [], um: false };
    const roda = () => {
      const linhas = (tabelas[t] = tabelas[t] || []);
      if (q.v && recusaConta(t, q.v)) return { data: null, error: { code: '23514', message: 'financeiro_conta_check' } };
      if (q.op === 'insert') {
        const novo = { ...q.v };
        if (linhas.some((l) => l.id === novo.id)) return { data: null, error: { code: '23505', message: 'duplicado' } };
        linhas.push(novo); return { data: q.um ? { ...novo } : [novo], error: null };
      }
      const achadas = linhas.filter((l) => casa(l, q.filtros));
      if (q.op === 'update') achadas.forEach((l) => Object.assign(l, q.v));
      const copias = achadas.map((l) => ({ ...l }));
      return { data: q.um ? copias[0] || null : copias, error: null };
    };
    const b = {}; for (const nome of ['select', 'order', 'limit', 'is', 'neq', 'gte', 'not', 'or']) b[nome] = () => b;
    b.eq = (k, v) => (q.filtros.push(['eq', k, v]), b); b.in = (k, v) => (q.filtros.push(['in', k, v]), b);
    b.insert = (v) => (q.op = 'insert', q.v = v, b); b.update = (v) => (q.op = 'update', q.v = v, b);
    b.single = () => (q.um = true, b); b.maybeSingle = b.single;
    b.then = (ok, nao) => Promise.resolve().then(roda).then(ok, nao);
    return b;
  };
  return { from: consulta };
}
const dia = { hoje: '2026-12-25' };
const ctx = vm.createContext({ crypto: webcrypto, TextEncoder, console, hojeISO: () => dia.hoje, compactDate: (d) => d, parseMoedaBR: (v) => Number(v),
  money: (v) => 'R$ ' + Number(v).toFixed(2).replace('.', ',') });
vm.runInContext([
  trecho('const CATEGORIA_MATERIAL =', '\n'), trecho('const MATERIAL_EM_MAOS_TAG =', '\n'), trecho('const MATERIAL_EM_TRANSITO_TAG =', '\n'),
  trecho('async function sha256(', '\n}\n') + '\n}',
  trecho('const TIPO_EVENTO_OPERACAO = ', 'const DIAS_SEMANA_MAP = '), trecho('const SEPARA_ANOTACAO = ', '// TEXTO LONGO RECOLHIDO.'),
  trecho('const FORMAS_RECEBIMENTO = ', '// CARD DE COMPRA PERGUNTA'), trecho('const FORMAS_PAGAMENTO_COMPRA = ', '// Sem `escolhida`, tocar na opção já grava.'),
  'function ehCategoriaServico(c) { return c === "Serviço"; } function ultimaMetaRemarcacao() { return null; } function ehCompraMaterial() { return true; }',
  'function materialEstaEmMaos(f) { return String(f.descricao || "").startsWith(MATERIAL_EM_MAOS_TAG); } function descricaoFinanceiraVisivel(d) { return String(d || "").replace(MATERIAL_EM_MAOS_TAG, "").replace(MATERIAL_EM_TRANSITO_TAG, ""); }',
  'this.t = { FORMAS_RECEBIMENTO, FORMAS_PAGAMENTO_COMPRA, FORMAS_DA_COMPRA, AINDA_NAO_PAGUEI, contaDaForma, dadosDaForma, avisoDePago, darBaixa, processarEventoOperacaoBahia };',
].join('\n'), ctx);
const t = ctx.t;
const forma = (nome, lista = t.FORMAS_PAGAMENTO_COMPRA) => lista.find((f) => f.nome === nome);
const igual = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m);
const comConta = (extra) => ({ financeiro: [{ id: 'f1', tipo: 'saida', escopo: 'empresa', categoria: 'Conta fixa', status: 'a_pagar', valor: 300, data: '2026-12-20', descricao: 'Aluguel de exemplo', conta: null, ...extra }], caixa_entrada: [], historico: [] });

test('toda opção que o app oferece é uma conta que o banco aceita', () => {
  for (const f of [...t.FORMAS_RECEBIMENTO, ...t.FORMAS_PAGAMENTO_COMPRA]) for (const escopo of ['empresa', 'pessoal']) {
    const conta = t.contaDaForma(f, { escopo });
    assert.ok(conta === null || CONTAS_DO_BANCO.includes(conta), `${f.nome} em ${escopo}: ${conta}`);
    assert.ok(conta !== null || f.fatura, `${f.nome}: só o cartão vai sem conta`);
  }
  assert.equal(t.contaDaForma(forma('Dinheiro'), { escopo: 'pessoal' }), 'dinheiro_pessoal');
  assert.equal(t.contaDaForma(forma('Dinheiro'), { escopo: 'empresa' }), 'dinheiro_pj');
});

test('conta paga grava a conta de onde saiu e o dia', async () => {
  const b = comConta();
  assert.equal(await t.darBaixa(bancoDeMentira(b), 'app-conta-paga-', b.financeiro[0], forma('InfinitePay')), 'R$ 300,00 pago. Saiu: InfinitePay.');
  const f = b.financeiro[0];
  assert.deepEqual([f.status, f.conta, f.data, f.valor, f.descricao], ['pago', 'infinitepay', '2026-12-25', 300, 'Aluguel de exemplo']);
});

test('no cartão a conta sai de A pagar e o caixa não mexe: sai quando a fatura é paga', async () => {
  const b = comConta();
  const aviso = await t.darBaixa(bancoDeMentira(b), 'app-conta-paga-', b.financeiro[0], forma('Cartão'));
  assert.match(aviso, /pago no cartão\. Sai do caixa quando você pagar a fatura\./);
  assert.deepEqual([b.financeiro[0].status, b.financeiro[0].conta, b.financeiro[0].descricao], ['pago', null, 'Aluguel de exemplo · pago no cartão']);
  igual(t.dadosDaForma(forma('Cartão'), { descricao: 'Tecido · pago no cartão' }), { conta: null }, 'a marca não repete');
  igual(t.dadosDaForma(forma('InfinitePay'), { descricao: 'Tecido · pago no cartão' }), { conta: 'infinitepay', descricao: 'Tecido' }, 'pagou de outro jeito: a marca sai');
});

test('o que ele já pagou em outro lugar não é mexido por um toque numa tela velha', async () => {
  const b = comConta({ status: 'pago', conta: 'nubank_pj', data: '2026-12-22' }), velha = { ...b.financeiro[0], status: 'a_pagar', conta: null };
  assert.equal(await t.darBaixa(bancoDeMentira(b), 'app-conta-paga-', velha, forma('Dinheiro')), 'Essa conta já estava paga. Nada mudou.');
  assert.deepEqual([b.financeiro[0].conta, b.financeiro[0].data], ['nubank_pj', '2026-12-22']);
});

test('caiu no meio: tentar de novo com outra conta, ou no dia seguinte, grava', async () => {
  const b = comConta(), db = bancoDeMentira(b), original = db.from;
  db.from = (tab) => { const q = original(tab); if (tab === 'financeiro') q.update = () => { throw new Error('caiu a rede'); }; return q; };
  await assert.rejects(t.darBaixa(db, 'app-conta-paga-', b.financeiro[0], forma('Pix PJ')), /caiu a rede/);
  assert.equal(b.financeiro[0].status, 'a_pagar');
  db.from = original; dia.hoje = '2026-12-26';
  await t.darBaixa(db, 'app-conta-paga-', { ...b.financeiro[0] }, forma('Dinheiro'));
  assert.deepEqual([b.financeiro[0].status, b.financeiro[0].conta, b.financeiro[0].data], ['pago', 'dinheiro_pj', '2026-12-26']);
  // Paga por engano e reaberta: o próximo toque vale de novo, em vez de responder "pago" sem gravar.
  Object.assign(b.financeiro[0], { status: 'a_pagar', conta: null });
  await t.darBaixa(db, 'app-conta-paga-', { ...b.financeiro[0] }, forma('Dinheiro'));
  assert.equal(b.financeiro[0].status, 'pago');
  dia.hoje = '2026-12-25';
});

test('dinheiro que entrou diz por onde, e o aviso também', async () => {
  const b = comConta({ tipo: 'entrada', status: 'a_receber', categoria: 'Serviço', servico_id: 's1' });
  assert.equal(await t.darBaixa(bancoDeMentira(b), 'app-saldo-recebido-', b.financeiro[0], forma('Dinheiro', t.FORMAS_RECEBIMENTO)), 'R$ 300,00 recebido. Entrou: Dinheiro.');
  assert.equal(b.financeiro[0].conta, 'dinheiro_pj');
});

test('entrega com recebimento quita o saldo aberto na conta escolhida; o que passar vira lançamento na mesma conta', async () => {
  const b = { servicos: [{ id: 's1', status: 'producao', titulo: 'Sofá de exemplo', valor_orcamento: 500, materiais_necessarios: [] }], caixa_entrada: [], historico: [], agenda: [],
    financeiro: [{ id: 'f1', tipo: 'entrada', escopo: 'empresa', categoria: 'Serviço', status: 'a_receber', valor: 200, data: '2026-12-25', descricao: 'Saldo', servico_id: 's1', conta: null }] };
  await t.processarEventoOperacaoBahia(bancoDeMentira(b), { tipo: 'entrega_concluida', eventoId: 'app-ficha-entrega-s1',
    dados: { servicoId: 's1', valor: 500, data: '2026-12-25', por: 'diego', recebimento: { valor: 300, status: 'pago', data: '2026-12-25', conta: 'infinitepay' }, overrideMaterial: false, motivoOverrideMaterial: null } });
  igual(b.financeiro.map((f) => [f.valor, f.status, f.conta]), [[200, 'pago', 'infinitepay'], [100, 'pago', 'infinitepay']]);
});

test('material em mãos: pago na conta escolhida, ou "Ainda não paguei" e a nota continua a pagar', async () => {
  const base = () => ({ fornecedores: [{ id: 'fo1', nome: 'Fornecedor de exemplo' }], servicos: [], caixa_entrada: [], historico: [], agenda: [],
    financeiro: [{ id: 'f1', tipo: 'saida', escopo: 'empresa', categoria: 'Material', status: 'a_pagar', valor: 80, data: '2026-12-20', descricao: 'Espuma', fornecedor_id: 'fo1', servico_id: null, agenda_id: null, conta: null }] });
  const evento = (extra) => ({ tipo: 'material_em_maos', eventoId: 'app-material-em-maos-f1', dados: { financeiroId: 'f1', servicoId: null, data: '2026-12-25', fecharAgenda: false, por: 'diego', ...extra } });
  const pago = base();
  await t.processarEventoOperacaoBahia(bancoDeMentira(pago), evento({ pagamentoConfirmado: true, ...t.dadosDaForma(forma('Pix PJ'), pago.financeiro[0]) }));
  assert.deepEqual([pago.financeiro[0].status, pago.financeiro[0].conta], ['pago', 'nubank_pj']);
  const devendo = base();
  await t.processarEventoOperacaoBahia(bancoDeMentira(devendo), evento({ pagamentoConfirmado: false }));
  assert.deepEqual([devendo.financeiro[0].status, devendo.financeiro[0].conta], ['a_pagar', null]);
  assert.match(devendo.financeiro[0].descricao, /Espuma$/);
});

test('acerto com profissional sai da conta escolhida', async () => {
  const b = { financeiro: [{ id: 'm1', tipo: 'saida', escopo: 'empresa', categoria: 'Mão de obra', status: 'a_pagar', valor: 150, data: '2026-12-20', descricao: 'Mão de obra - Fulano · Buscou', conta: null }], caixa_entrada: [], historico: [] };
  await t.processarEventoOperacaoBahia(bancoDeMentira(b), { tipo: 'mao_de_obra_acertada', eventoId: 'acerto-1', dados: { profissional: 'Fulano', trabalhoIds: ['m1'], valeIds: [], data: '2026-12-25', por: 'diego', conta: 'dinheiro_pj' } });
  const saiu = b.financeiro.find((f) => f.id !== 'm1');
  assert.deepEqual([saiu.status, saiu.valor, saiu.conta], ['pago', 150, 'dinheiro_pj']);
});

test('nenhum botão de dinheiro grava no primeiro toque nem grava pago sem conta', () => {
  // Quem dá baixa num lançamento passa por darBaixa; o `status: "pago"` solto só sobra onde a conta vai junto.
  const tela = source.slice(source.indexOf('// Sem `escolhida`, tocar na opção já grava.'));
  const soltos = tela.split('\n').filter((l) => /status: "pago"/.test(l) && !/^\s*(\/\/|\*)/.test(l) && !/conta/.test(l)).map((l) => l.trim().slice(0, 150));
  assert.deepEqual(soltos, []);
  assert.equal(tela.split('darBaixa(db, ').length - 1, 4, 'Painel, A pagar, A receber e Compras');
  for (const botao of ['"Paguei"}</button>', '"Marcar pago"}</button>', '"Marcar pagamento"}</button>', '"Recebi"}</button>']) {
    const linha = tela.split('\n').find((l) => l.includes(botao));
    assert.ok(linha, botao + ' sumiu'); assert.match(linha, /set(DeOnde|PorOnde)Id\(/); assert.doesNotMatch(linha.slice(0, linha.indexOf(botao)), /(pagarConta|pagar|marcarMaterialPago|receber)\(/);
  }
  assert.equal(source.split('\n').some((l) => l.includes('cartao_credito') && !/^\s*\/\//.test(l)), false, 'conta que o banco recusa');
});
