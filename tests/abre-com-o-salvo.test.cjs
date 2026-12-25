// ABRIR COM O QUE JÁ ESTAVA SALVO (25/12/2026). A sessão vale 1 hora: quem abre o app de manhã está sempre com ela
// vencida. Sem sinal, o app ficava em "Preparando a central…" e caía na tela de login, com a agenda e os telefones
// guardados no aparelho. Este teste prende as regras: quem pode ver a cópia, o que não pode ser gravado por cima dela,
// o que acontece quando ela não cabe no aparelho e que a tela nunca diz "nenhum compromisso" sem ter lido a agenda.
// Roda sem instalar nada: node --test tests/abre-com-o-salvo.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../nova.html'), 'utf8');
const source = html.match(/<script type="text\/plain" id="app-source">([\s\S]*?)<\/script>/)[1];
const inicio = source.indexOf('const CACHE_OFFLINE');
const fim = source.indexOf('function idadeDoDado', inicio);
assert.ok(inicio > 0 && fim > inicio, 'os ajudantes da cópia ficam entre CACHE_OFFLINE e idadeDoDado');

const CHAVE_PUBLICA = 'sb_publishable_teste';
function montar({ limite = Infinity, guardado = {} } = {}) {
  const caixa = new Map(Object.entries(guardado));
  const pedidos = [];
  const relogio = { agora: 1000000, aoPassar: () => {} }; // a espera do toque anda neste relógio, sem demorar de verdade
  const rede = { caiu: false };
  const ctx = vm.createContext({
    window: { localStorage: {
      getItem: (k) => (caixa.has(k) ? caixa.get(k) : null),
      setItem: (k, v) => { if (v.length > limite) throw new Error('QuotaExceededError'); caixa.set(k, v); },
    } },
    SUPABASE_URL: 'https://projeto.supabase.co', SUPABASE_KEY: CHAVE_PUBLICA,
    STATUS_VIVOS: ['lead', 'orcamento', 'agendado', 'producao'],
    hojeISO: () => '2026-12-25', somarDias: () => '2026-08-27',
    Date: { now: () => relogio.agora }, URL, Response, Map, Object, JSON, String, Promise,
    setTimeout: (ok, ms) => { relogio.agora += ms; relogio.aoPassar(relogio.agora - 1000000); setImmediate(ok); },
    fetch: (alvo, opcoes) => {
      if (rede.caiu) return Promise.reject(new TypeError('Failed to fetch'));
      pedidos.push([String(alvo), (opcoes && opcoes.method) || 'GET', relogio.agora - 1000000]);
      return Promise.resolve(new Response('[]', { status: 200 }));
    },
  });
  vm.runInContext(source.slice(inicio, fim) + '\nthis.t = { lerCacheOffline, guardarCacheOffline, usuarioGuardado, fetchDoApp, avisoDeFalha, travarSalvo, comClientes, TRAVA_DO_SALVO, TRAVA_DO_SALVO_MS, CACHE_OFFLINE };', ctx);
  return { ...ctx.t, caixa, pedidos, relogio, rede };
}
const REST = 'https://projeto.supabase.co/rest/v1/';
const comLogin = (extra) => ({ ...extra, headers: new Headers({ apikey: CHAVE_PUBLICA, Authorization: 'Bearer token-do-diego' }) });
const semLogin = (extra) => ({ ...extra, headers: new Headers({ apikey: CHAVE_PUBLICA }) });

test('a cópia só abre pro mesmo login que a gravou; cópia antiga, sem dono, continua valendo', () => {
  const t = montar();
  assert.equal(t.guardarCacheOffline({ services: [], finances: [] }, 'u1'), 'inteira');
  assert.ok(t.lerCacheOffline('u1'));
  assert.equal(t.lerCacheOffline('outro'), null);
  t.caixa.set(t.CACHE_OFFLINE, JSON.stringify({ em: 1, pacote: { services: [] } }));
  assert.ok(t.lerCacheOffline('u1'));
  t.caixa.set(t.CACHE_OFFLINE, '{quebrado');
  assert.equal(t.lerCacheOffline('u1'), null);
});

test('sessão guardada no aparelho: vale mesmo vencida, não vale sem o token de renovar', () => {
  const chave = 'sb-projeto-auth-token';
  assert.equal(montar().usuarioGuardado(), null);
  assert.equal(montar({ guardado: { [chave]: JSON.stringify({ refresh_token: 'r', expires_at: 1, user: { id: 'u1' } }) } }).usuarioGuardado(), 'u1');
  assert.equal(montar({ guardado: { [chave]: JSON.stringify({ user: { id: 'u1' } }) } }).usuarioGuardado(), null);
  assert.equal(montar({ guardado: { [chave]: 'lixo' } }).usuarioGuardado(), null);
});

