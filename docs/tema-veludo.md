# Tema "Veludo e linho"

Terceiro tema do app (25/12/2026, pedido do Diego: "Faz outro Tema no meu app No Máximo para ver"). Escolhe no menu "⋯",
ao lado do marrom e do azul e dourado, que não mudaram. É o único tema claro: os cards são de linho cru, com letra escura,
pra ler no sol; o fundo é veludo petróleo, com capitonê e tachas de latão no alto.

## As regras do desenho

- **Vermelho só em atraso.** No Painel, a linha da costura do card fica vermelha (`--costura`) e o selo também. No card de
  compromisso, a fita da hora e a tira da beira ficam vermelhas: amarelo é "ainda vem", vermelho é "passou". Na Agenda, o dia
  de hoje fica petróleo (`dia-hoje`), porque hoje não é atraso. Fora disso, nada é vermelho (o aviso de "não salvou" é a exceção).
- **Fita métrica amarela só em hora e contagem**: a caixa da hora, os números do menu, a régua do card de hoje e a faixa do
  alarme.
- **Petróleo cheio é botão de ação no linho; em cima do veludo a ação é latão** (o "+" e o "+ Item" do Estoque), senão ela some.
  Escolha (filtro, aba) vira etiqueta de linho. Segundo toque que confirma (`confirmando`) fica amarelo.
- Card dentro de card não leva costura de novo: vira algodão liso, senão a tela enche de linha. A pergunta "De onde saiu?" é uma
  etiqueta de algodão esverdeada; na lista de contas aberta no Painel ela sai de baixo da conta que foi tocada.
- WhatsApp continua no verde de sempre (`#147a40`) e Remoto no tom água.
- Nada de desfoque, filtro ou animação sem fim: o tema não pode deixar o app mais lento que os outros.

## Como as cores funcionam

O bloco `html[data-tema="veludo"]{…}` da raiz tem o valor de **todas** as `--c-<hex>` do app no linho. Depois vêm dois blocos:

1. "no veludo": `.workspace`, listas que abrem por cima, menu de baixo, barra do computador. Troca só as variáveis de base
   (`--text`, `--muted`, `--line`…) pra letra clara.
2. "no linho": cada tipo de card (e campo de digitar) devolve a letra escura.

A cor de cada card sai de duas variáveis: `--tira` (a beira esquerda) e `--tinge` (o linho tingido: cards ligados, Follow-up, água
atrasada). O valor "sem cor" fica numa regra com `:where()`, que pesa zero. Não ponha esse valor na regra do retalho: ela pesa mais que
as regras de estado, e foi assim que atrasado, ligado e etapa do funil saíram todos iguais na primeira versão. Estado novo de card no
app (`.algum-card.estado{border-left-color…}`) precisa de uma linha no bloco "a cor do card" (o teste cobra).

Card novo que fique direto no veludo: ponha a classe dele na lista do bloco 2 e, se for um retalho costurado, na regra
"retalho de linho com pesponto". Cor nova no app: ponha o valor do linho no bloco da raiz (`tests/tema.test.cjs` cobra).

A troca de tema no menu "⋯" desce o tema novo por cima do outro, como pano desenrolando (`desenrolar`, com
`document.startViewTransition`). Vale pros três temas. Onde não existe, ou com animação desligada no celular, troca na hora. Encostar
o dedo no meio termina o pano e o toque vale. As imagens e as letras começam a baixar quando o menu "⋯" abre, e o toque no tema
espera por elas até 1,5 s (`escolherTema`), pra não descer pano liso na primeira vez.

## As imagens (`tema/veludo/`, 99 KB ao todo; só baixam neste tema ou quando o menu "⋯" abre)

O `sw.js` usa a cópia do aparelho primeiro (v31). Mudou o desenho de uma delas: troque o nome do arquivo ou suba a `VERSAO`.

| Arquivo | O que é | Tamanho na tela |
| --- | --- | --- |
| `capitone.webp` | capitonê de losango, 2 repetições, emenda sem costura | 240 × 141 px, `repeat-x` |
| `tachas.webp` | fileira de 8 tachas de latão com sombra | 88 × 14 px, `repeat-x` |
| `veludo.webp` | veludo liso com pelo e marca de mão | 384 px |
| `linho.webp` | trama de linho cru | 96 px |
| `costura.webp`, `costura-vermelha.webp` | bainha com pesponto, fatiada em 9 | `border-image` 63 / 21 px, `round` |
| `selo.webp` | relevo de botão forrado (cinza transparente; a cor vem de baixo) | 100% da caixa |

O capitonê, as tachas, o botão e a costura foram modelados e renderizados em 3D (Blender 4.2 pelo Python, Cycles, 4 núcleos,
segundos por peça): pano puxado pelos botões com as pregas entre eles, linha de verdade entrando e saindo do tecido, luz de
um lado só. O veludo e o linho saem de conta (ruído orientado pro pelo; fios de trama e urdume com grossura irregular).
Todas são feitas em cinza ou neutro e pintadas no fim, então trocar a cor do veludo é rodar só a pintura de novo.
Os programas ficam fora daqui, na pasta do projeto (`app/tema-veludo/3d/` e `app/tema-veludo/fonte/`).

Letras: Besley (títulos) e Libre Franklin (texto), as duas livres (OFL), em `fonts/`.
