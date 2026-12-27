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

Uma compra normal usa **2 consultas** (checkout e pedido); recalcular, trocar de endereço ou confirmar um novo total soma mais 1 cada. Para ficar na franquia, a cota diária precisa ser de até **32 consultas** (no máximo 16 compras por dia).

**Cobertura:** o Google lista o [Brasil](https://developers.google.com/maps/documentation/routes/coverage-two-wheeled) entre os países com rota de moto, sem detalhar cidades ou estados. O modo está em **beta**. Curitiba e a região metropolitana precisam ser validadas com consultas reais antes de publicar.

Fontes: [preços](https://developers.google.com/maps/billing-and-pricing/pricing) e [categorias da Routes API](https://developers.google.com/maps/documentation/routes/usage-and-billing).

### Limite de consultas por cliente

Aplicado no backend (`shipping-rate-limiter.service.ts`), por conta logada, só ao que chegaria ao Google:

- até **10 consultas em 10 minutos** e **40 em 24 horas**, com contagens separadas para cotação e criação de pedido;
- **5 segundos** entre cotações do mesmo destino;
- consultas iguais e simultâneas compartilham a mesma resposta.

Acima disso a API responde 429 (`LIMITE_CONSULTAS_FRETE`) com o tempo de espera; o bloqueio vence sozinho.

**O controle em memória é temporário.** A contagem existe só enquanto o processo da API está no ar:

- reiniciar ou publicar uma nova versão no Render zera a contagem de todos os clientes;
- com mais de uma instância da API, cada uma conta separado, e o limite real se multiplica;
- o limite é por conta: várias contas somam consultas.

**A cota diária do Google Cloud é a proteção adicional** e precisa estar configurada antes de cadastrar a chave no Render. Ela vale para o projeto inteiro, independe da API e é a única que garante um teto de consultas (e de custo) por dia. Quando ela se esgota, a cotação responde 503 e ninguém finaliza pedidos até a renovação, à meia-noite do horário do Pacífico.

Se a loja passar a usar mais de uma instância, a contagem deve ir para um armazenamento compartilhado.

No Google Cloud (feito pelo dono da conta):

1. Criar um projeto e ativar o faturamento (exigência do Google).
2. Ativar somente a **Routes API**.
3. Criar uma chave de API restrita à Routes API. Se o plano do Render tiver IPs de saída fixos, restringir também a eles.
4. Definir uma **cota diária** baixa para a Routes API (até 32 para não sair da franquia do modo moto) e um alerta de orçamento. O alerta só avisa; é a cota que interrompe as consultas.

No Render, serviço da API → **Environment**:

1. Adicionar `GOOGLE_ROUTES_API_KEY` com a chave. Opcional: `GOOGLE_ROUTES_TIMEOUT_MS` (padrão 5000).
2. Salvar, o que reinicia o serviço.

A chave nunca vai para o frontend, para variáveis `REACT_APP_*` ou para o Git. Sem ela nenhuma consulta é feita e a cotação responde 503. O log do backend registra só o motivo (`Google Routes: HTTP 403.`), sem chave nem endereço.
