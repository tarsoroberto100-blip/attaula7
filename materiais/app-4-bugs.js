// Versão corrigida dos 4 bugs (diagnosticados com o Debugger do VS Code)

// BUG 1: validar item sem preco (antes: item.preco.valor quebrava com TypeError)
function calcularTotal(itens) {
  return itens.reduce((acc, item) => {
    if (!item.preco || typeof item.preco.valor !== 'number') {
      throw new Error('Item sem preço válido');
    }
    return acc + item.preco.valor * item.qtd;
  }, 0);
}

// BUG 2: faixas na ordem certa (maior primeiro) e percentuais corretos
function aplicarDescontoProgressivo(qtd, valorUnitario) {
  let desconto = 0;
  if (qtd > 10) desconto = 0.10;
  else if (qtd > 5) desconto = 0.05;
  return qtd * valorUnitario * (1 - desconto);
}

// BUG 3: faltava o await
function buscarUsuarioNoBanco(id) {
  return new Promise((resolve) => setTimeout(() => resolve({ id, nome: 'Ana' }), 50));
}
async function saudacao(id) {
  const user = await buscarUsuarioNoBanco(id);
  return `Olá, ${user.nome}`;
}

// BUG 4: comparar em centavos (inteiros) em vez de ponto flutuante
function pagamentoExato(pago, devido) {
  return Math.round(pago * 100) === Math.round(devido * 100);
}

module.exports = { calcularTotal, aplicarDescontoProgressivo, saudacao, pagamentoExato };

if (require.main === module) {
  console.log('Bug 2 (qtd 12):', aplicarDescontoProgressivo(12, 100)); // 1080
  saudacao(1).then(r => console.log('Bug 3:', r));                    // Olá, Ana
  console.log('Bug 4:', pagamentoExato(0.1 + 0.2, 0.3));              // true
}