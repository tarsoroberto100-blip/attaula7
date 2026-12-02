# Resposta do Estudo de Caso — "O Bug do Carrinho VIP no Pico de Vendas"

## 1. Triagem, Tipo de Manutenção e Kanban (Aulas 01 e 02)

### Classificação nos 4 tipos de manutenção

| Problema do incidente | Tipo | Justificativa |
| :--- | :---: | :--- |
| Checkout com `qtd > 10` + cupom dá Erro 500 / total negativo | **Corretiva** | Defeito em produção que precisa ser corrigido. |
| Entrega da `v2.3.0` (promoções de fim de ano) | **Evolutiva** | Nova funcionalidade. É a **origem** do problema, não o problema em si. |
| Sem PR, sem tag, 32 commits na `main`, WIP sem limite, sem testes | **Preventiva** | Melhorias de processo e qualidade para evitar reincidência. |
| CPF completo nos logs | **Adaptativa** | Adequar o sistema a uma exigência externa (**LGPD**). |

### Prioridade na matriz Impacto × Urgência

- **Impacto: ALTO.** Clientes VIP, que são os de maior valor, não conseguem pagar. Há perda direta de receita, 14 chamados graves, exposição pública (Reclame Aqui) e dado pessoal vazando em log.
- **Urgência: ALTA.** É horário de pico de vendas, o problema está acontecendo agora e a diretoria está cobrando.
- **Resultado: P1 (crítico).** Todo o squad foca no incidente imediatamente.
- Os itens preventivos (processo, branch protection) viram **P2/P3** e entram no Kanban depois da contenção. O log com CPF é **P1/P2**, porque o vazamento continua enquanto o log não for corrigido.

### Destravando o Kanban com limites de WIP

O problema é ter **6 cards parados em "Em Análise" sem limite**: todo mundo começa e ninguém termina. Ações:

1. Definir **limite de WIP** por coluna. Exemplo para um squad de 4 pessoas: `Em Análise = 2`, `Em Desenvolvimento = 2`, `Em Revisão = 2`.
2. **Parar de começar e começar a terminar.** Nada novo entra até o WIP baixar.
3. Priorizar o card P1 do checkout (fazer **swarming**: o squad todo atua nele). Os demais cards voltam para o backlog ou ficam bloqueados de forma explícita.
4. Acompanhar **Lead Time** e **Cycle Time** depois para checar se o fluxo melhorou.

---

## 2. Diagnóstico no Stack Trace e Debugging Sistemático (Aula 07)

### Como ler o Stack Trace

**Primeiro passo:** ler a **primeira linha da mensagem** (`TypeError: Cannot read properties of undefined (reading 'valor')`). Ela diz *o quê* aconteceu: alguém tentou ler `.valor` de algo que é `undefined`. Depois, procurar de cima para baixo o **primeiro frame que seja código nosso**, ignorando `node_modules`.

Os frames do enunciado estão fora de ordem. Reordenados, do mais recente (onde estourou) para o mais antigo:

```
TypeError: Cannot read properties of undefined (reading 'valor')
    at calcularDescontoVIP (src/services/checkout.js:68:21)        ← SEU CÓDIGO, onde estourou
    at finalizarPedido (src/controllers/pedidoController.js:34:14)  ← SEU CÓDIGO, quem chamou
    at Layer.handle (node_modules/express/lib/router/layer.js:95:5) ← biblioteca (ignorar)
```

- **Código nosso:** `src/services/checkout.js`, **linha 68, coluna 21** (função `calcularDescontoVIP`). É lá que a investigação começa.
- `src/controllers/pedidoController.js:34` é o **chamador**. Serve para descobrir quem passou o valor `undefined`.
- `node_modules/express/...` é do framework. O erro quase nunca está ali.

### Plano de Debugging Sistemático (sem `console.log`)

