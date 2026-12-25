import "./Skeleton.css";

/**
 * Bloco decorativo de carregamento (escondido de leitores de tela). Para
 * anunciar o carregamento, envolva os blocos em <SkeletonRegion>.
 * Variantes com estilo: text, rectangular, rounded, circular. "rect" (usada
 * pelas telas atuais) depende só de height/radius/width passados por props.
 */
export default function Skeleton({
  variant = "text",
  width,
  height,
  radius,
  animation = true,
  className = "",
  style = {},
}) {
  const classes = [
    "mantos-skeleton",
    `mantos-skeleton--${variant}`,
    animation && "mantos-skeleton--animation",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={classes}
      aria-hidden="true"
      style={{
        width,
        height,
        borderRadius: radius,
        ...style,
      }}
    />
  );
}
