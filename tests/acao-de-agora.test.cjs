// O QUE FAZER AGORA (25/12/2026). `servicos.proxima_acao` virou diário (a anotação nova vai em cima da antiga) e o app
// mostrava tudo: a ficha e o card viravam parede de texto, a lista de clientes tinha 317 mil pixels de altura e a sugestão
// de mensagem lia combinado velho. Estes testes rodam as funções de verdade (tiradas do nova.html) e conferem quem usa.
// Nomes, datas e textos são fictícios.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../nova.html'), 'utf8');
const source = html.match(/<script type="text\/plain" id="app-source">([\s\S]*?)<\/script>/)[1];
const trecho = (inicio, fim) => { const i = source.indexOf(inicio), f = source.indexOf(fim, i); assert.ok(i > 0 && f > i, `${inicio} sumiu do nova.html`); return source.slice(i, f); };
const ctx = vm.createContext({ money: (v) => `R$ ${v}`, hojeISO: () => '2026-12-25', compactDate: (d) => d, horaFalada: () => '' });
vm.runInContext([
  trecho('const SEPARA_ANOTACAO = ', '// TEXTO LONGO RECOLHIDO.'),
  trecho('function esperandoCliente(', 'function cobrancaTentativas('),
  trecho('function quandoFalado(', '// Sempre gera uma mensagem pronta'),
  trecho('const semAcento = ', '// Card de AÇÃO do Painel'),
].join('\n'), ctx);
const f = (nome) => (...args) => vm.runInContext(nome, ctx)(...args);
const acaoDeAgora = f('acaoDeAgora');
const anotacoesDaAcao = (t) => Array.from(f('anotacoesDaAcao')(t));

const DIARIO = [
  '[28/11 auditoria 14h40] ATUAL: VISITA COMBINADA dia 07/12, sem horário. Pedir a hora no dia 05/12. Fonte: coleta 28/11, áudio das 13h02.',
  '[12/11 auditoria] Mandar o orçamento de R$ 1.234. Cliente pediu pra entregar até o fim do ano.',
  '[03/11] Pedir as medidas.',
].join('\n');

test('vale a primeira anotação, com a data curta e sem o rodapé da fonte', () => {
  assert.equal(acaoDeAgora(DIARIO), '28/11 · VISITA COMBINADA dia 07/12, sem horário. Pedir a hora no dia 05/12.');
  assert.equal(anotacoesDaAcao(DIARIO).length, 3);
  assert.match(anotacoesDaAcao(DIARIO)[0], /Fonte: coleta 28\/11/, 'nas anotações o texto continua inteiro');
});

test('anotação nova no meio da linha, com "\\n" escrito e texto simples', () => {
  assert.equal(acaoDeAgora('[28/11 Fulano] Ligar às 9h. [20/11 Fulano] Mandar foto do tecido.'), '28/11 · Ligar às 9h.');
  assert.equal(acaoDeAgora('Buscar o sofá sábado\\nAntes: pediu desconto'), 'Buscar o sofá sábado');
  assert.equal(acaoDeAgora('Buscar o sofá'), 'Buscar o sofá');
  assert.equal(acaoDeAgora('Combinar por [WhatsApp] a retirada'), 'Combinar por [WhatsApp] a retirada', 'colchete sem data não separa');
  for (const vazio of [null, undefined, '', '   ']) assert.equal(acaoDeAgora(vazio), '');
});

test('linha só de controle da auditoria dá a vez pra seguinte', () => {
  assert.equal(acaoDeAgora('homologado pela coleta de 28/10\nBuscar a poltrona na quinta'), 'Buscar a poltrona na quinta');
  assert.equal(acaoDeAgora('[28/10] No resumo do Mural de 28/10.\n[27/10] Mandar a cor do tecido'), '27/10 · Mandar a cor do tecido');
  assert.equal(acaoDeAgora('homologado pela coleta de 28/10'), 'homologado pela coleta de 28/10', 'se só tem ela, mostra ela');
});

test('a fonte só sai quando é rodapé: combinado escrito depois dela não some', () => {
  const comprido = `Tecido azul confirmado. Fonte: cliente pediu em 11/11. ${'O marrom ficou superado e a nota já foi trocada. '.repeat(5)}`.trim();
  assert.equal(acaoDeAgora(comprido), comprido);
});

test('a sugestão de mensagem e a cobrança leem só a anotação de agora', () => {
  const svc = { status: 'agendado', titulo: 'Sofá — Cliente Teste', clientes: { nome: 'Cliente Teste', endereco: 'Rua Um' }, proxima_acao: DIARIO };
  const visita = { tipo: 'presencial', titulo: 'Visita ao Cliente Teste', data: '2026-12-26' };
  const msg = f('mensagemPadraoCompromisso')(visita, svc, '2026-12-25');
  assert.doesNotMatch(msg, /pronto/, 'o "entregar até" de novembro não vira "já está pronto, posso levar?"');
  assert.match(msg, /tirar as medidas/);
  const producao = { proxima_acao: '[08/12] Em produção.\n[01/11] Aguardando resposta do cliente' };
  assert.equal(f('esperandoCliente')({ titulo: 'Sofá do Cliente Teste' }, producao), false);
});

test('nenhuma tela volta a imprimir o diário inteiro', () => {
  // Mostrar `proxima_acao` crua é a volta do problema: lista usa acaoDeAgora, card e ficha usam AcaoComHistorico.
  const cruas = source.split('\n').filter((l) => /\{(?:s|svc|service|x)\??\.proxima_acao\}/.test(l) && !/<AcaoComHistorico /.test(l));
  assert.deepEqual(cruas.map((l) => l.trim().slice(0, 120)), []);
  assert.ok((source.match(/<AcaoComHistorico texto=/g) || []).length >= 2, 'card e ficha');
  assert.ok((source.match(/acaoDeAgora\(/g) || []).length >= 10, 'as listas');
  assert.match(html, /\.tres-linhas\{display:-webkit-box!important;-webkit-line-clamp:3/);
});
