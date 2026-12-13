import { useFormContext } from "react-hook-form";

export default function useProductGallery() {
  const { watch, setValue } = useFormContext();

  const images = watch("images") || [];

  function setImages(value) {
    setValue("images", value, {
      shouldDirty: true,
    });
  }

  return {
    images,
    setImages,
  };
}
