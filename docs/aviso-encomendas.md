# Aviso de encomenda paga por e-mail

Quando a InfinitePay confirma o pagamento de um pedido com item **sob
encomenda**, o administrador recebe um e-mail. **Desligado por padrão**: só
`AVISO_ENCOMENDA_EMAIL_ATIVO=true` liga.

## Como funciona

1. `ConfirmPaymentService` muda o pedido para Pago e, na mesma transação,
   grava **um** aviso por pedido (só com os itens sob encomenda). Se essa
   gravação falhar ou demorar (2 s por comando), só ela é desfeita: o
   pagamento continua confirmado.
2. O agendador envia os pendentes a cada minuto, reservando cada um antes.
3. O detalhe do pedido no painel mostra a situação, cada envio e o reenvio.

| Resultado | O que acontece |
|---|---|
| Falha temporária (sem conexão, resposta 4xx) | Até 5 repetições: 1 min, 5 min, 15 min, 1 h, 6 h |
| Falha definitiva (resposta 5xx) ou repetições esgotadas | Para e aparece como "Falhou" no painel |
| Incerto (a conexão caiu durante o envio) | Nunca repete sozinho; o administrador confere e decide |

O nodemailer usa o mesmo erro para "não conectou" e "caiu depois de entregar
a mensagem". Por isso a conexão e o login são testados antes de cada envio:
só o que falha nesse teste, ou é recusado pelo servidor, pode repetir.

"Enviado" significa **aceito pelo servidor de e-mail**; não garante a chegada
à caixa de entrada. O reenvio manual vale para enviado, falha ou incerto, pede
confirmação e registra quem pediu.

## Conteúdo

Número do pedido, data do pagamento e, por item: produto, time, versão,
tamanho e quantidade. Não vai dado do cliente nem a personalização.

## Variáveis (somente no servidor)

`AVISO_ENCOMENDA_EMAIL_ATIVO` e `NOTIFICACOES_EMAIL_DESTINO` (um endereço só),
além das `SMTP_*` já usadas pelos outros e-mails. Nunca coloque valores no
repositório.

## Rotas (somente administrador)

- `GET /api/orders/:orderId/aviso-encomenda`
- `POST /api/orders/:orderId/aviso-encomenda/reenvio`

## Ordem para ativar

1. Aplicar a migration `20261229230000_order_notifications`.
2. Publicar o código com a chave desligada.
3. Configurar as variáveis no servidor.
4. Ligar `AVISO_ENCOMENDA_EMAIL_ATIVO`. Pedidos pagos antes disso não geram
   aviso.
