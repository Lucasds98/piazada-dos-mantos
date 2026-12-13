import "./Skeleton.css";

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
      style={{
        width,
        height,
        borderRadius: radius,
        ...style,
      }}
    />
  );
}
