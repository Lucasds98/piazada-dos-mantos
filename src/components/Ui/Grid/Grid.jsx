import "./Grid.css";

export default function Grid({
  children,
  columns = 4,
  gap = 24,
  minWidth,
  className = "",
  style = {},
}) {
  const gridStyle = {
    gap,
    ...style,
  };

  if (minWidth) {
    gridStyle.gridTemplateColumns = `repeat(auto-fill,minmax(${minWidth}px,1fr))`;
  } else {
    gridStyle.gridTemplateColumns = `repeat(${columns},1fr)`;
  }

  return (
    <div className={`mantos-grid ${className}`} style={gridStyle}>
      {children}
    </div>
  );
}
