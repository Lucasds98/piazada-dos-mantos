import {
  PAYMENT_DEADLINE_HINTS,
  getCancellationLabel,
  getOrderBadgeLabel,
  getOrderSituation,
  isPaymentDeadlinePast,
} from "./order";

describe("prazo de pagamento e cancelamento", () => {
  it("prazo informado por forma de pagamento (regra do backend)", () => {
    expect(PAYMENT_DEADLINE_HINTS).toEqual({
      PIX: "Pague em até 2 horas",
      CREDIT_CARD: "Pague em até 24 horas",
    });
  });

  it("prazo vencido só quando expiraEm já passou", () => {
    const agora = new Date("2026-12-20T15:00:00Z").getTime();

    expect(
      isPaymentDeadlinePast({ expiraEm: "2026-12-20T14:59:59Z" }, agora)
    ).toBe(true);
    expect(
      isPaymentDeadlinePast({ expiraEm: "2026-12-20T15:00:01Z" }, agora)
    ).toBe(false);
    // Sem prazo (pedido antigo) ou data inválida: não bloqueia
    expect(isPaymentDeadlinePast({ expiraEm: null }, agora)).toBe(false);
    expect(isPaymentDeadlinePast({ expiraEm: "x" }, agora)).toBe(false);
    expect(isPaymentDeadlinePast(null, agora)).toBe(false);
  });

  it("origem do cancelamento para o cliente e para o admin", () => {
    expect(getCancellationLabel("EXPIRACAO")).toBe(
      "Expirado (prazo de pagamento encerrado)"
    );
    expect(getCancellationLabel("CLIENTE")).toBe("Cancelado por você");
    expect(getCancellationLabel("MANUAL")).toBe("Cancelado pela loja");
    expect(getCancellationLabel("CLIENTE", { admin: true })).toBe(
      "Cancelado pelo cliente"
    );
    expect(getCancellationLabel("EXPIRACAO", { admin: true })).toBe(
      "Expiração automática (prazo de pagamento)"
    );
    expect(getCancellationLabel(null)).toBeNull();
  });
});

describe("situação do pedido (apresentação de status + motivo)", () => {
  const casos = [
    ["PENDING", null, "aguardando", "Aguardando pagamento", "Pendente"],
    [
      "WAITING_PAYMENT",
      null,
      "aguardando",
      "Aguardando pagamento",
      "Aguardando pagamento",
    ],
    ["CANCELED", "MANUAL", "cancelado", "Cancelado pela loja", "Cancelado"],
    ["CANCELED", "CLIENTE", "cancelado", "Cancelado por você", "Cancelado"],
    [
      "CANCELED",
      "EXPIRACAO",
      "expirado",
      "Prazo de pagamento encerrado",
      "Expirado",
    ],
    ["CANCELED", null, "cancelado", "Pedido cancelado", "Cancelado"],
  ];

  it.each(casos)(
    "%s / %s: situação %s (%s) e selo %s",
    (status, motivoCancelamento, tipo, rotulo, selo) => {
      const order = { status, motivoCancelamento };

      expect(getOrderSituation(order)).toMatchObject({ tipo, rotulo });
      expect(getOrderBadgeLabel(order)).toBe(selo);
    }
  );

  it.each([
    ["PAID", "Pago"],
    ["PROCESSING", "Em preparação"],
    ["SHIPPED", "Enviado"],
    ["DELIVERED", "Entregue"],
  ])("%s: segue o acompanhamento do backend (sem situação)", (status, selo) => {
    const order = { status, motivoCancelamento: null };

    expect(getOrderSituation(order)).toBeNull();
    expect(getOrderBadgeLabel(order)).toBe(selo);
  });

  it("nunca apresenta compra confirmada antes do pagamento", () => {
    for (const status of ["PENDING", "WAITING_PAYMENT"]) {
      const situacao = getOrderSituation({ status });

      expect(JSON.stringify(situacao)).not.toMatch(/compra confirmada/i);
    }
  });
});
