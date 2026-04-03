import { useState, useEffect } from "react";
import camisas from "../data/camisas";
import CardCamisa from "../components/CardCamisa/CardCamisa";
import ModalCamisa from "../components/ModalCamisa/ModalCamisa";

export default function CopaDoMundo() {
  const [camisaSelecionada, setCamisaSelecionada] = useState(null);

  useEffect(() => {
    document.title = "Copa do Mundo 26 | Piazada dos Mantos";
  }, []);

  const camisasSelecao = camisas.filter((c) => c.tipo === "copa-do-mundo");

  const agrupado = camisasSelecao.reduce((acc, camisa) => {
    if (!acc[camisa.selecao]) acc[camisa.selecao] = [];
    acc[camisa.selecao].push(camisa);
    return acc;
  }, {});

  const formatarNome = (nome) =>
    nome.replaceAll("-", " ").replace(/\b\w/g, (l) => l.toUpperCase());

  const renderGrid = (lista) => (
    <div className="grid">
      {lista.map((camisa) => (
        <CardCamisa
          key={`${camisa.selecao}-${camisa.id}`}
          camisa={camisa}
          onClick={setCamisaSelecionada}
        />
      ))}
    </div>
  );

  return (
    <div className="container">
      {/* HERO */}
      <section className="hero-copa">
        <div className="hero-copa-overlay">
          <h1>Copa do Mundo 2026</h1>
        </div>
      </section>

      {/* 🔥 RENDER DINÂMICO */}
      {Object.keys(agrupado)
        .sort()
        .map((selecao) => (
          <div key={selecao}>
            <h2 className="section-title">{formatarNome(selecao)}</h2>

            {renderGrid(agrupado[selecao])}
          </div>
        ))}

      {/* MODAL */}
      {camisaSelecionada && (
        <ModalCamisa
          camisa={camisaSelecionada}
          onClose={() => setCamisaSelecionada(null)}
        />
      )}
    </div>
  );
}
