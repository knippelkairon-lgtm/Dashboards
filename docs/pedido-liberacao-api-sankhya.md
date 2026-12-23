# Pedido formal de liberação de APIs de consulta: Kairon

| | |
|---|---|
| **Solicitante** | Kairon M.K |
| **Sistema** | BRK: Assistente de Compras e Dash Trade |
| **Tipo de acesso** | **Somente leitura (consulta)**, sem nenhuma escrita no Sankhya |
| **Data** | 22/12/2026 |

---

## 1. Resumo

Peço a liberação de um **usuário de integração somente leitura** na API do Sankhya. Ele alimenta o sistema interno da BRK, que tem três telas:

- **Assistente de Compras** (Compras/Rogers): mostra o que precisa ser comprado antes de acabar, separado em 4 estoques (Almoxarifado, Revenda, Matéria-prima e Loja). Considera o prazo de entrega e o pedido mínimo de cada fornecedor.
- **Dash Trade** (Vendas/Marketing, inclusive na TV da loja): aponta os produtos de Revenda e Loja parados ou com queda de vendas e recomenda uma ação comercial.
- **Relatórios** (Chefia): registra o que foi feito com cada alerta e o tempo de resposta.

O sistema **não cria, altera nem exclui** nada no Sankhya. Ele só lê.

---

## 2. Como o acesso será usado

```
Sankhya (API)  ──leitura──▶  Sincronização (servidor Vercel)  ──grava──▶  Banco do sistema (Supabase)  ──▶  Telas
```

1. **Frequência:** 2 leituras por dia, às **07h e às 13h** (horário de Brasília), disparadas por agendamento automático. Não há leitura a cada acesso de usuário, então a carga no Sankhya é baixa e previsível.
2. **Forma:** consultas `SELECT` pelo serviço `DbExplorerSP.executeQuery` (ou `CRUDServiceProvider.loadRecords`, se preferirem restringir por entidade).
   - **Importante:** para usar o `executeQuery`, o Sankhya exige que o usuário de integração tenha **acesso (só consulta) à tela DbExplorer**. Sem isso a API responde: "O uso do executeQuery requer acesso a tela DbExplorer".
3. **Volume:** só os campos necessários (listados abaixo). Nada de `SELECT *`.
4. **Período do histórico:** movimentações dos **últimos 12 meses**, o suficiente para calcular a média de consumo e a tendência de vendas.
5. **Quem chama a API:** só o servidor do sistema. O navegador dos usuários **nunca** fala com o Sankhya nem vê as credenciais.

---

## 3. Acessos solicitados e justificativa

| Tabela | O que é | Campos necessários (resumo) | Por que precisa |
|---|---|---|---|
| **TGFPRO** | Produtos | código, descrição, unidade, grupo, ativo | Identificar cada item e a unidade de medida (un, m, kg…) |
| **TGFGRU** | Grupos de produto | código, descrição | Ajudar a separar os 4 estoques e agrupar produtos |
| **TGFEST** | Saldo de estoque | produto, local, empresa, quantidade | Saber **quanto tem hoje** de cada item, em cada estoque |
| **TGFLOC** | Locais de estoque | código, descrição | Classificar os saldos em **Almoxarifado, Revenda, Matéria-prima e Loja** |
| **TGFEMP** | Empresas | código, nome | Separar saldos e movimentos por empresa/filial, se houver mais de uma |
| **TGFCAB** | Cabeçalho das notas | número único, data, tipo de operação, parceiro, empresa | Saber **quando** e **que tipo** de movimento ocorreu (venda, compra, consumo) |
| **TGFITE** | Itens das notas | número único, produto, quantidade, valor, local | Calcular **média de consumo/venda** e **queda de vendas** por produto |
| **TGFTOP** | Tipos de operação | código, descrição, tipo de movimento | Separar venda, compra e consumo, e **ignorar ajustes de estoque** no cálculo |
| **TGFPAR** | Parceiros | **somente fornecedores**: código, nome, prazo de entrega, pedido mínimo | Calcular **até quando comprar** (prazo) e sugerir **quanto pedir** (mínimo) |
| **TGFCUS** | Custo | produto, custo, data | Calcular o **valor parado em estoque** e a margem |
| **TGFEXC / TGFTAB** | Preço de venda | produto, tabela, preço | Calcular a **margem** e garantir que nenhuma sugestão de desconto fique abaixo da margem mínima |
| **Ficha técnica / produção** *(se existir)* | Composição dos produtos | produto acabado, insumo, quantidade | Incluir na média de consumo o uso de matéria-prima e almoxarifado na produção |

