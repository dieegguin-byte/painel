// ACERTOS DE TELA (25/12/2026). Os defeitos foram achados medindo todas as telas a 360 px: texto por cima de texto, texto
// fora da caixa e letra da cor do fundo. Aqui fica o que dá pra conferir sem navegador.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'nova.html'), 'utf8');
const source = html.match(/<script type="text\/plain" id="app-source">([\s\S]*?)<\/script>/)[1];
const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
const corte = (de, ate) => {
  const inicio = source.indexOf(de);
  const fim = source.indexOf(ate, inicio);
  assert.ok(inicio >= 0 && fim > inicio, `${de} deve preceder ${ate}`);
  return source.slice(inicio, fim);
};

test('nenhum número aparece com plural entre parênteses ("3 conta(s)")', () => {
  // O monitor técnico não está montado em tela nenhuma, e o que vai pro histórico ou pro Claude não é título de tela.
  const forasDaTela = /ocorrencias?\.length|dados\.total|trabalhos\.length|lista\.length|estado\.faltaChegar|itens\.length\} arquivo/;
  const achados = source.split('\n').filter((linha) => {
    const l = linha.trim();
    if (l.startsWith('//') || l.startsWith('*') || l.startsWith('{/*')) return false;
    return /(\}|\+ ")\s?[a-zà-ú]+\((s|is|ns|es)\)/.test(l) && !forasDaTela.test(l);
  });
  assert.deepEqual(achados.map((l) => l.trim().slice(0, 140)), []);
});

test('nome e valor não se separam na virada da linha, nem o sinal de menos do valor', () => {
  const ctx = vm.createContext({});
  vm.runInContext(corte('function semQuebra(', 'function compactDate('), ctx);
  assert.equal(ctx.semQuebra('Nubank PJ -R$ 991,19'), 'Nubank\u00a0PJ\u00a0-\u2060R$\u00a0991,19');
});

test('categoria do banco vira texto de gente', () => {
  const ctx = vm.createContext({});
  vm.runInContext(corte('const NOME_DA_CATEGORIA', 'function CabecalhoDaConta(').split('\n').filter((l) => /NOME_DA_CATEGORIA/.test(l)).join('\n') + '\nthis.nomeDaCategoria = nomeDaCategoria;', ctx);
  assert.equal(ctx.nomeDaCategoria('recebimento_cliente'), 'Recebido de cliente');
  assert.equal(ctx.nomeDaCategoria('mao_de_obra').includes('_'), false);
  assert.equal(ctx.nomeDaCategoria(null), '');
});

test('água: passou de um dia sem anotar, o contador diz a data e para de contar horas', () => {
  assert.match(source, /const AGUA_SEM_ANOTAR_MIN = 24 \* 60;/);
  const inicio = source.indexOf('function ContadorAgua(');
  assert.match(source.slice(inicio, source.indexOf('\nfunction ', inicio)), /semAnotar \? `Nenhum copo anotado desde \$\{diaDoUltimo\}`/);
});

test('rotina com mais de 3 dias de atraso vira uma linha, e o toque no nome abre a inteira', () => {
  const rotinas = source.slice(source.indexOf('function RotinasCard('), source.indexOf('// CONTADOR DE ÁGUA'));
  assert.match(rotinas, /const emLinha = \(\{ r, st \}\) => st\.estado === "vencida" && st\.dias < -3 && !inteiras\[r\.id\];/);
  assert.match(rotinas, /setInteiras\(\(atual\) => \(\{ \.\.\.atual, \[r\.id\]: true \}\)\)/);
  // O Feito é o mesmo nas duas formas: uma função só.
  assert.equal((rotinas.match(/\{botaoFeito\(r\)\}/g) || []).length, 2);
});

test('proposta com a Manu desligada só oferece o que acontece de verdade', () => {
  const inicio = source.indexOf('function PropostasCard(');
  const card = source.slice(inicio, source.indexOf('\nfunction ', inicio));
  assert.match(card, /\{MANU_LIGADA && <button type="button" className="primary" disabled=\{busy\} onClick=\{\(\) => setConfirmando\(true\)\}>✅ Aprovar e mandar<\/button>\}/);
  assert.match(card, /\{MANU_LIGADA && <button [^\n]*✍️ Recado pra mudar<\/button>\}/);
  assert.match(card, /📲 Já mandei/, 'o Já mandei não depende da Manu');
  assert.match(card, /if \(!lista\.length && !chegouPorLink\) return null;/);
});

test('busca dentro da conversa vai como texto JSON: lista de objetos virava "[object Object]" e o banco recusava', () => {
  assert.equal(/\.contains\("conversa", \[/.test(source), false);
  assert.ok((source.match(/\.contains\("conversa", JSON\.stringify\(/g) || []).length >= 4);
});

test('data vencida em Produção não é vermelho em cima de vermelho', () => {
  const regra = css.match(/\.mat-item \.mat-prazo\.atrasado\{([^}]*)\}/);
  assert.ok(regra, 'falta a regra da data vencida');
  const cor = regra[1].match(/(?:^|;)color:([^;]+)/);
  const fundo = regra[1].match(/background:([^;]+)/);
  assert.ok(cor && fundo && cor[1] !== fundo[1]);
});

test('cada aba abre do alto, e fechar a ficha com o voltar do celular não perde o lugar na lista', () => {
  const casa = source.slice(source.indexOf('\nfunction Home('), source.indexOf('function FaixaDoSalvo('));
  // A rolagem até um card (Agenda aberta pelo aviso) é por tempo, depois do desenho: por isso aqui é o efeito de antes de pintar.
  assert.match(casa, /React\.useLayoutEffect\(\(\) => \{\s*if \(abaNaTela\.current === tab\) return;\s*abaNaTela\.current = tab; window\.scrollTo\(0, 0\);\s*\}, \[tab\]\);/);
  const manual = casa.indexOf('window.history.scrollRestoration = "manual"'), primeiroVoltar = casa.indexOf('window.history.back()');
  assert.ok(manual > 0 && manual < primeiroVoltar, 'o navegador não mexe na altura quando a guarda do voltar sai');
});