| Etapa | Ação |
| :--- | :--- |
| **1. Reproduzir** | Montar um pedido local/homologação com `qtd = 11` (ou 12) + cupom e confirmar o Erro 500. Testar também `qtd = 10` + cupom e `qtd = 12` sem cupom para ver exatamente o que dispara. Sem reprodução não se corrige, só se chuta. |
| **2. Isolar** | Reduzir o problema a `calcularDescontoVIP` (`checkout.js:68`). Rodar o Debugger do VS Code (`F5`) e parar nessa função, sem mexer no resto do fluxo. |
| **3. Hipótese** | "Para `qtd > 10` com cupom, o objeto lido na linha 68 (regra/faixa de desconto ou cupom) vem `undefined`, porque a `v2.3.0` não trata essa faixa ou esse formato de cupom." Há uma pista parecida em `app-4-bugs.js` (Bug 2): faixas `qtd > 5` / `qtd > 10` que se sobrescrevem. |
| **4. Testar** | Com Breakpoint Condicional + Watch + Call Stack, confirmar ou derrubar a hipótese. Se cair, formular outra e repetir. Depois da correção, rodar de novo o mesmo cenário (e escrever um teste automatizado). |

### Breakpoint Condicional

- **Onde:** na função **`calcularDescontoVIP`**, na linha **68** de `src/services/checkout.js`, imediatamente antes da leitura de `.valor`.
- **Condição** (botão direito na bolinha → *Edit Breakpoint* → *Expression*): `qtd > 10`
  Variante mais fina: `qtd > 10 && cupom` (ou o nome real do parâmetro). Assim só para no caso que falha e ignora os milhares de pedidos normais.

### Painel Watch

| Expressão | O que mostra |
| :--- | :--- |
| `qtd` | Confirma que estamos no caso VIP (`> 10`). |
| `cupom` / `typeof cupom` | O cupom existe? Tem o formato esperado? |
| `cupom?.valor` | Reproduz a leitura que quebra, sem quebrar o programa. |
| `regraDesconto` / `faixas[faixa]` (o objeto lido na linha 68) | Está `undefined`? Qual faixa foi calculada? |
| `desconto` e `total` | Detecta desconto errado ou total negativo (`-30`). |
| `qtd > 10 && !cupom?.valor` | Testa a hipótese ao vivo, sem editar o código. |

### Call Stack

- Clicar no frame **`finalizarPedido` (`pedidoController.js:34`)** para ver **com quais argumentos** `calcularDescontoVIP` foi chamada e **de onde veio o `undefined`** (o controller não montou o objeto? O dado do pedido veio incompleto?).
- Conferir se a ordem das chamadas é a esperada: `Layer.handle` → `finalizarPedido` → `calcularDescontoVIP`.
- Em cada frame, olhar o painel **Variables** para achar o ponto onde o valor deixa de existir.

---

## 3. Logs Estruturados e LGPD (Aula 06)

### Log reescrito em JSON estruturado

Original: `[20:14:02] tentando fechar pedido do cliente cpf 123.456.789-00`

Nível adequado: **`ERROR`**. O trecho original é só um "tentando fechar" (INFO), mas o que realmente importa é a **falha** (exceção que gera Erro 500). Se quiser registrar o início do fluxo também, ele é um `INFO` separado.

```json
{
  "timestamp": "2026-12-01T20:14:02-03:00",
  "level": "ERROR",
  "service": "loja-api",
  "environment": "production",
  "version": "2.3.0",
  "correlation_id": "c0a8f3d2-7b1e-4e5a-9a64-2f6d0b8e1a77",
  "event": "pedido.fechamento.falhou",
  "message": "Falha ao calcular desconto VIP no fechamento do pedido",
  "cliente_id": "cli_8f31a9",
  "context": { "qtd": 12, "cupom_aplicado": true },
  "error": {
    "type": "TypeError",
    "message": "Cannot read properties of undefined (reading 'valor')",
    "location": "src/services/checkout.js:68:21"
  }
}
```

