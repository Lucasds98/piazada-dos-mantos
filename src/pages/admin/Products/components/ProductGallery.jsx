import { useEffect, useState } from "react";

import toast from "react-hot-toast";

import http from "../../../../api/http";

import UploadGallery from "../../../../components/Ui/UploadGallery/UploadGallery";

export default function ProductGallery({ product }) {
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(false);

  function buildImageUrl(fileName) {
    if (!product?.team?.league?.country?.slug) {
      return "";
    }

    return `/images/${product.team.league.country.slug}/${product.team.league.slug}/${product.team.slug}/${product.folder}/${fileName}`;
  }

  useEffect(() => {
    if (!product?.images?.length) {
      setImages([]);
      return;
    }

    const mapped = product.images.map((image) => ({
      id: image.id,
      fileName: image.fileName,
      preview: buildImageUrl(image.fileName),
    }));

    setImages(mapped);
  }, [product]);

  async function handleUpload(files) {
    if (!product?.id) {
      toast.error("Salve o produto antes de enviar as imagens.");
      return;
    }

    if (!files.length) {
      toast.error("Selecione pelo menos uma imagem.");
      return;
    }

    const formData = new FormData();

    files.forEach(({ file }) => {
      formData.append("files", file);
    });

    try {
      setLoading(true);

      const { data } = await http.post(
        `/products/${product.id}/images`,
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        }
      );

      const uploadedImages = (data.files || []).map((fileName, index) => ({
        fileName,
        ordem: index,
        preview: buildImageUrl(fileName),
      }));

      setImages(uploadedImages);

      toast.success("Imagens enviadas com sucesso.");
    } catch (error) {
      console.error(error);
      toast.error("Erro ao enviar imagens.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <UploadGallery
      label="Galeria do Produto"
      value={images}
      loading={loading}
      onUpload={handleUpload}
    />
  );
}
