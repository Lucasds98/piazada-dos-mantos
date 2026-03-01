import { useEffect, useState } from "react";

export default function ModalCamisa({ camisa, onClose }) {
  const [imagemAtiva, setImagemAtiva] = useState(camisa.imagens[0]);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "auto";
    };
  }, []);

  const telefone = "5541999716047"; // DDI + DDD + número
  const siteUrl = window.location.origin;
  const imagemPrincipal = `${siteUrl}${camisa.imagens[0]}`;

  const mensagem = encodeURIComponent(
    `
Olá Piazada dos Mantos!
Tenho interesse no modelo:

${camisa.nome}

Imagem do modelo:
${imagemPrincipal}

Poderia me informar a disponibilidade?
`.trim()
  );

  const linkWhatsapp = `https://wa.me/${telefone}?text=${mensagem}`;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          ✕
        </button>

        <div className="modal-content modal-scroll">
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

            <a
              href={linkWhatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-whatsapp"
            >
              Comprar no WhatsApp
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
