import { useState } from "react";
import toast from "react-hot-toast";

import UploadGallery from "../UploadGallery/UploadGallery";
import http from "../../../api/http";

export default function ProductGallery({ product }) {
  const [images, setImages] = useState([]);

  async function upload(files) {
    setImages(files);

    if (!product?.id) return;

    const formData = new FormData();

    files.forEach(({ file }) => {
      formData.append("files", file);
    });

    try {
      await http.post(`/products/${product.id}/images`, formData);

      toast.success("Imagens enviadas com sucesso.");
    } catch (error) {
      console.error(error);

      toast.error("Erro ao enviar imagens.");
    }
  }

  return (
    <UploadGallery
      label="Galeria do Produto"
      value={images}
      onChange={upload}
    />
  );
}
