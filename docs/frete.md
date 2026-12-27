# Frete

Fonte única do cálculo: `backend/src/shipping/services/calculate-shipping.service.ts`, usada na cotação do checkout (`POST /api/shipping/quote` com `enderecoId`) e na criação do pedido (`POST /api/orders`).

O carrinho chama a mesma cotação só com o CEP: o backend confere CEP, município e cobertura, **sem consultar a rota e sem valor de frete**.

## Resultados

| Resultado | Quando | Frete e total | Pedido |
|---|---|---|---|
| `CALCULADO` | Cidade atendida e rota até o limite da faixa 3 | valor da faixa, ou 0 com frete grátis | permitido |
| `A_COMBINAR` | Cidade atendida e rota acima do limite (no máximo 25 km) | `null` | recusado (409 `FRETE_NAO_CALCULADO`) |
| `OUTRA_CIDADE` | Cidade ou estado fora da cobertura | `null` | recusado (409 `FRETE_NAO_CALCULADO`) |
| `COBERTO` | Só no carrinho (sem endereço): cidade atendida | `null` | não se aplica; o checkout calcula |

Regras:

- A distância é a da rota de **motocicleta** (`TWO_WHEELER`), como na entrega por Uber Moto. Se o serviço de rotas falhar ou não houver rota de moto, a resposta é 503: nunca se usa linha reta nem rota de carro.
- Os limites são inclusivos: exatamente 5 km ainda é a faixa 1.
- O limite de 25 km é conferido antes do frete grátis.
- Cobertura padrão: os 29 municípios da Região Metropolitana de Curitiba (`rmc.ts`, lista do IBGE), sempre no Paraná. A lista salva no painel substitui a padrão.
- No checkout, o CEP **e** a cidade/UF do endereço precisam estar na cobertura.
- A rota vai sempre até o endereço completo, no checkout e no pedido. `COBERTO` no carrinho não garante valor fixo: acima do limite, o checkout responde `A_COMBINAR`.

## Configurações (painel → Configurações)

Cada campo pode ser salvo sozinho. O frete só é calculado quando todos os obrigatórios existirem; até lá a cotação responde 503.

| Chave | Obrigatória |
|---|---|
| `FRETE_ORIGEM_ENDERECO`, `FRETE_ORIGEM_CEP` | sim |
| `FRETE_FAIXA_1_MAX_KM`, `FRETE_FAIXA_1_VALOR` | sim |
| `FRETE_FAIXA_2_MAX_KM`, `FRETE_FAIXA_2_VALOR` | sim |
| `FRETE_FAIXA_3_MAX_KM` (máximo 25), `FRETE_FAIXA_3_VALOR` | sim |
| `FRETE_GRATIS_ATIVO` | não (ausente = desligado) |
| `FRETE_GRATIS_ACIMA_DE` | só com o frete grátis ligado |
| `FRETE_CIDADES_COBERTURA` | não (ausente = os 29 municípios) |

## Google Routes: chave e custo

Cada cotação no checkout e cada pedido que chega ao cálculo do frete, em cidade atendida, faz **uma consulta faturável** (Compute Routes, moto, sem trânsito). O carrinho e `OUTRA_CIDADE` não consultam. Na finalização, itens, limite de pedidos abertos e estoque são conferidos **antes** da consulta (e de novo na gravação, que é a que vale). Não há cache, porque os termos do Google restringem guardar resultados.

**Custo do modo moto** (preços consultados em 26/12/2026; conferir antes de ativar): `TWO_WHEELER` é cobrado como _Compute Routes Enterprise_.

| Modo | Categoria | Grátis por mês | Depois (por 1.000) |
|---|---|---|---|
| Moto (em uso) | Enterprise | 1.000 | US$ 15 |
| Carro | Essentials | 10.000 | US$ 5 |

Uma compra normal usa **2 consultas** (checkout e pedido); calcular para outro endereço, recalcular ou confirmar um novo total soma mais 1 cada. A loja se limita a **25 consultas por dia** (no máximo 775 por mês, dentro da franquia se a conta do Google não tiver outro uso da mesma categoria), o que dá cerca de 10 compras por dia.

