import { useState } from "react";

export default function ModalCamisa({ camisa, onClose }) {
  const [imagemAtiva, setImagemAtiva] = useState(camisa.imagens[0]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        onClick={(e) => e.stopPropagation()}
      >
        <button className="modal-close" onClick={onClose}>
          ✕
        </button>

        <div className="modal-content">
          <div className="modal-image">
            <img src={imagemAtiva} alt={camisa.nome} />
          </div>

          <div className="modal-info">
            <h2>{camisa.nome}</h2>

            <div className="modal-thumbs">
              {camisa.imagens.map((img, i) => (
                <img
                  key={i}
                  src={img}
                  alt=""
                  className={img === imagemAtiva ? "active" : ""}
                  onClick={() => setImagemAtiva(img)}
                />
              ))}
            </div>

            <button className="btn-whatsapp">
              Comprar no WhatsApp
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}