import { useState } from "react";
import { FiAlertTriangle, FiStar, FiTrash2 } from "react-icons/fi";
import toast from "react-hot-toast";

import { Badge, Button } from "../../../../../components/Ui";
import UploadGallery from "../../../../../components/Ui/UploadGallery/UploadGallery";

import getApiErrorMessage from "../../../../../utils/getApiErrorMessage";
import { resolveImageUrl } from "../../../../../utils/imageUrl";

import "./VariantGallery.css";

const MAX_IMAGES = 5;

// Referência estável: o UploadGallery reinicia a seleção quando "value" muda
const NO_SELECTION = [];

export default function VariantGallery({ variant, api, legacyImages = 0 }) {
  const [uploading, setUploading] = useState(false);
  const [busyImageId, setBusyImageId] = useState(null);
  const [uploadKey, setUploadKey] = useState(0);

  // Último envio sem confirmação do servidor: { listReloaded } ou null
  const [unconfirmed, setUnconfirmed] = useState(null);
  const [checking, setChecking] = useState(false);

  const images = [...(variant.images ?? [])].sort(
    (a, b) => a.ordem - b.ordem || a.id - b.id
  );

  async function handleUpload(selected) {
    const files = selected.map((item) => item.file).filter(Boolean);

    if (!files.length) {
      toast.error("Selecione pelo menos uma imagem.");
      return;
    }

    try {
      setUploading(true);
      setUnconfirmed(null);

      await api.uploadImages(variant.id, files.slice(0, MAX_IMAGES));

      toast.success("Imagens enviadas com sucesso.");

      // Limpa a seleção do UploadGallery
      setUploadKey((key) => key + 1);
    } catch (error) {
      console.error(error, error?.response?.data);

      if (error?.unconfirmed) {
        setUnconfirmed({ listReloaded: error.listReloaded });
        toast("Envio sem confirmação. Confira as imagens antes de reenviar.", {
          icon: "⚠️",
          duration: 8000,
        });
        return;
      }

      toast.error(
        getApiErrorMessage(error, "Não foi possível enviar as imagens.")
      );
    } finally {
      setUploading(false);
    }
  }

  // Só consulta a lista; não envia nada
  async function handleCheck() {
    setChecking(true);

    const listReloaded = await api.reload();

    setUnconfirmed({ listReloaded });
    setChecking(false);
  }

  async function runImageAction(imageId, action, successMessage, fallback) {
    try {
      setBusyImageId(imageId);

      await action();

      toast.success(successMessage);
    } catch (error) {
      console.error(error, error?.response?.data);

      toast.error(getApiErrorMessage(error, fallback));
    } finally {
      setBusyImageId(null);
    }
  }

  return (
    <div className="variant-gallery">
      <div className="variant-section-title">
        <h4>Imagens desta versão (opcional)</h4>
        <p>
          Adicione até {MAX_IMAGES} fotos específicas desta versão. Quando esta
          versão for selecionada na loja, estas imagens serão exibidas.
        </p>
        <p className="variant-gallery-help">
          As imagens de uma versão não alteram as imagens das outras versões
          deste produto.
        </p>
      </div>

      {images.length ? (
        <div className="variant-gallery-grid">
          {images.map((image) => (
            <div
              key={image.id}
              className={`variant-gallery-item ${image.principal ? "principal" : ""}`}
            >
              <img
                src={resolveImageUrl(image.url)}
                alt={`${variant.nome} ${image.ordem + 1}`}
              />

              {image.principal && (
                <Badge
                  color="success"
                  size="sm"
                  className="variant-gallery-badge"
                >
                  Principal
                </Badge>
              )}

              <div className="variant-gallery-actions">
                {!image.principal && (
                  <Button
                    size="sm"
                    variant="outlined"
                    startIcon={<FiStar />}
                    loading={busyImageId === image.id}
                    onClick={() =>
                      runImageAction(
                        image.id,
                        () => api.setPrincipalImage(variant.id, image.id),
                        "Imagem principal definida.",
                        "Não foi possível definir a imagem principal."
                      )
                    }
                  >
                    Principal
                  </Button>
                )}

                <Button
                  size="sm"
                  variant="text"
                  color="secondary"
                  startIcon={<FiTrash2 />}
                  disabled={busyImageId === image.id}
                  onClick={() =>
                    runImageAction(
                      image.id,
                      () => api.removeImage(variant.id, image.id),
                      "Imagem removida.",
                      "Não foi possível remover a imagem."
                    )
                  }
                >
                  Remover
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="variant-gallery-empty">
          Nenhuma imagem cadastrada para esta versão.
          {legacyImages > 0 &&
            " Enquanto isso, a loja exibe as imagens do cadastro anterior do produto."}
        </p>
      )}

      {images.length > 0 && (
        <div className="variant-gallery-warning">
          <FiAlertTriangle />
          <span>
            Enviar novas imagens substituirá as imagens atuais desta versão. As
            imagens das outras versões não são alteradas.
          </span>
        </div>
      )}

      {unconfirmed && (
        <div className="variant-gallery-warning" role="alert">
          <FiAlertTriangle />
          <div className="variant-gallery-unconfirmed">
            <strong>Não recebemos a confirmação do envio.</strong>
            <span>
              As imagens podem ter sido salvas ou ainda estar sendo processadas.{" "}
              {unconfirmed.listReloaded
                ? "A lista acima foi atualizada agora."
                : "Não foi possível atualizar a lista acima; ela pode estar desatualizada."}{" "}
              Aguarde cerca de um minuto, atualize a lista e confira as imagens.
              Só envie de novo se elas não aparecerem.
            </span>
            <Button
              size="sm"
              variant="outlined"
              loading={checking}
              disabled={uploading}
              onClick={handleCheck}
            >
              Atualizar lista
            </Button>
          </div>
        </div>
      )}

      <UploadGallery
        key={uploadKey}
        label={
          images.length
            ? "Enviar novas imagens desta versão"
            : "Enviar imagens desta versão"
        }
        value={NO_SELECTION}
        maxFiles={MAX_IMAGES}
        loading={uploading}
        onUpload={handleUpload}
      />
    </div>
  );
}
