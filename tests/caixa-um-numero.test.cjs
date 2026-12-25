// O CAIXA DE HOJE É UM NÚMERO SÓ (25/12/2026). "Em caixa" (Financeiro) e "Caixa hoje" (A pagar) mostravam valores
// diferentes pro mesmo dinheiro: um somava o saldo das contas, o outro todo lançamento pago desde o começo.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'nova.html'), 'utf8');
const source = html.match(/<script type="text\/plain" id="app-source">([\s\S]*?)<\/script>/)[1];
const corte = (de, ate) => {
  const inicio = source.indexOf(de);
  const fim = source.indexOf(ate, inicio);
  assert.ok(inicio >= 0 && fim > inicio, `${de} deve preceder ${ate}`);
  return source.slice(inicio, fim);
};
const ctx = vm.createContext({});
vm.runInContext(corte('const CONTAS_DA_EMPRESA', '// Dinheiro que só muda de lugar').replace(/const /g, 'var '), ctx);
vm.runInContext(corte('function calcularSaldosPorConta(', 'function SaldoContasCard('), ctx);

const contas = [
  { conta: 'infinitepay', nome: 'InfinitePay', saldo_inicial: 10, data_inicial: '2026-10-12' },
  { conta: 'nubank_pj', nome: 'Nubank PJ', saldo_inicial: 100, data_inicial: '2026-10-12' },
  { conta: 'nubank_pf', nome: 'Nubank PF', saldo_inicial: 5, data_inicial: '2026-10-12' },
  { conta: 'dinheiro_pessoal', nome: 'Dinheiro pessoal', saldo_inicial: null, data_inicial: null },
];
const financas = [
  { tipo: 'entrada', valor: 900, status: 'pago', data: '2026-09-01', conta: null },          // antes do saldo inicial
  { tipo: 'entrada', valor: 200, status: 'pago', data: '2026-10-20', conta: 'infinitepay' },
  { tipo: 'saida', valor: 40, status: 'pago', data: '2026-10-21', conta: 'nubank_pj' },
  { tipo: 'saida', valor: 3, status: 'pago', data: '2026-10-21', conta: 'nubank_pf', escopo: 'pessoal' },
  { tipo: 'entrada', valor: 700, status: 'a_receber', data: '2026-10-22', conta: 'infinitepay' }, // promessa
];

test('caixa = saldo inicial das contas mais o que foi pago depois, por grupo de contas', () => {
  assert.equal(ctx.caixaDasContas(contas, financas, ctx.CONTAS_DA_EMPRESA).total, 270);
  assert.equal(ctx.caixaDasContas(contas, financas, ctx.CONTAS_PESSOAIS).total, 2);
  assert.equal(ctx.caixaDasContas(contas, financas).total, 272);
});

test('conta sem saldo inicial não entra, e sem conta nenhuma o total é nulo (a tela usa a soma dos lançamentos)', () => {
  assert.deepEqual(Array.from(ctx.caixaDasContas(contas, financas, ctx.CONTAS_PESSOAIS).saldos, (c) => c.conta), ['nubank_pf']);
  assert.equal(ctx.caixaDasContas([], financas).total, null);
  assert.equal(ctx.caixaDasContas(null, financas).total, null);
});

test('as duas telas pedem o caixa no mesmo lugar', () => {
  assert.match(corte('function FinanceView(', 'function PlanoDeCaixa('), /caixaDasContas\(contasSaldo\.contas, finances, ehPessoal \? CONTAS_PESSOAIS : CONTAS_DA_EMPRESA\)/);
  const plano = corte('function PlanoDeCaixa(', 'function FuturoView(');
  assert.match(plano, /caixaDasContas\(contasSaldo\.contas, finances, escopo === "pessoal" \? CONTAS_PESSOAIS : escopo === "empresa" \? CONTAS_DA_EMPRESA : null\)/);
  assert.match(plano, /!contasSaldo\.pronto\) return null/, 'não mostra a soma antiga enquanto as contas não chegam');
  assert.match(plano, /Caixa hoje\{juntaPessoal \? " · empresa e pessoal" : ""\}/, 'em Todos a linha diz que junta a conta pessoal');
  assert.match(corte('function FuturoView(', 'const DIA_LABEL'), /<PlanoDeCaixa [^>]*contasSaldo=\{contasSaldo\}/);
});

test('as contas ficam guardadas no aparelho, presas ao mesmo login', () => {
  const guardado = {};
  const c = vm.createContext({ usuarioGuardado: () => 'u1', window: { localStorage: { getItem: (k) => guardado[k] ?? null } } });
  vm.runInContext(corte('const CONTAS_GUARDADAS', 'function useContasSaldo(').replace('const ', 'var '), c);
  assert.equal(c.lerContasGuardadas().length, 0);
  guardado['tb-contas-saldo'] = JSON.stringify({ de: 'u1', contas });
  assert.equal(c.lerContasGuardadas().length, 4);
  guardado['tb-contas-saldo'] = JSON.stringify({ de: 'outro', contas });
  assert.equal(c.lerContasGuardadas().length, 0);
  guardado['tb-contas-saldo'] = '{quebrado';
  assert.equal(c.lerContasGuardadas().length, 0);
});
