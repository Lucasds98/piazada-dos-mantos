import { fireEvent, render, screen } from "@testing-library/react";

import Modal from "./Modal";

// No navegador, mousedown num elemento e mouseup em outro geram o click no
// ancestral comum. Ao arrastar de dentro do modal para o fundo, esse ancestral
// é o próprio fundo (overlay). O jsdom não faz esse cálculo, então os testes
// disparam o click no alvo que o navegador usaria.
function renderizar() {
  const onClose = jest.fn();

  render(
    <Modal open onClose={onClose} title="Modal de teste">
      <input aria-label="Campo" defaultValue="texto" />
    </Modal>
  );

  const fundo = document.querySelector(".mantos-modal-overlay");
  const caixa = document.querySelector(".mantos-modal");
  const campo = screen.getByLabelText("Campo");

  return { onClose, fundo, caixa, campo };
}

function arrastar(inicio, fim, alvoDoClick) {
  fireEvent.mouseDown(inicio);
  fireEvent.mouseUp(fim);
  fireEvent.click(alvoDoClick);
}

describe("Modal — fechamento pelo fundo", () => {
  test("clique no fundo (pressionar e soltar no fundo) fecha", () => {
    const { onClose, fundo } = renderizar();

    arrastar(fundo, fundo, fundo);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("arrastar de dentro do campo e soltar no fundo NÃO fecha", () => {
    const { onClose, fundo, campo } = renderizar();

    arrastar(campo, fundo, fundo);

    expect(onClose).not.toHaveBeenCalled();
  });

  test("arrastar de dentro da caixa (fora de campo) e soltar no fundo NÃO fecha", () => {
    const { onClose, fundo, caixa } = renderizar();

    arrastar(caixa, fundo, fundo);

    expect(onClose).not.toHaveBeenCalled();
  });

  test("pressionar no fundo e soltar dentro da caixa NÃO fecha", () => {
    const { onClose, fundo, campo } = renderizar();

    arrastar(fundo, campo, fundo);

    expect(onClose).not.toHaveBeenCalled();
  });

  test("depois de um arrasto para fora, um clique real no fundo ainda fecha", () => {
    const { onClose, fundo, campo } = renderizar();

    arrastar(campo, fundo, fundo);
    expect(onClose).not.toHaveBeenCalled();

    arrastar(fundo, fundo, fundo);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("clique dentro da caixa não fecha", () => {
    const { onClose, campo } = renderizar();

    arrastar(campo, campo, campo);

    expect(onClose).not.toHaveBeenCalled();
  });

  test("botão X continua fechando", () => {
    const { onClose } = renderizar();

    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("fechado (open=false) não renderiza nada", () => {
    render(
      <Modal open={false} onClose={() => {}}>
        <p>conteúdo</p>
      </Modal>
    );

    expect(screen.queryByText("conteúdo")).not.toBeInTheDocument();
    expect(document.querySelector(".mantos-modal-overlay")).toBeNull();
  });
});
