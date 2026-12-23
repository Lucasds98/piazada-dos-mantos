import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import StatusPanel from "./StatusPanel";

function montarPainel(statusPermitidos = ["WAITING_PAYMENT", "CANCELED"]) {
  const onChange = jest.fn().mockResolvedValue(true);

  render(
    <StatusPanel
      order={{ status: "PENDING", acoes: { statusPermitidos } }}
      pending={null}
      error={null}
      onChange={onChange}
    />
  );

  return onChange;
}

const novoStatus = () => screen.getByLabelText("Novo status");
const alterar = () => screen.getByRole("button", { name: "Alterar status" });

describe("StatusPanel — sem pagamento manual", () => {
  it("opções = exatamente as do backend (sem Pago)", () => {
    montarPainel();

    expect([...novoStatus().options].map((option) => option.value)).toEqual([
      "",
      "WAITING_PAYMENT",
      "CANCELED",
    ]);
    expect(
      screen.getByText(
        'O status "Pago" é definido somente pela confirmação do pagamento.'
      )
    ).toBeInTheDocument();
  });

  it("sem opções: avisa que não há alteração disponível", () => {
    montarPainel([]);

    expect(
      screen.getByText(
        "Nenhuma alteração de status disponível para este pedido."
      )
    ).toBeInTheDocument();
  });
});

describe("StatusPanel — cancelamento exige motivo", () => {
  it("sem motivo o botão fica desabilitado", async () => {
    montarPainel();

    await userEvent.selectOptions(novoStatus(), "CANCELED");

    expect(alterar()).toBeDisabled();
    expect(
      screen.getByLabelText("Motivo do cancelamento (obrigatório)")
    ).toBeRequired();
    expect(
      screen.getByText("Informe o motivo para cancelar o pedido.")
    ).toBeInTheDocument();
  });

  it("só espaços não contam como motivo", async () => {
    montarPainel();

    await userEvent.selectOptions(novoStatus(), "CANCELED");
    await userEvent.type(
      screen.getByLabelText("Motivo do cancelamento (obrigatório)"),
      "   "
    );

    expect(alterar()).toBeDisabled();
  });

  it("com motivo: confirma, avisa da devolução do estoque e envia o motivo", async () => {
    const onChange = montarPainel();

    await userEvent.selectOptions(novoStatus(), "CANCELED");
    await userEvent.type(
      screen.getByLabelText("Motivo do cancelamento (obrigatório)"),
      " Cliente desistiu. "
    );
    await userEvent.click(alterar());

    expect(
      screen.getByText(/Os itens de pronta entrega voltam ao estoque/)
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Confirmar" }));

    expect(onChange).toHaveBeenCalledWith({
      status: "CANCELED",
      observacao: "Cliente desistiu.",
    });
  });

  it("outros status continuam com observação opcional", async () => {
    const onChange = montarPainel();

    await userEvent.selectOptions(novoStatus(), "WAITING_PAYMENT");

    expect(alterar()).toBeEnabled();
    await userEvent.click(alterar());
    await userEvent.click(screen.getByRole("button", { name: "Confirmar" }));

    expect(onChange).toHaveBeenCalledWith({
      status: "WAITING_PAYMENT",
      observacao: "",
    });
  });
});
