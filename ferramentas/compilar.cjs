// Gera o nova.compilado.js: o app do nova.html já compilado, pra o celular não ter que compilar.
//
// Uso, na raiz do repositório, SEMPRE que o nova.html mudar:
//   BAHIA_BABEL_PATH=<caminho>/@babel/standalone/babel.min.js node ferramentas/compilar.cjs
//
// POR QUE EXISTE (25/12/2026): o app é um arquivo só, compilado pelo Babel no navegador uma vez por versão publicada.
// Medido num celular simulado (processador 5x mais lento), a primeira abertura depois de publicar levava 10 a 11 s em
// 4G bom e 16 a 18 s em 4G fraco. Com este arquivo na publicação, ela cai pra 2,3 s e 5,5 s.
//
// NÃO É UM BUILD DO QUAL O APP DEPENDA. A primeira linha traz o SHA-256 do fonte que deu origem ao arquivo e o tamanho dele. O nova.html
// só usa esta cópia se o número bater com o do fonte dele; se alguém publicar sem rodar isto, se o arquivo não chegar ou
// vier de outra versão, o app compila no aparelho, como sempre foi. tests/nova-compila.test.cjs reprova o esquecimento.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const RAIZ = path.join(__dirname, '..');
const ABRE = '<script type="text/plain" id="app-source">';

function fonteDoApp(html) {
  const ini = html.indexOf(ABRE);
  const fim = ini < 0 ? -1 : html.indexOf('</script>', ini);
  if (ini < 0 || fim < 0) throw new Error('não achei <script type="text/plain" id="app-source"> no nova.html');
  return html.slice(ini + ABRE.length, fim);
}

const hashDo = (texto) => createHash('sha256').update(texto, 'utf8').digest('hex');

// Os presets são os mesmos do montar(), no fim do nova.html. Sem comentários: cai de 341 pra 209 KB comprimidos.
function compilar(fonte, Babel) {
  const codigo = Babel.transform(fonte, { presets: [['react', { runtime: 'classic' }], 'typescript'], filename: 'app.tsx', comments: false }).code;
  // A 1ª linha tem sempre o mesmo comprimento (tamanho em 9 dígitos), pra o total poder contar com ela.
  const linha = (total) => `/*tb-fonte:${hashDo(fonte)}:${String(total).padStart(9, '0')}*/\n`;
  const corpo = `${codigo}\n`;
  return linha(linha(0).length + corpo.length) + corpo;
}

module.exports = { fonteDoApp, hashDo, compilar };

if (require.main === module) {
  if (!process.env.BAHIA_BABEL_PATH) { console.error('Defina BAHIA_BABEL_PATH=<caminho>/@babel/standalone/babel.min.js'); process.exit(1); }
  const Babel = require(process.env.BAHIA_BABEL_PATH);
  const fonte = fonteDoApp(fs.readFileSync(path.join(RAIZ, 'nova.html'), 'utf8'));
  const saida = compilar(fonte, Babel);
  fs.writeFileSync(path.join(RAIZ, 'nova.compilado.js'), saida);
  console.log(`nova.compilado.js: ${Math.round(saida.length / 1024)} KB, fonte ${hashDo(fonte).slice(0, 12)}, Babel ${Babel.version}`);
}