test('sem sinal, com a cópia na tela, nada é gravado: o pedido nem sai e volta com a frase do que fazer', async () => {
  const t = montar(); t.travarSalvo('sem-sinal');
  for (const method of ['POST', 'PATCH', 'DELETE']) {
    const r = await t.fetchDoApp(REST + 'agenda?id=eq.1', comLogin({ method }));
    assert.equal(r.status, 409); assert.match((await r.json()).message, /sem sinal, nada foi gravado/);
  }
  assert.equal(t.pedidos.length, 0);
});

test('toque dado enquanto a cópia atualiza espera a carga entrar e grava; se ela falha, não grava nada', async () => {
  const t = montar(); t.travarSalvo('atualizando');
  t.relogio.aoPassar = (ms) => { if (ms >= 3000) t.travarSalvo(null); };
  const toque = t.fetchDoApp(REST + 'agenda?id=eq.1', comLogin({ method: 'PATCH' }));
  assert.equal(t.TRAVA_DO_SALVO.esperando, 1, 'a faixa sabe que tem um toque esperando');
  assert.equal((await toque).status, 200); assert.equal(t.TRAVA_DO_SALVO.esperando, 0);
  assert.equal(t.pedidos.length, 1); assert.ok(t.pedidos[0][2] >= 3000, 'o pedido só saiu depois da carga');
  const f = montar(); f.travarSalvo('atualizando');
  f.relogio.aoPassar = (ms) => { if (ms >= 3000) f.travarSalvo('sem-sinal'); };
  const r = await f.fetchDoApp(REST + 'agenda?id=eq.1', comLogin({ method: 'PATCH' }));
  assert.equal(r.status, 409); assert.match((await r.json()).message, /nada foi gravado/); assert.equal(f.pedidos.length, 0);
  assert.equal(f.TRAVA_DO_SALVO.esperando, 0);
});

test('o sinal cai no meio do toque: a frase é em português e não diz que gravou nem que não gravou', async () => {
  const t = montar(); t.rede.caiu = true;
  const corpo = await (await t.fetchDoApp(REST + 'agenda?id=eq.1', comLogin({ method: 'PATCH' }))).json();
  assert.equal(corpo.message, 'sem sinal agora. Quando voltar, confira e toque de novo.');
  await assert.rejects(t.fetchDoApp(REST + 'agenda?select=*', comLogin()), /Failed to fetch/, 'leitura que falha continua falhando');
});

test('login que não renovou: a leitura volta como falta de sinal, nunca como lista vazia', async () => {
  const guardado = { 'sb-projeto-auth-token': JSON.stringify({ refresh_token: 'r', user: { id: 'u1' } }) };
  const t = montar({ guardado });
  const r = await t.fetchDoApp(REST + 'agua?select=*', semLogin());
  assert.equal(r.status, 401); assert.equal((await r.json()).code, ''); assert.equal(t.pedidos.length, 0);
  const novo = montar();
  assert.equal((await novo.fetchDoApp(REST + 'agua?select=*', semLogin())).status, 200, 'aparelho sem login guardado lê como antes');
});

test('o aviso de falha só fala em retomar quando alguma coisa foi gravada', () => {
  const { avisoDeFalha } = montar();
  assert.equal(avisoDeFalha({ code: 'TB_SALVO', message: 'sem sinal, nada foi gravado. Quando voltar, toque de novo.', nadaGravado: true }), 'Sem sinal, nada foi gravado. Quando voltar, toque de novo.');
  assert.equal(avisoDeFalha({ code: '42501', message: 'permissão negada', nadaGravado: true }), 'Não gravou: permissão negada');
  assert.equal(avisoDeFalha(new Error('caiu no passo 2')), 'A operação ficou visível para retomada: caiu no passo 2');
  assert.equal(avisoDeFalha(new Error('caiu no passo 2'), 'A entrega ficou visível para retomada: '), 'A entrega ficou visível para retomada: caiu no passo 2');
});

test('leitura, login, arquivo, função e rpc passam com a cópia na tela', async () => {
  const t = montar(); t.travarSalvo('sem-sinal');
  await t.fetchDoApp(REST + 'agenda?select=*', comLogin());
  await t.fetchDoApp(REST + 'rpc/push_segurar_lembrete', comLogin({ method: 'POST' }));
  await t.fetchDoApp('https://projeto.supabase.co/auth/v1/token?grant_type=refresh_token', semLogin({ method: 'POST' }));
  await t.fetchDoApp('https://projeto.supabase.co/storage/v1/object/fotos-servicos/x.jpg', comLogin({ method: 'POST' }));
  await t.fetchDoApp('https://projeto.supabase.co/functions/v1/push-enviar', comLogin({ method: 'POST' }));
  assert.equal(t.pedidos.length, 5);
});

