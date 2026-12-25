// TEMA (Diego, 14/11/2026: "em vez de mudar a cor, poderia fazer o tema... aí eu poderia voltar ou ir para outro tema").
// Toda cor do CSS do app é uma variável --c-<hex> que vale a própria cor; o tema "azul e dourado" troca os valores em
// html[data-tema="marca"]. Este teste confere que o marrom continua igual, que não sobrou cor solta (que não mudaria
// de tema), que as cores que o Diego quis manter não mudam, e que a escolha entra antes de desenhar e tem botão.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(raiz, 'nova.html'), 'utf8');
const ini = html.indexOf('<style>');
const css = html.slice(ini, html.indexOf('</style>', ini)).replace(/\/\*[\s\S]*?\*\//g, '');
const source = html.match(/<script type="text\/plain" id="app-source">([\s\S]*?)<\/script>/)[1];
const HEX = /(?<![&\w%])#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z])/g;
const padrao = css.match(/:root\{--fonte-titulo:[^}]*\}/);
const tema = css.match(/html\[data-tema="marca"\]\{([^}]*)\}/);

test('cada variável de cor usada existe e vale a própria cor (o marrom não muda)', () => {
  assert.ok(padrao, 'bloco :root das cores sumiu');
  const definidas = new Map([...padrao[0].matchAll(/--c-([0-9a-f]{3,8}):(#[0-9a-fA-F]{3,8})/g)].map((m) => [m[1], m[2].toLowerCase()]));
  for (const [nome, valor] of definidas) assert.equal(valor, '#' + nome, `--c-${nome} tem que valer #${nome}`);
  const usadas = new Set([...css.matchAll(/var\(--c-([0-9a-f]{3,8})\)/g)].map((m) => m[1]));
  const faltando = [...usadas].filter((n) => !definidas.has(n));
  assert.deepEqual(faltando, [], 'cor usada sem definição no :root das cores');
});

test('não sobrou cor solta no CSS (ela não trocaria de tema)', () => {
  const semDefinicoes = css.replace(/:root\{[^}]*\}/g, '').replace(/html\[data-tema="\w+"\][^{]*\{[^}]*\}/g, '');
  const soltas = [...semDefinicoes.matchAll(HEX)].map((m) => m[0]);
  assert.deepEqual(soltas, [], 'escreva var(--c-<hex>) e ponha a variável no :root das cores');
});

test('o tema azul e dourado mantém WhatsApp, Remoto, Quente, atrasado, aviso de erro e cards ligados', () => {
  assert.ok(tema, 'bloco do tema sumiu');
  for (const fica of ['147a40', '1e9a55', '0b562c', '7fd6c9', 'ffb454', 'f0921f', 'e0b04a', '5cc3b5', 'b48ee6', 'e48aa7', '6aa9e9', 'df6a5d', '48221e', '8f4d44', 'ffd8d2', '2e1213', '170a0b']) {
    assert.doesNotMatch(tema[1], new RegExp(`--c-${fica}[0-9a-f]*:`), `#${fica} tem que ficar igual nos dois temas`);
  }
  assert.match(tema[1], /--orange:#/, 'o laranja vira dourado');
  assert.match(tema[1], /--bg:#/, 'o fundo vira azul');
});

test('a escolha entra antes de desenhar, o menu "⋯" troca o tema e os três lugares dizem a mesma coisa', () => {
  const cabeca = html.slice(0, ini);
  const estoque = fs.readFileSync(path.join(raiz, 'estoque.html'), 'utf8');
  const lista = source.match(/const TEMAS = \[([\s\S]*?)\];/)[1];
  const temas = [...lista.matchAll(/id: "(\w+)", nome: "([^"]+)", barra: "(#[0-9a-f]{6})"/g)].map(([, id, nome, barra]) => ({ id, nome, barra }));
  assert.deepEqual(temas.map((t) => t.id), ['marrom', 'marca', 'veludo'], 'tema novo entra no fim; nenhum sai');
  assert.match(cabeca, /localStorage\.getItem\("tb-tema"\)/);
  assert.match(cabeca, /setAttribute\("data-tema",tbTema\)/);
  for (const { id, barra } of temas) {
    if (id === 'marrom') continue; // o marrom é a página sem data-tema
    assert.ok(cabeca.includes(`tbTema==="${id}"?"${barra}"`), `${id}: o script do <head> tem que pintar a barra do sistema de ${barra}`);
    assert.ok(estoque.includes(`m==="${id}"?"${barra}"`), `${id}: o script do estoque.html tem que ser igual`);
    assert.ok(css.includes(`html[data-tema="${id}"]{`) && estoque.includes(`html[data-tema="${id}"]{`), `${id}: sem bloco de cores no nova.html ou no estoque.html`);
  }
  assert.match(source, /TEMAS\.map\(\(t\) => <button/);
  assert.match(source, /setTema\(t\.id\)/);
  assert.match(source, /window\.localStorage\.setItem\("tb-tema", tema\)/);
});

test('as letras do site existem no repositório', () => {
  for (const f of ['bricolage-grotesque-latin.woff2', 'manrope-latin.woff2', 'besley-latin.woff2', 'libre-franklin-latin.woff2']) {
    assert.ok(fs.statSync(path.join(raiz, 'fonts', f)).size > 10000, `fonts/${f}`);
    assert.match(css, new RegExp(`url\\(fonts/${f.replace('.', '\\.')}\\)`));
  }
});

test('no azul e dourado, letra clara em fundo que vira dourado entra na regra da letra escura', () => {
  const nomeadas = Object.fromEntries([...css.match(/:root\{--bg:[^}]*\}/)[0].matchAll(/(--[\w-]+):(#[0-9a-f]{3,8})/gi)].map((m) => [m[1], m[2]]));
  const marrom = { ...nomeadas, ...Object.fromEntries([...padrao[0].matchAll(/(--c-[0-9a-f]+):(#[0-9a-f]{3,8})/g)].map((m) => [m[1], m[2]])) };
  const azul = { ...marrom, ...Object.fromEntries([...tema[1].matchAll(/(--[\w-]+):(#[0-9a-f]{3,8})/gi)].map((m) => [m[1], m[2]])) };
  const rgb = (h) => { h = h.slice(1); if (h.length < 6) h = [...h.slice(0, 3)].map((c) => c + c).join('') + (h[3] ? h[3] + h[3] : ''); return [0, 2, 4, 6].map((i) => (i < 6 ? parseInt(h.slice(i, i + 2), 16) : h.length > 6 ? parseInt(h.slice(6, 8), 16) / 255 : 1)); };
  const cores = (v, mapa) => [...v.matchAll(/var\((--[\w-]+)\)|\bwhite\b/g)].map((m) => (m[1] ? mapa[m[1]] : '#fff')).filter(Boolean).map(rgb);
  const sobre = (c, f) => [0, 1, 2].map((i) => c[i] * c[3] + f[i] * (1 - c[3]));
  const lum = (c) => c.map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contraste = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const medir = (letra, fundo, mapa) => { const l = cores(letra, mapa)[0], fs = cores(fundo, mapa); if (!l || !fs.length) return null; const m = fs.reduce((s, c) => s.map((v, i) => v + c[i] / fs.length), [0, 0, 0, 0]); const f = sobre(m, rgb(mapa['--c-181412'])); return contraste(sobre(l, f), f); };
  const ouro = (css.match(/((?:html\[data-tema="marca"\] [^,{]+,?)+)\{color:#0a1f33/) || [, ''])[1].split(',').map((s) => s.replace('html[data-tema="marca"] ', '').trim());
  const coberto = (sel) => ouro.includes(sel) || (/\.primary\b/.test(sel) && !/confirmando/.test(sel) && ouro.includes('.primary:not(.confirmando)'));
  const ilegiveis = [];
  for (const [, sel, corpo] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/data-tema|^\s*[@:]/.test(sel)) continue;
    const letra = (corpo.match(/(?:^|;)color:([^;]+)/) || [])[1], fundo = (corpo.match(/(?:^|;)background(?:-color)?:([^;]+)/) || [])[1];
    if (!letra || !fundo) continue;
    const m = medir(letra, fundo, marrom), a = medir(letra, fundo, azul);
    if (m == null || a == null || m < 3 || a >= 3) continue;
    for (const s of sel.split(',').map((x) => x.trim())) if (!coberto(s)) ilegiveis.push(`${s} (${a.toFixed(2)}:1)`);
  }
  assert.deepEqual(ilegiveis, [], 'ponha estes seletores na regra "No dourado a letra fica azul-escura"');
});

// VELUDO E LINHO (25/12/2026): a raiz do tema tem os valores do linho (letra escura); o que fica direto no veludo troca
// as variáveis de base pra letra clara. Receita das imagens e do mapa de cores em docs/tema-veludo.md.
const regrasDoVeludo = [...css.matchAll(/html\[data-tema="veludo"\]([^{}]*)\{([^{}]*)\}/g)].map(([, sel, corpo]) => ({ sel, corpo }));
const variaveis = (corpo) => Object.fromEntries([...corpo.matchAll(/(--[\w-]+):(#[0-9a-fA-F]{3,8})/g)].map((m) => [m[1], m[2]]));

test('veludo e linho: toda cor do app tem o valor dela no tema (senão aparece marrom no meio do linho)', () => {
  const minhas = variaveis(regrasDoVeludo.filter((r) => !r.sel.trim()).map((r) => r.corpo).join(';'));
  const todas = [...padrao[0].matchAll(/(--c-[0-9a-f]{3,8}):/g)].map((m) => m[1]);
  assert.deepEqual(todas.filter((n) => !minhas[n]), [], 'cor nova: ponha também o valor do linho (letra escura, fundo claro) no bloco html[data-tema="veludo"]');
});

test('veludo e linho: as letras de base passam de 4,5 no linho e no veludo', () => {
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contraste = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const veludo = variaveis(regrasDoVeludo.find((r) => r.sel.includes(':is(.workspace,.lista-lateral')).corpo);
  const linho = variaveis(regrasDoVeludo.find((r) => r.sel.includes(':is(.content-card:not(.full)') && /--text:/.test(r.corpo)).corpo);
  for (const nome of ['--text', '--cream', '--muted', '--dim', '--orange', '--orange2', '--green', '--red', '--yellow']) {
    // o ponto mais escuro do linho e o mais claro do veludo que aparecem atrás de texto
    assert.ok(contraste(linho[nome], '#d9d3c5') >= 4.5, `${nome} no linho: ${contraste(linho[nome], '#d9d3c5').toFixed(1)}`);
    assert.ok(contraste(veludo[nome], '#123f4c') >= 4.5, `${nome} no veludo: ${contraste(veludo[nome], '#123f4c').toFixed(1)}`);
  }
});

test('veludo e linho: o tema não pesa no celular (imagem leve, sem desfoque e sem animação sem fim)', () => {
  const tudo = regrasDoVeludo.map((r) => r.corpo).join(';') + fs.readFileSync(path.join(raiz, 'estoque.html'), 'utf8').split('TEMA VELUDO E LINHO')[1];
  const usadas = new Set([...tudo.matchAll(/url\((tema\/veludo\/[\w-]+\.webp)\)/g)].map((m) => m[1]));
  const naPasta = fs.readdirSync(path.join(raiz, 'tema', 'veludo')).map((f) => 'tema/veludo/' + f);
  assert.deepEqual([...usadas].sort(), naPasta.sort(), 'imagem citada que não existe, ou imagem que ninguém usa');
  const peso = naPasta.reduce((s, f) => s + fs.statSync(path.join(raiz, f)).size, 0);
  assert.ok(peso < 120000, `as imagens do tema somam ${peso} bytes (teto 120 mil)`);
  assert.doesNotMatch(css.replace(/html\[data-tema="veludo"\][^{]*\{[^}]*\}/g, ''), /tema\/veludo\//, 'os outros temas não podem baixar as imagens');
  for (const { sel, corpo } of regrasDoVeludo) {
    assert.doesNotMatch(corpo, /(?:^|;)(?:-webkit-)?(?:backdrop-)?filter:(?!none)/, `${sel}: desfoque custa caro na rolagem`);
    assert.doesNotMatch(corpo, /(?:^|;)animation(?:-name)?:(?!none)/, `${sel}: o tema não cria animação`);
  }
});

test('veludo e linho: toda aba do menu tem o desenho dela', () => {
  const nav = source.slice(source.indexOf('const nav = ['), source.indexOf('];', source.indexOf('const nav = [')));
  const abas = [...nav.matchAll(/\{ id: "(\w+)", label:/g)].map((m) => m[1]);
  assert.ok(abas.length >= 12, 'lista de abas mudou de lugar');
  for (const id of [...abas, 'mais']) assert.ok(css.includes(`html[data-tema="veludo"] [data-aba="${id}"]{--ico:url(`), `aba ${id} sem desenho`);
});

test('trocar de tema: desenrola onde dá, troca na hora onde não dá', () => {
  const fonte = source.match(/function desenrolar\(trocar\) \{[\s\S]*?\n\}/)[0];
  const rodar = (comRecurso, animacaoDesligada) => {
    const passos = [];
    const documento = comRecurso ? { startViewTransition: (g) => { passos.push('pano'); g(); return { ready: Promise.reject(new Error('tela apagada')) }; } } : {};
    const desenrolar = new Function('document', 'window', 'ReactDOM', `${fonte}; return desenrolar;`)(documento, { matchMedia: () => ({ matches: animacaoDesligada }) }, { flushSync: (g) => { passos.push('junto'); g(); } });
    desenrolar(() => passos.push('trocou'));
    return passos;
  };
  assert.deepEqual(rodar(false, false), ['trocou']);
  assert.deepEqual(rodar(true, true), ['trocou']);
  assert.deepEqual(rodar(true, false), ['pano', 'junto', 'trocou'], 'a tela nova tem de estar pronta antes de o pano descer');
});
