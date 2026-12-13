import "./Avatar.css";

export default function Avatar({
  src,
  alt = "",
  size = 44,
  name = "",
  className = "",
}) {
  const initials = name
    ?.split(" ")
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();

  return (
    <div
      className={`mantos-avatar ${className}`}
      style={{
        width: size,
        height: size,
      }}
    >
      {src ? <img src={src} alt={alt} /> : initials}
    </div>
  );
}