Observações:
- Todos os campos obrigatórios estão presentes (timestamp, nível, serviço, mensagem, ambiente/versão, evento e erro).
- O **`correlation_id`** é o mesmo em todos os logs da requisição (controller, service, banco), para rastrear o pedido do início ao fim.
- **Não há CPF.** O cliente é identificado por um `cliente_id` interno (ou hash/pseudônimo).
- Se algum identificador pessoal for indispensável, ele entra **mascarado** (`***.456.***-**`) e nunca completo.

### Ação imediata sobre o CPF completo (LGPD)

1. **Estancar:** remover o CPF do log o quanto antes (hotfix só no log, se necessário) e passar a registrar só `cliente_id`.
2. **Conter o que já vazou:** apagar ou anonimizar o CPF nos logs já gravados e nas cópias (agregadores, backups, ferramentas de monitoramento) e restringir o acesso a esses logs.
3. **Avisar:** comunicar o **Encarregado de Dados (DPO)** e a área de segurança para avaliar se houve **incidente de segurança** (exposição indevida) e se cabe comunicar a ANPD e os titulares, conforme o risco.
4. **Prevenir:** criar uma regra de **mascaramento/redação automática** na biblioteca de log e uma verificação no CI que barre CPF em logs.

---

## 4. Investigação no Git, Correção Segura e Versionamento (Aulas 04 e 05)

### Achando o commit culpado

Usar **`git bisect`** (busca binária no histórico):

```bash
git bisect start
git bisect bad HEAD                      # versão atual, com o bug
git bisect good <hash-do-último-commit-bom>   # ex.: o último antes do deploy de ontem às 20h
# o Git faz checkout do commit do meio; testamos e marcamos:
git bisect good    # ou: git bisect bad
# ... repete até apontar o primeiro commit ruim
git bisect reset
```

Se existir um teste que reproduz o bug, dá para automatizar: `git bisect run npm test`.

**Passos:** no máximo **5** (32 commits → ⌈log₂ 32⌉ = 5), contra até 32 testes se fosse um por um. Como não há tag da versão anterior, o "bom" deve ser achado pela data (`git log --before="2026-12-01 20:00"`).
Complementos úteis: `git blame src/services/checkout.js -L 60,75` e `git log -p -- src/services/checkout.js`.

### Fluxo seguro: branch → Pull Request → Code Review

Ninguém edita `checkout.js` direto na `main`, e dois devs mexendo no mesmo arquivo em paralelo geram conflito. Fluxo:

1. **Mitigação rápida (opcional):** se o commit culpado for isolável, `git revert <hash>` em branch própria, para restaurar o checkout enquanto se estuda a correção definitiva.
2. **Uma branch única de correção:** `hotfix/checkout-desconto-vip` (ou `fix/...`), criada a partir da `main`. Se mais de uma pessoa trabalhar, usar **pair programming** na mesma branch, não dois devs editando o arquivo em paralelo.
3. **Commits pequenos e semânticos** (Conventional Commits).
4. **Pull Request** com: descrição do incidente, causa-raiz, link do card/Issue, como testar e o teste automatizado que reproduz o bug.
5. **Code Review** obrigatório por pelo menos 1 pessoa que não escreveu o código, com **CI verde** (testes passando).
6. **Merge** na `main` (squash ou merge) só depois da aprovação, seguido de **tag** e deploy.
7. **Proteger a `main`** (branch protection): bloquear push direto, exigir PR, aprovação e CI.

### Conventional Commit, SemVer e CHANGELOG

**Commit:**
```
fix(checkout): corrige desconto VIP para qtd > 10 com cupom

Trata o caso em que a regra de desconto chega undefined, evitando
TypeError (Erro 500) e total negativo. Adiciona testes de borda.
```
Prefixo: **`fix:`** (correção de bug).

**Próxima versão:** `2.3.0` → **`2.3.1`** (**PATCH**: correção compatível, sem nova funcionalidade e sem quebra de contrato).
Obs.: criar também a tag retroativa `v2.3.0` no commit que foi ao ar ontem e depois `v2.3.1` na correção.

