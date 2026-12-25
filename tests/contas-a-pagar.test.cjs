// CONTA CANCELADA E NOME CURTO DA CONTA (25/12/2026). Cancelar uma conta é zerar o valor e escrever CANCELADO na frente
// (nada se apaga), mas o app seguia contando: "Próxima: CANCELADO 24/10...", "VENCIDA HÁ 66 DIAS" de R$ 0,00 e aviso no
// celular. E a descrição virou o registro inteiro, que A pagar mostrava todo em negrito. Estes testes rodam as funções de
// verdade (tiradas do nova.html) e conferem quem usa. Nomes, valores e contratos são fictícios.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(raiz, 'nova.html'), 'utf8');
const source = html.match(/<script type="text\/plain" id="app-source">([\s\S]*?)<\/script>/)[1];
const linha = (inicio) => { const i = source.indexOf(inicio); assert.ok(i > 0, `${inicio} sumiu do nova.html`); return source.slice(i, source.indexOf('\n', i)); };
const trecho = (inicio, fim) => { const i = source.indexOf(inicio), f = source.indexOf(fim, i); assert.ok(i > 0 && f > i, `${inicio} sumiu do nova.html`); return source.slice(i, f); };

const ctx = vm.createContext({});
vm.runInContext([
  linha('const CATEGORIA_MATERIAL ='), linha('const CATEGORIA_MAO_DE_OBRA ='), linha('const VALE_ABATIDO_TAG ='), linha('const MAO_DE_OBRA_ACERTADA_TAG ='),
  linha('const MATERIAL_EM_MAOS_TAG ='), linha('const MATERIAL_EM_TRANSITO_TAG ='), linha('function descricaoFinanceiraVisivel('),
  trecho('function contaAnulada(', '// Linha de dinheiro que cabe em duas linhas'),
  trecho('function ehTrabalhoAberto(', 'async function aplicarMaoDeObraAnotadaOperacional('),
  linha('function ehSaidaAgendada('), linha('function ehSaidaFutura('), linha('function ehEntradaFutura('),
].join('\n'), ctx);
const f = (nome) => (...args) => vm.runInContext(nome, ctx)(...args);
const tituloDaConta = f('tituloDaConta'), restoDaConta = f('restoDaConta'), contaAnulada = f('contaAnulada');
const conta = (extra) => ({ tipo: 'saida', status: 'a_pagar', categoria: 'Cartão', valor: 0, descricao: 'CANCELADO 24/10: trocada pela fatura real.', ...extra });

test('conta cancelada precisa das duas coisas: valor zerado e a palavra na frente', () => {
  assert.equal(contaAnulada(conta()), true);
  assert.equal(contaAnulada(conta({ descricao: 'ANULADO em 09/10 (duplicado)' })), true);
  assert.equal(contaAnulada(conta({ descricao: '[24/10 Balanço] CANCELADO: era 150' })), true);
  assert.equal(contaAnulada(conta({ valor: 150 })), false, 'com valor, continua cobrando');
  assert.equal(contaAnulada(conta({ descricao: 'Conta de água, valor a conferir' })), false, 'zerada sem a palavra é valor que falta preencher');
  assert.equal(contaAnulada(conta({ descricao: 'Conta de luz (a de outubro foi CANCELADA)' })), false, 'a palavra no meio não cancela');
  assert.equal(contaAnulada(conta({ valor: null })), true);
});

test('cancelada sai de a pagar, a receber e do acerto do profissional, e continua achável', () => {
  assert.equal(f('ehSaidaFutura')(conta()), false);
  assert.equal(f('ehSaidaAgendada')(conta()), true, 'a lista de canceladas do fim de A pagar usa esta');
  assert.equal(f('ehSaidaFutura')(conta({ valor: 90, descricao: 'Aluguel' })), true);
  assert.equal(f('ehEntradaFutura')(conta({ tipo: 'entrada', status: 'a_receber' })), false);
  assert.equal(f('ehEntradaFutura')(conta({ tipo: 'entrada', status: 'a_receber', valor: 500, descricao: 'Saldo na entrega' })), true);
  assert.equal(f('ehTrabalhoAberto')(conta({ categoria: 'Mão de obra' })), false);
  assert.equal(f('ehTrabalhoAberto')(conta({ categoria: 'Mão de obra', valor: 0, descricao: 'Mão de obra - Fulano · Buscou o móvel' })), true, 'trabalho sem valor ainda é trabalho');
});