test('a trava não prende o app: solta quando a carga entra e, no pior caso, em 20 segundos', async () => {
  const t = montar(); t.travarSalvo('atualizando');
  assert.equal((await t.fetchDoApp(REST + 'agenda', comLogin({ method: 'PATCH' }))).status, 200);
  assert.ok(t.pedidos[0][2] > 20000 && t.pedidos[0][2] < 20500, 'esperou os 20 segundos, nem mais nem menos');
  t.travarSalvo('atualizando'); t.travarSalvo(null);
  assert.equal((await t.fetchDoApp(REST + 'agenda', comLogin({ method: 'PATCH' }))).status, 200);
});

test('gravação sem login nunca sai: o banco responderia "certo" sem mudar linha nenhuma', async () => {
  const t = montar();
  for (const cab of [semLogin({ method: 'PATCH' }), { method: 'PATCH', headers: new Headers({ Authorization: 'Bearer ' + CHAVE_PUBLICA }) }]) {
    const r = await t.fetchDoApp(REST + 'agenda?id=eq.1', cab);
    assert.equal(r.status, 409); assert.match((await r.json()).message, /nada foi gravado/);
  }
  assert.equal(t.pedidos.length, 0);
});

test('cópia que não cabe encolhe o texto do que já acabou, e nenhuma linha nem valor some', () => {
  const texto = 'x'.repeat(4000);
  const pacote = {
    services: [
      { id: 's1', status: 'producao', valor_total: 10, proxima_acao: texto, utm_source: 'google', gclid: 'abc', tracking_ref: 'BH-1' },
      { id: 's2', status: 'entregue', valor_total: 20, proxima_acao: texto, descricao: texto },
    ],
    finances: [
      { id: 'f1', data: '2026-07-01', status: 'pago', valor: 5, descricao: texto },
      { id: 'f2', data: '2026-07-01', status: 'a_pagar', valor: 7, descricao: texto },
      { id: 'f3', data: '2026-12-20', status: 'pago', valor: 9, descricao: texto },
    ],
    agendaHistorico: [{ id: 'a1', data: '2026-07-01' }, { id: 'a2', data: '2026-12-20' }],
    mural: Array.from({ length: 50 }, (_, i) => ({ id: i })),
  };
  const t = montar({ limite: 17000 });
  assert.equal(t.guardarCacheOffline(pacote, 'u1'), 'enxuta');
  const p = t.lerCacheOffline('u1').pacote;
  assert.deepEqual(p.services.map((s) => [s.id, s.valor_total, s.proxima_acao.length]), [['s1', 10, 4000], ['s2', 20, 160]]);
  assert.deepEqual(p.finances.map((f) => [f.id, f.valor, f.descricao.length]), [['f1', 5, 80], ['f2', 7, 4000], ['f3', 9, 4000]]);
  assert.equal(p.services[0].utm_source, undefined); assert.equal(p.services[0].gclid, undefined); assert.equal(p.services[0].tracking_ref, 'BH-1');
  assert.deepEqual(p.agendaHistorico.map((a) => a.id), ['a2']); assert.equal(p.mural.length, 20);
  assert.equal(pacote.services[1].proxima_acao.length, 4000, 'o que está na tela não é mexido');
});

test('nem a enxuta cabe: fica a cópia que já tinha', () => {
  const t = montar({ limite: 100, guardado: { 'tb-novo-cache-offline': JSON.stringify({ em: 1, pacote: { a: 1 } }) } });
  assert.equal(t.guardarCacheOffline({ services: [{ id: 's', status: 'producao', proxima_acao: 'y'.repeat(500) }], finances: [] }, 'u1'), null);
  assert.equal(t.lerCacheOffline('u1').pacote.a, 1);
});

test('o cliente de cada serviço é ligado pela lista; cópia antiga, com o cliente dentro, fica como está', () => {
  const t = montar();
  const r = t.comClientes([{ id: 's1', cliente_id: 'c1' }, { id: 's2', cliente_id: 'sumiu' }, { id: 's3', cliente_id: 'c1', clientes: { nome: 'de antes' } }], [{ id: 'c1', nome: 'Ana', telefone: 't' }]);
  assert.equal(r[0].clientes.nome, 'Ana'); assert.equal(r[1].clientes, null); assert.equal(r[2].clientes.nome, 'de antes');
  assert.equal(t.comClientes(undefined, undefined).length, 0);
});

