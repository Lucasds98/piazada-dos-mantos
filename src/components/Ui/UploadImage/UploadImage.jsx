import { useEffect, useState } from "react";
import { FiImage, FiTrash2, FiUpload } from "react-icons/fi";

import "./UploadImage.css";

export default function UploadImage({
  label = "Imagem",
  value = "",
  onChange,
  accept,
}) {
  const [preview, setPreview] = useState(value);

  useEffect(() => {
    setPreview(value);
  }, [value]);

  function handleFile(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (preview?.startsWith("blob:")) {
      URL.revokeObjectURL(preview);
    }

    const url = URL.createObjectURL(file);

    setPreview(url);

    onChange?.(file);
  }

  function handleRemove() {
    if (preview?.startsWith("blob:")) {
      URL.revokeObjectURL(preview);
    }

    setPreview("");

    onChange?.(null);
  }

  return (
    <div className="mantos-upload">
      {label && <label className="mantos-upload-label">{label}</label>}

      <div className="mantos-upload-preview">
        {preview ? (
          <img src={preview} alt="Preview" />
        ) : (
          <div className="mantos-upload-empty">
            <FiImage size={38} />
            <span>Nenhuma imagem</span>
          </div>
        )}
      </div>

      <div className="mantos-upload-actions">
        <label className="mantos-upload-button">
          <FiUpload />
          Escolher imagem
          <input
            type="file"
            accept={accept || "image/*"}
            hidden
            onChange={handleFile}
          />
        </label>

        {preview && (
          <button
            type="button"
            className="mantos-upload-remove"
            onClick={handleRemove}
          >
            <FiTrash2 />
            Remover
          </button>
        )}
      </div>
    </div>
  );
}