**Cobertura:** o Google lista o [Brasil](https://developers.google.com/maps/documentation/routes/coverage-two-wheeled) entre os países com rota de moto, sem detalhar cidades ou estados. O modo está em **beta**. Curitiba e a região metropolitana precisam ser validadas com consultas reais antes de publicar.

Fontes: [preços](https://developers.google.com/maps/billing-and-pricing/pricing) e [categorias da Routes API](https://developers.google.com/maps/documentation/routes/usage-and-billing).

### Limite diário da loja

Aplicado no backend (`shipping-daily-quota.service.ts`) e gravado no banco (`shipping_route_usage`, uma linha por dia). Toda chamada ao Google reserva 1 consulta **antes**; sem reserva gravada não há chamada:

- **25 consultas por dia** no total. Cotação só passa com o total abaixo de **20**; as últimas **5** ficam para finalizar pedidos;
- vale para todas as instâncias da API e sobrevive a reinícios;
- a consulta reservada **não é devolvida**: timeout, erro do Google e falta de rota também contam;
- o dia vira à meia-noite do Pacífico (`America/Los_Angeles`), como a cota do Google: 5h em Brasília, ou 4h no horário de verão de lá;
- **pausa de 6 minutos na virada**, das 23:55 às 00:01 do Pacífico, para uma consulta reservada em um dia não chegar ao Google no outro.

| Situação | Resposta |
|---|---|
| Cota do dia esgotada | 429 `COTA_DIARIA_FRETE`; nenhum pedido é criado |
| Pausa da virada | 429 `PAUSA_COTA_FRETE` |
| Banco fora do ar, lento ou sem a tabela | 503, sem chamar o Google |

Pedidos já criados, pagamentos, o carrinho e `OUTRA_CIDADE` não dependem da cota. Os limites também estão em um `CHECK` da tabela: mudá-los exige código **e** migration.

A migration `20261227120000_shipping_route_usage` precisa ser aplicada **antes** de publicar a API; sem a tabela o frete responde 503 e nada é cobrado.

### Limite de consultas por cliente

Aplicado no backend (`shipping-rate-limiter.service.ts`), por conta logada, só ao que chegaria ao Google:

- até **5 consultas em 10 minutos** e **8 em 24 horas**, com contagens separadas para cotação e criação de pedido;
- até **10 em 24 horas** somando cotações e pedidos;
- **5 segundos** entre cotações do mesmo destino;
- consultas iguais e simultâneas compartilham a mesma resposta;
- o que foi recusado sem chegar ao Google (cota da loja, pausa, banco ou chave ausente) não conta para o cliente.

Acima disso a API responde 429 (`LIMITE_CONSULTAS_FRETE`) com o tempo de espera; o bloqueio vence sozinho.

**Este controle fica em memória.** A contagem por cliente existe só enquanto o processo da API está no ar (a da loja não: ver acima):

- reiniciar ou publicar uma nova versão no Render zera a contagem de todos os clientes;
- com mais de uma instância da API, cada uma conta separado, e o limite real se multiplica;
- o limite é por conta: várias contas somam consultas.

**A cota diária do Google Cloud é a trava definitiva** e precisa estar configurada, em 25, antes de cadastrar a chave no Render. Ela vale para o projeto inteiro, inclusive para uso da chave fora desta API, e segue o relógio do próprio Google. Quando ela se esgota, a cotação responde 503 até a renovação, à meia-noite do horário do Pacífico.

No Google Cloud (feito pelo dono da conta):

1. Criar um projeto e ativar o faturamento (exigência do Google).
2. Ativar somente a **Routes API**.
3. Criar uma chave de API restrita à Routes API. Se o plano do Render tiver IPs de saída fixos, restringir também a eles.
4. Definir a **cota diária** da Routes API em **25 consultas** (igual ao limite da loja) e um alerta de orçamento. O alerta só avisa; é a cota que interrompe as consultas.

No Render, serviço da API → **Environment**:

1. Adicionar `GOOGLE_ROUTES_API_KEY` com a chave. Opcional: `GOOGLE_ROUTES_TIMEOUT_MS` (padrão 5000, máximo 30000).
2. Salvar, o que reinicia o serviço.

A chave nunca vai para o frontend, para variáveis `REACT_APP_*` ou para o Git. Sem ela nenhuma consulta é feita e a cotação responde 503. O log do backend registra só o motivo (`Google Routes: HTTP 403.`), sem chave nem endereço.
