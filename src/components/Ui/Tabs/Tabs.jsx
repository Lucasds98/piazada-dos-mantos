import { createContext, useContext, useState } from "react";
import "./Tabs.css";

const TabsContext = createContext();

function Tabs({
  children,
  defaultValue,
  value,
  onValueChange,
  className = "",
}) {
  const [internalValue, setInternalValue] = useState(defaultValue);

  const currentValue = value ?? internalValue;

  const handleChange = (newValue) => {
    if (value === undefined) {
      setInternalValue(newValue);
    }

    onValueChange?.(newValue);
  };

  return (
    <TabsContext.Provider
      value={{
        value: currentValue,
        onChange: handleChange,
      }}
    >
      <div className={`mantos-tabs ${className}`}>{children}</div>
    </TabsContext.Provider>
  );
}

function List({ children, className = "" }) {
  return <div className={`mantos-tabs-list ${className}`}>{children}</div>;
}

function Trigger({ children, value, className = "" }) {
  const ctx = useContext(TabsContext);

  const active = ctx.value === value;

  return (
    <button
      type="button"
      className={`mantos-tabs-trigger ${
        active ? "mantos-tabs-trigger--active" : ""
      } ${className}`}
      onClick={() => ctx.onChange(value)}
    >
      {children}
    </button>
  );
}

function Content({ children, value, className = "" }) {
  const ctx = useContext(TabsContext);

  if (ctx.value !== value) return null;

  return <div className={`mantos-tabs-content ${className}`}>{children}</div>;
}

Tabs.List = List;
Tabs.Trigger = Trigger;
Tabs.Content = Content;

export default Tabs;
