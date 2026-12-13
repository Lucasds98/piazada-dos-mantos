import "./Stack.css";

export default function Stack({
  children,
  direction = "row",
  gap = 16,
  align = "stretch",
  justify = "flex-start",
  wrap = false,
  fullWidth = false,
  className = "",
  style = {},
}) {
  return (
    <div
      className={`mantos-stack ${
        fullWidth ? "mantos-stack--full" : ""
      } ${className}`}
      style={{
        flexDirection: direction,
        gap,
        alignItems: align,
        justifyContent: justify,
        flexWrap: wrap ? "wrap" : "nowrap",
        ...style,
      }}
    >
      {children}
    </div>
  );
}
