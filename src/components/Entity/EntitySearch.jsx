import { SearchInput } from "../Ui";

import "./entity.css";

export default function EntitySearch({
  value,
  onChange,
  placeholder = "Pesquisar...",
}) {
  return (
    <SearchInput
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      fullWidth
    />
  );
}
