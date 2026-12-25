// Listas compridas em partes (25/12/2026): Leads e Clientes desenhavam a base inteira a cada abertura e a cada letra da
// busca. Aqui a regra: 40 por vez, a parte seguinte entra por cima da anterior, e busca ou filtro novo começa do alto.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'nova.html'), 'utf8');
const fonte = html.match(/<script type="text\/plain" id="app-source">([\s\S]*?)<\/script>/)[1];

function bloco(inicio, fim) {
  const i = fonte.indexOf(inicio); assert.ok(i >= 0, `não achei: ${inicio}`);
  const f = fonte.indexOf(fim, i); assert.ok(f > i, `não achei o fim: ${fim}`);
  return fonte.slice(i, f);
}
// Um useState que guarda o valor entre uma chamada e outra, como o React faz com um componente montado.
function montar() {
  const guardado = { valor: undefined, tem: false };
  const ctx = vm.createContext({
    Math,
    useState: (inicial) => {
      if (!guardado.tem) { guardado.valor = inicial; guardado.tem = true; }
      return [guardado.valor, (v) => { guardado.valor = v; }];
    },
  });
  vm.runInContext(bloco('function useEmPartes(', 'function MaisDaLista(') + '\nthis.useEmPartes = useEmPartes;', ctx);
  return ctx.useEmPartes;
}
const lista = (n) => Array.from({ length: n }, (_, i) => i);

test('mostra 40 e diz quantos faltam; cada pedido traz mais 40 até acabar', () => {
  const usar = montar();
  let p = usar(lista(95), 'todos|');
  assert.equal(p.mostrados.length, 40); assert.equal(p.faltam, 55);
  p.mais(); p = usar(lista(95), 'todos|');
  assert.equal(p.mostrados.length, 80); assert.equal(p.faltam, 15); assert.equal(p.mostrados[0], 0);
  p.mais(); p = usar(lista(95), 'todos|');
  assert.equal(p.mostrados.length, 95); assert.equal(p.faltam, 0);
});

test('busca ou filtro novo começa do alto, e a lista curta aparece inteira', () => {
  const usar = montar();
  let p = usar(lista(300), 'todos|'); p.mais(); p.mais();
  assert.equal(usar(lista(300), 'todos|').mostrados.length, 80, 'dois avisos seguidos da mesma tela pedem uma parte só');
  assert.equal(usar(lista(300), 'todos|mar').mostrados.length, 40, 'a busca nova voltou pro começo');
  p = usar(lista(7), 'todos|maria');
  assert.equal(p.mostrados.length, 7); assert.equal(p.faltam, 0);
});

test('Leads, Clientes e Mural desenham só a parte, e o número do título conta a lista inteira', () => {
  const leads = bloco('function LeadsView(', '// Colapsado: só o essencial');
  const clientes = bloco('function CustomersView(', '// LOCALIZAÇÃO EXATA DO CLIENTE');
  const mural = bloco('function MuralView(', '// HISTÓRICO DE PREÇO DE MÃO DE OBRA');
  for (const [nome, corpo] of [['Leads', leads], ['Clientes', clientes], ['Mural', mural]]) {
    assert.match(corpo, /\{partes\.mostrados\.map\(/, `${nome} desenha a parte`);
    assert.match(corpo, /<MaisDaLista faltam=\{partes\.faltam\} mais=\{partes\.mais\} \/>/, `${nome} tem o botão no fim`);
  }
  assert.match(leads, /\{visible\.length\} serviços ativos/);
  assert.match(clientes, /\{visible\.length\} clientes/);
  assert.match(leads, /useEmPartes\(visible, `\$\{filtroStatus\}\|\$\{search\}`\)/);
  assert.match(clientes, /useEmPartes\(visible, `\$\{soQuebrados\}\|\$\{search\}`\)/);
});