> **Ponto a confirmar com vocês:** em qual tabela ou campo ficam o **prazo de entrega** e o **pedido mínimo** de cada fornecedor (campo padrão ou personalizado). Esses dois dados são a base do Assistente de Compras.

### O que **não** é necessário (e pode ficar bloqueado)

- Qualquer serviço de **gravação**: inclusão, alteração ou exclusão de registros, notas, pedidos etc.
- **Clientes** (pessoa física): CPF, endereço, telefone, e-mail. Em TGFPAR basta ver os **fornecedores**.
- Financeiro (títulos, contas a pagar/receber, bancos), folha, contábil e fiscal.
- Usuários do Sankhya, permissões e configurações do sistema.

---

## 4. Segurança

### 4.1 No Sankhya (sugestões para quem libera)

- **Usuário exclusivo da integração**, sem uso humano, com perfil **somente consulta**.
- Permissão limitada às tabelas e campos listados acima.
- Se possível, **restringir por IP** ou registrar os acessos desse usuário.
- Credenciais **trocáveis a qualquer momento**: o sistema aceita a troca sem mudar código.

### 4.2 Guarda das credenciais no sistema

- As chaves são cadastradas numa tela própria (Configurações → Cofre de chaves) e **guardadas criptografadas** (AES-256-GCM).
- A chave que abre a criptografia fica **só no servidor (Vercel)**: nunca no banco, nunca no navegador.
- Depois de salva, a chave **nunca volta a aparecer na tela**, nem para o administrador. Só aparecem os 4 últimos caracteres, para conferência.
- Só **administradores com verificação em duas etapas (2FA)** podem cadastrar ou trocar chaves. Há limite de tentativas.
- **Toda alteração de chave fica registrada** (quem, quando, qual chave) numa tabela de auditoria.
- As credenciais **não ficam no código** nem no GitHub.

### 4.3 Dados e acesso ao sistema

- Os dados lidos ficam num banco próprio (Supabase), com **RLS** (segurança por linha) ligado e forçado. O navegador não acessa as tabelas diretamente: tudo passa pelo servidor.
- **Login obrigatório** por usuário, com **perfis de acesso** (Compras vê Compras, Vendas vê Trade, Chefia vê Relatórios). Os usuários são criados por um administrador.
- Toda comunicação é feita por **HTTPS**.
- O agendamento da sincronização é protegido por **segredo próprio**: ninguém de fora consegue disparar leituras no Sankhya.
- Há limite de ações por endereço de rede, para evitar abuso.

### 4.4 Inteligência artificial (Dash Trade)

- O Dash Trade usa IA (Claude, da Anthropic) para **escrever a ação recomendada** de cada produto parado.
- A IA recebe **só dados de produto**: nome, quantidade, custo, preço, vendas por semana e margem. **Nenhum dado pessoal** (clientes, CPF, contatos) é enviado.
- A IA **não tem acesso ao Sankhya**: ela só recebe o resumo preparado pelo servidor.

### 4.5 LGPD

- O sistema não precisa nem armazena **dados pessoais de clientes**.
- De fornecedores (pessoa jurídica), usa só nome, prazo e pedido mínimo.
- Os dados ficam restritos aos usuários internos autorizados da BRK.

---

## 5. Como revogar

A qualquer momento, basta **desativar o usuário de integração** no Sankhya. O sistema para de ler na hora e as telas passam a mostrar o aviso de dados desatualizados. Nada no Sankhya é afetado.

---

## 6. O que preciso receber

1. **URL** da API (Gateway `api.sankhya.com.br` ou o endereço do servidor de vocês)
2. **Token** de integração e **AppKey** (se for via Gateway)
3. **Usuário e senha** da integração, somente leitura
4. Onde ficam o **prazo de entrega** e o **pedido mínimo** dos fornecedores
5. Quais **locais de estoque (TGFLOC)** correspondem a Almoxarifado, Revenda, Matéria-prima e Loja. Se preferirem, eu levanto isso pela própria consulta e confirmo com vocês.

> As credenciais serão cadastradas por mim **direto no sistema** (cofre criptografado). Pedimos que **não sejam enviadas por e-mail ou chat**.

---

Fico à disposição para ajustar o escopo.

**Kairon M.K**
