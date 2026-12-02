# Relatório de Diagnóstico via Debugger

Arquivo analisado: `app-4-bugs.js` (executado com `F5` → Node.js, sem `console.log` de investigação).

| Bug # | Tipo de Erro / Stack Trace | Linha Exata | Causa-Raiz | Como Reproduzir |
| :---: | :--- | :---: | :--- | :--- |
| **1** | `TypeError: Cannot read properties of undefined (reading 'valor')` em `calcularTotal` (callback do `reduce`) | **5** | O item `{ qtd: 2 }` não tem a propriedade `preco`. Então `item.preco` é `undefined` e `.valor` quebra (referência nula, sem validação do dado de entrada). | Descomentar a última linha: `calcularTotal([{ qtd: 2 }])`. Breakpoint na linha 5 → painel **Variables**: `item.preco` = `undefined`. |
| **2** | Sem exceção (erro de **lógica**). `aplicarDescontoProgressivo(12, 100)` retorna `1140` (5% off) em vez de `1080` (10% off) | **11 e 12** (a 12 sobrescreve a 11) | Os percentuais estão invertidos: `qtd > 5` aplica 10% e `qtd > 10` aplica 5%. Como o segundo `if` roda depois, ele **sobrescreve** o primeiro e quem compra mais ganha menos desconto. | Chamar `aplicarDescontoProgressivo(12, 100)`. Breakpoint condicional `qtd > 10` na linha 13; **Watch** `desconto` → `0.05`. |
| **3** | Sem exceção. Retorna `"Olá, undefined"`. No Debugger, `user` aparece como `Promise { <pending> }` | **21** (efeito visível na 22) | Falta o `await` em `buscarUsuarioNoBanco(id)`. A função devolve uma Promise e `user.nome` é lido antes de ela resolver (Promise não tem `.nome`). | Chamar `saudacao(1)`. Breakpoint na linha 22 → **Variables**: `user = Promise { <pending> }`. |
| **4** | Sem exceção. `pagamentoExato(0.1 + 0.2, 0.3)` retorna `false` | **27** (a soma ruim vem de `0.1 + 0.2`, na chamada) | Ponto flutuante (IEEE 754): `0.1 + 0.2` = `0.30000000000000004`, e `===` compara de forma exata. Inadequado para valores financeiros. | Chamar `pagamentoExato(0.1 + 0.2, 0.3)`. **Watch**: `0.1 + 0.2 === 0.3` → `false`. |

### Correções sugeridas

```js
// Bug 1: validar a entrada
acc + (item.preco?.valor ?? 0) * item.qtd
// (ou lançar erro claro se o item vier sem preço)

// Bug 2: faixas na ordem certa (maior primeiro) e percentuais corretos
let desconto = 0;
if (qtd > 10) desconto = 0.10;
else if (qtd > 5) desconto = 0.05;

// Bug 3
const user = await buscarUsuarioNoBanco(id);

// Bug 4: trabalhar em centavos (inteiros) ou comparar com tolerância
return Math.round(pago * 100) === Math.round(devido * 100);
```

### Logpoint (Missão 3)
Em `aplicarDescontoProgressivo` (linha 13), botão direito → **Add Logpoint** com a mensagem `Desconto aplicado: {desconto}`. Ele imprime no Debug Console sem alterar o arquivo, então não há risco de um `console.log` esquecido ir para o Git.