test('quem lê conta a pagar ou a receber passa pela mesma regra', () => {
  const resumo = trecho('function resumoContas(', 'function materiaisDoCompromisso(');
  assert.match(resumo, /const aPagar = .*!contaAnulada\(f\)\);/);
  assert.match(resumo, /const aReceber = .*filter\(ehEntradaFutura\);/);
  const plano = trecho('function PlanoDeCaixa(', 'function FuturoView(');
  assert.match(plano, /ehSaidaFutura\(f\)/);
  assert.match(plano, /ehEntradaFutura\(f\)/);
  const tela = trecho('function FuturoView(', 'const DIA_LABEL');
  assert.match(tela, /const canceladas = daAba\.filter\(contaAnulada\);/);
  assert.match(tela, /"contas canceladas"\)\}, fora da soma/);
});

test('nome curto: a parcela fica, o resto do registro sai', () => {
  assert.equal(tituloDaConta('Cartão Loja X pessoal — parcela 3/10 da compra de 02/08, vencimento dia 10. Valor-base 29,99 da 2ª parcela, conferir na fatura.'), 'Cartão Loja X pessoal — parcela 3/10');
  assert.equal(tituloDaConta('Ferramenta parcelada (4/10)'), 'Ferramenta parcelada (4/10)');
  assert.equal(tituloDaConta('Compra da furadeira (1/4) — 4x de R$ 100 no cartão. Fulano no chat: "parcelei"'), 'Compra da furadeira (1/4)');
  assert.equal(tituloDaConta('Cartão da empresa — Loja Z 900 em 3x de 06/11 (2/3). Cartão por padrão, corrigir se foi outro.'), 'Cartão da empresa — Loja Z 900 em 3x de 06/11 (2/3)');
});

test('nome curto: sem parcela, fica a primeira parte e sai explicação, vencimento e valor', () => {
  assert.equal(tituloDaConta('Conta de água — Companhia X — fatura 10/2026, R$ 100,24, vencimento 28/10 (print que ele mandou)'), 'Conta de água — Companhia X — fatura 10/2026', 'mês/ano não é parcela');
  assert.equal(tituloDaConta('Conta de luz (Equatorial), vence todo dia 27. Valor-base 200.'), 'Conta de luz (Equatorial)');
  assert.equal(tituloDaConta('Plano X, renovação mensal todo dia 17 (17/11 a 17/12). Valor aproximado.'), 'Plano X, renovação mensal todo dia 17');
  assert.equal(tituloDaConta('Próxima ocorrência — notebook — contrato 123. Parcela-base R$ 100,00'), 'Notebook — contrato 123');
  assert.equal(tituloDaConta('Loja Z (Fulano), SALDO da nota de 06/11 (600 − 400 pagos no cartão). Ele no projeto (06/11 (23h04)): "falta pouco"'), 'Loja Z (Fulano), SALDO da nota de 06/11');
  assert.equal(tituloDaConta('Comissão de 10 por cento da venda de 45,50 de 14/11 (frete, pago pela empresa). Fulano: "pagar"'), 'Comissão de 10 por cento da venda de 45,50 de 14/11', 'vírgula de centavo não corta');
  assert.equal(tituloDaConta('Aluguel'), 'Aluguel');
  assert.equal(tituloDaConta('RENOVAR o site (anual) — não deixar vencer'), 'RENOVAR o site (anual) — não deixar vencer', '"vencer" não é data de vencimento');
  assert.equal(tituloDaConta(''), '');
  assert.equal(tituloDaConta(null), '');
});

test('nome comprido demais corta numa palavra, e a anotação inteira continua a um toque', () => {
  const longa = 'PASSA PRA DEZEMBRO (combinado no chat): a fatura do cartão da loja de 04/11 fica junto com a de 04/12, igual foi feito em outubro, e a de novembro sai depois';
  const t = tituloDaConta(longa);
  assert.ok(t.length <= 91 && t.endsWith('…'), t);
  assert.ok(!/\s…$/.test(t));
  assert.ok(tituloDaConta(longa, 64).length <= 65);
  assert.equal(restoDaConta(longa), longa);
  assert.equal(restoDaConta('Aluguel'), '', 'sem nada a mais, sem botão');
  assert.equal(restoDaConta('Ferramenta parcelada (4/10)'), '');
});

test('o aviso do celular também ignora conta cancelada (a função do banco)', () => {
  const pasta = path.join(raiz, 'migracoes');
  const comFuncao = fs.readdirSync(pasta).filter((n) => /^\d{14}_.*\.sql$/.test(n)).sort().filter((n) => /function public\.push_pendencias\(\)/i.test(fs.readFileSync(path.join(pasta, n), 'utf8')));
  const sql = fs.readFileSync(path.join(pasta, comFuncao.at(-1)), 'utf8');
  assert.match(sql, /and not \(coalesce\(f\.valor, 0\) <= 0 and coalesce\(f\.descricao, ''\) ~\* /);
});