test('a consulta dos serviços não traz mais o cliente repetido, e a tela liga os dois ao aplicar', () => {
  const carga = source.slice(source.indexOf('const loadAll = useCallback'), source.indexOf('firstError = [cx, cl, sv'));
  assert.match(carga, /db\.from\("servicos"\)\.select\("\*,profissional_cadastro:/);
  assert.doesNotMatch(carga, /select\("\*,clientes\(/);
  assert.match(source, /setServices\(comClientes\(p\.services, p\.customers\)\)/);
});

test('sem nada lido ainda a tela diz que está carregando, nunca que não há compromisso', () => {
  assert.match(source, /const temDados = demo \|\| salvoDesde != null \|\| offlineDesde != null \|\| recargaN > 0;/);
  assert.match(source, /\{!temDados && tab !== "estoque" \? <SemDadosAinda /);
  assert.match(source, /if \(!session && !demo && !abertoPelaCopia\) return/);
});

test('o login recusado larga a cópia; a falta de sinal, não', () => {
  const boot = source.slice(source.indexOf('const pedidoSessao = client.auth.getSession()'), source.indexOf('authSub = listener.data.subscription'));
  assert.match(boot, /else if \(!usuarioGuardado\(\)\) largarSalvo\(\);/);
  assert.match(boot, /evento === "SIGNED_OUT"\) largarSalvo\(\);/);
  assert.match(source, /createClient\(SUPABASE_URL, SUPABASE_KEY, \{ global: \{ fetch: fetchDoApp \} \}\)/);
});

test('a faixa da água nasce junto com a cópia: o último copo fica guardado no aparelho', () => {
  const de = source.indexOf('const AGUA_GUARDADA'), ate = source.indexOf('function ContadorAgua(', de);
  assert.ok(de > 0 && ate > de);
  const caixa = new Map();
  let cheio = false;
  const ctx = vm.createContext({ Number, String, window: { localStorage: {
    getItem: (k) => (caixa.has(k) ? caixa.get(k) : null),
    setItem: (k, v) => { if (cheio) throw new Error('QuotaExceededError'); caixa.set(k, v); },
  } } });
  vm.runInContext(source.slice(de, ate) + '\nthis.t = { aguaGuardada, guardarAgua };', ctx);
  assert.equal(ctx.t.aguaGuardada(), null, 'aparelho novo: a faixa espera o banco, como antes');
  ctx.t.guardarAgua(1700000000000);
  assert.equal(ctx.t.aguaGuardada(), 1700000000000);
  cheio = true;
  assert.doesNotThrow(() => ctx.t.guardarAgua(1700000009999), 'aparelho sem espaço não derruba o Painel');
  assert.equal(ctx.t.aguaGuardada(), 1700000000000);
  const card = source.slice(ate, source.indexOf('\nfunction ', ate + 10));
  assert.match(card, /setUltima\(t\); setCarregou\(true\); guardarAgua\(t\);/, 'cada leitura do banco atualiza o guardado');
  assert.match(card, /if \(emDia && !jaNaTela\.current\) return null;/, 'a que já está na tela não some sozinha');
});

test('na abertura, o bloco que nasce dentro da tela aparece direto; o de baixo e o que vem depois do toque seguem a cascata', () => {
  const de = source.indexOf('// CASCATA AO ROLAR'), ate = source.indexOf('// INCLINAÇÃO 3D', de);
  assert.ok(de > 0 && ate > de);
  const bloco = (top) => {
    const classes = new Set();
    return { nodeType: 1, classes, style: { setProperty() {} }, classList: { add: (c) => classes.add(c) }, getBoundingClientRect: () => ({ top }) };
  };
  const painel = (blocos) => ({ nodeType: 1, closest() { return this; }, querySelectorAll: () => blocos });
  const escuta = {}; let chegou;
  const ctx = vm.createContext({
    semMovimento: () => false, setTimeout: () => 0, clearTimeout() {},
    IntersectionObserver: class { observe() {} unobserve() {} },
    MutationObserver: class { constructor(f) { chegou = (no) => f([{ addedNodes: [no] }]); } observe() {} },
    document: { body: {}, addEventListener: (ev, f) => { escuta[ev] = f; }, querySelectorAll: () => [] },
  });
  ctx.window = ctx; ctx.innerHeight = 800;
  vm.runInContext(source.slice(de, ate), ctx);
  const abertura = [bloco(100), bloco(640), bloco(1500)];
  chegou(painel(abertura));
  assert.deepEqual(abertura.map((b) => b.classes.has('revela')), [false, false, true]);
  chegou(painel(abertura));
  assert.deepEqual(abertura.map((b) => b.classes.has('revela')), [false, false, true], 'bloco que já apareceu não é escondido de novo');
  escuta.pointerdown();
  const depois = [bloco(100)];
  chegou(painel(depois));
  assert.equal(depois[0].classes.has('revela'), true);
});
