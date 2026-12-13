import { useEffect, useRef, useState } from "react";
import { FiImage, FiTrash2, FiUpload, FiSave } from "react-icons/fi";

import "./UploadGallery.css";

export default function UploadGallery({
  label = "Galeria",
  value = [],
  maxFiles = 5,
  accept = "image/*",
  loading = false,
  onUpload,
}) {
  const inputRef = useRef(null);

  const [images, setImages] = useState([]);

  useEffect(() => {
    setImages(value);
  }, [value]);

  function handleFiles(event) {
    const files = Array.from(event.target.files || []);

    if (!files.length) return;

    const selected = files.slice(0, maxFiles);

    const mapped = selected.map((file) => ({
      file,
      preview: URL.createObjectURL(file),
    }));

    setImages(mapped);
  }

  function remove(index) {
    const updated = [...images];

    URL.revokeObjectURL(updated[index].preview);

    updated.splice(index, 1);

    setImages(updated);
  }

  async function handleUpload() {
    onUpload?.(images);
  }

  return (
    <div className="mantos-gallery">
      {label && <label className="mantos-gallery-label">{label}</label>}

      <div
        className="mantos-gallery-dropzone"
        onClick={() => inputRef.current?.click()}
      >
        <FiUpload size={42} />

        <h4>Selecionar imagens</h4>

        <span>Clique aqui para escolher até {maxFiles} imagens.</span>

        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          accept={accept}
          onChange={handleFiles}
        />
      </div>

      {!images.length && (
        <div className="mantos-gallery-empty">
          <FiImage size={36} />

          <span>Nenhuma imagem selecionada.</span>
        </div>
      )}

      {!!images.length && (
        <>
          <div className="mantos-gallery-grid">
            {images.map((image, index) => (
              <div key={index} className="mantos-gallery-card">
                <img src={image.preview} alt="" />

                <div className="mantos-gallery-footer">
                  <strong>{String(index).padStart(2, "0")}</strong>

                  <button type="button" onClick={() => remove(index)}>
                    <FiTrash2 />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mantos-gallery-upload">
            <button
              type="button"
              className="mantos-gallery-save"
              onClick={handleUpload}
              disabled={loading}
            >
              <FiSave />

              {loading ? "Enviando..." : "Salvar Fotos"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