**`CHANGELOG.md`** (formato *Keep a Changelog*):
```markdown
## [2.3.1] - 2026-12-02
### Corrigido
- Checkout: Erro 500 e total negativo ao finalizar pedidos com mais de 10 itens e cupom de desconto (clientes VIP).
### Segurança
- Logs: CPF deixou de ser registrado; passou-se a usar identificador interno do cliente.
### Adicionado
- Testes automatizados para as faixas de desconto (qtd 5, 10, 11 e 12, com e sem cupom).
```

---

## 5. Comunicação e Blameless Postmortem (Aula 03)

### Comunicado ao cliente VIP / diretoria (sem jargão)

> Identificamos uma falha no fechamento de pedidos com muitos itens e cupom de desconto, que impediu alguns clientes de concluir a compra. Nossa equipe já localizou o problema e está aplicando a correção, com previsão de normalização até **[horário combinado]**. Enquanto isso, nosso atendimento pode finalizar o seu pedido manualmente, com o desconto garantido. Pedimos desculpas pelo transtorno e atualizaremos você assim que o serviço estiver 100% restabelecido.

*(Complementar: atualizar a **status page** e responder o cliente no Reclame Aqui com o mesmo conteúdo e um prazo, em vez de apenas "estamos vendo".)*

### 5 Porquês (blameless: o foco é o processo, não a pessoa)

| # | Por quê? | Resposta |
| :-: | :--- | :--- |
| 1 | Por que os clientes VIP não conseguiram pagar? | Porque `calcularDescontoVIP` tenta ler `.valor` de um objeto `undefined` quando `qtd > 10` com cupom, gerando Erro 500. |
| 2 | Por que esse objeto estava `undefined`? | Porque o código novo da `v2.3.0` não tratava corretamente essa faixa/combinação de desconto. |
| 3 | Por que ninguém percebeu antes de ir ao ar? | Porque não havia teste automatizado cobrindo `qtd > 10` + cupom, e ninguém revisou a mudança. |
| 4 | Por que a mudança subiu sem revisão nem teste? | Porque os 32 commits foram direto na `main`, sem Pull Request, sem Code Review e sem tag de versão. |
| 5 | Por que o processo permitia isso? | Porque **não existem regras de fluxo impostas** (branch protection, PR obrigatório, CI como gate, checklist de release), somada à pressão do prazo das promoções de fim de ano. |

**Causa-raiz (de processo):** ausência de uma barreira de qualidade e de revisão entre o código e a produção.

### 3 Ações preventivas

| # | Ação | Responsável | Critério de Pronto (DoD) |
| :-: | :--- | :--- | :--- |
| 1 | **Proteger a `main`:** PR obrigatório, mínimo 1 aprovação, CI verde, tag de versão a cada release e limites de WIP no Kanban. | Tech Lead | Regra ativa no repositório; tentativa de push direto na `main` é bloqueada (testado); fluxo documentado no `CONTRIBUTING.md`; limites de WIP visíveis no quadro. |
| 2 | **Testes automatizados das regras de desconto** (faixas 5/10/11, com e sem cupom, item sem preço), rodando no pipeline. | Dev responsável pelo checkout + QA | Casos de borda cobertos; a pipeline falha se algum quebrar; o teste que reproduz este incidente existe e passa. |
| 3 | **Observabilidade e LGPD:** logs JSON com `correlation_id`, CPF mascarado/removido e alerta de aumento de Erro 500 no checkout. | Dev backend / SRE (com o DPO) | Nenhum dado pessoal em logs (verificado por teste/varredura); alerta dispara em simulação em menos de 5 minutos; DPO valida o formato do log. |

---

*Regra de ouro cumprida: nenhuma investigação foi feita com `console.log`; todo o diagnóstico usou Breakpoints, Breakpoint Condicional, Watch, Call Stack e Logpoint do Debugger do VS Code.*