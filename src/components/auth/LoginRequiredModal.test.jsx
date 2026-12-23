import { StrictMode, useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import LoginRequiredModal from "./LoginRequiredModal";

const TITULO = "Entre para salvar seus favoritos.";

function renderModal(props = {}, { strict = false } = {}) {
  const handlers = {
    onClose: jest.fn(),
    onLogin: jest.fn(),
    onRegister: jest.fn(),
  };

  const modal = <LoginRequiredModal open {...handlers} {...props} />;

  const utils = render(strict ? <StrictMode>{modal}</StrictMode> : modal);

  return { ...handlers, ...utils };
}

// Abre a partir de um botão, como o coração do card
function ComAbridor() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Favoritar
      </button>
      <LoginRequiredModal
        open={open}
        onClose={() => setOpen(false)}
        onLogin={() => {}}
        onRegister={() => {}}
      />
    </>
  );
}

const botao = (name) => screen.getByRole("button", { name });

// Simula o foco saindo do diálogo (ex.: navegador sem foco no clique);
// a Testing Library não tem API para tirar o foco de um elemento
function focoNoCorpo() {
  document.activeElement.blur(); // eslint-disable-line testing-library/no-node-access
  expect(document.body).toHaveFocus();
}

test("fechado não renderiza nada", () => {
  render(<LoginRequiredModal open={false} />);

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("é um diálogo modal com título e descrição acessíveis", () => {
  renderModal();

  const dialog = screen.getByRole("dialog", { name: TITULO });

  expect(dialog).toHaveAttribute("aria-modal", "true");
  expect(dialog).toHaveAccessibleDescription(
    "Crie sua conta ou entre para guardar esta camisa na sua lista de favoritos."
  );
  expect(screen.getByRole("heading", { name: TITULO })).toBeInTheDocument();
});

test("foco inicial em Entrar", () => {
  renderModal();

  expect(botao("Entrar")).toHaveFocus();
});

test("cada ação chama o callback certo", () => {
  const { onClose, onLogin, onRegister } = renderModal();

  userEvent.click(botao("Entrar"));
  userEvent.click(botao("Criar conta"));
  userEvent.click(botao("Agora não"));
  userEvent.click(botao("Fechar"));

  expect(onLogin).toHaveBeenCalledTimes(1);
  expect(onRegister).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledTimes(2);
});

test("Escape fecha", () => {
  const { onClose } = renderModal();

  userEvent.keyboard("{Escape}");

  expect(onClose).toHaveBeenCalledTimes(1);
});

test("clique fora fecha; clique dentro não", () => {
  const { onClose } = renderModal();

  userEvent.click(screen.getByText(/Crie sua conta/));
  expect(onClose).not.toHaveBeenCalled();

  // O overlay é o elemento pai do diálogo
  userEvent.click(screen.getByRole("dialog").parentElement); // eslint-disable-line testing-library/no-node-access
  expect(onClose).toHaveBeenCalledTimes(1);
});

describe("clique no texto ou em área vazia", () => {
  test("o foco fica no próprio diálogo", () => {
    renderModal();

    userEvent.click(screen.getByText(/Crie sua conta/));

    expect(screen.getByRole("dialog")).toHaveFocus();
  });

  test("Escape fecha depois do clique no texto", () => {
    const { onClose } = renderModal();

    userEvent.click(screen.getByText(/Crie sua conta/));
    userEvent.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("Escape fecha mesmo com o foco fora do diálogo", () => {
    const { onClose } = renderModal();

    focoNoCorpo();
    fireEvent.keyDown(document.body, { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("Tab e Shift+Tab a partir do diálogo ficam dentro dele", () => {
    renderModal();

    userEvent.click(screen.getByText(/Crie sua conta/));
    userEvent.tab();
    expect(botao("Fechar")).toHaveFocus();

    userEvent.click(screen.getByText(/Crie sua conta/));
    userEvent.tab({ shift: true });
    expect(botao("Agora não")).toHaveFocus();
  });

  test("Tab e Shift+Tab com o foco no corpo da página voltam ao diálogo", () => {
    // Botões da página atrás do modal: o foco não pode ir para eles
    render(
      <>
        <button type="button">Antes</button>
        <LoginRequiredModal open />
        <button type="button">Depois</button>
      </>
    );

    focoNoCorpo();
    userEvent.tab();
    expect(botao("Fechar")).toHaveFocus();

    focoNoCorpo();
    userEvent.tab({ shift: true });
    expect(botao("Agora não")).toHaveFocus();

    // Do último ao primeiro sem passar pela página
    userEvent.tab();
    expect(botao("Fechar")).toHaveFocus();
    userEvent.tab({ shift: true });
    expect(botao("Agora não")).toHaveFocus();
  });
});

test("Tab percorre os botões e dá a volta nos dois sentidos", () => {
  renderModal();

  const ordem = ["Entrar", "Criar conta", "Agora não", "Fechar", "Entrar"];

  ordem.slice(1).forEach((nome) => {
    userEvent.tab();
    expect(botao(nome)).toHaveFocus();
  });

  userEvent.tab({ shift: true });
  expect(botao("Fechar")).toHaveFocus();
});

describe("focáveis desabilitados, ocultos ou removidos", () => {
  test("pula botão desabilitado", () => {
    renderModal();

    botao("Agora não").disabled = true;
    botao("Criar conta").focus();
    userEvent.tab();

    expect(botao("Fechar")).toHaveFocus();
  });

  test("pula botão oculto", () => {
    renderModal();

    botao("Criar conta").style.display = "none";
    userEvent.tab();

    expect(botao("Agora não")).toHaveFocus();
  });

  test("item removido depois de focado: Tab volta ao início", () => {
    renderModal();

    const dialog = screen.getByRole("dialog");
    const extra = document.createElement("button");

    extra.textContent = "Extra";
    dialog.appendChild(extra); // eslint-disable-line testing-library/no-node-access

    botao("Agora não").focus();
    userEvent.tab();
    expect(extra).toHaveFocus();

    extra.remove();
    userEvent.tab();
    expect(botao("Fechar")).toHaveFocus();
  });
});

describe("listener do teclado", () => {
  test("é removido ao fechar (sem vazamento)", () => {
    const { onClose, rerender } = renderModal();

    rerender(<LoginRequiredModal open={false} onClose={onClose} />);
    fireEvent.keyDown(document.body, { key: "Escape" });

    expect(onClose).not.toHaveBeenCalled();
  });

  test("é removido ao desmontar com o modal aberto", () => {
    const { onClose, unmount } = renderModal();

    unmount();
    fireEvent.keyDown(document.body, { key: "Escape" });

    expect(onClose).not.toHaveBeenCalled();
  });

  test("sem duplicação no StrictMode (Escape chama onClose uma vez)", () => {
    const { onClose } = renderModal({}, { strict: true });

    expect(botao("Entrar")).toHaveFocus();

    focoNoCorpo();
    fireEvent.keyDown(document.body, { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("usa sempre o onClose mais recente", () => {
    const antigo = jest.fn();
    const novo = jest.fn();
    const { rerender } = render(<LoginRequiredModal open onClose={antigo} />);

    rerender(<LoginRequiredModal open onClose={novo} />);
    userEvent.keyboard("{Escape}");

    expect(antigo).not.toHaveBeenCalled();
    expect(novo).toHaveBeenCalledTimes(1);
  });

  test("Escape não chega aos listeners globais de outros componentes", () => {
    const global = jest.fn();

    document.addEventListener("keydown", global);

    try {
      renderModal();
      userEvent.keyboard("{Escape}");

      expect(global).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener("keydown", global);
    }
  });
});

describe("retorno do foco", () => {
  test("ao fechar, o foco volta para quem abriu", () => {
    render(<ComAbridor />);

    const abridor = screen.getByRole("button", { name: "Favoritar" });

    abridor.focus();
    userEvent.click(abridor);

    expect(botao("Entrar")).toHaveFocus();

    userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(abridor).toHaveFocus();
  });

  test("quem abriu não existe mais: fecha sem erro", () => {
    const abridor = document.createElement("button");

    document.body.appendChild(abridor);
    abridor.focus();

    const { rerender } = render(<LoginRequiredModal open />);

    abridor.remove();

    expect(() => rerender(<LoginRequiredModal open={false} />)).not.toThrow();
    expect(abridor).not.toHaveFocus();
  });
});
