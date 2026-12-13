import { useState } from "react";
import { useNavigate } from "react-router-dom";

import "./HeaderSearch.css";
import SearchInput from "../../Ui/SearchInput/SearchInput";

export default function HeaderSearch({ onSearch }) {
  const navigate = useNavigate();

  const [search, setSearch] = useState("");

  function handleSubmit(event) {
    event.preventDefault();

    const value = search.trim();

    if (!value) return;

    navigate(`/buscar?q=${encodeURIComponent(value)}`);

    setSearch("");

    onSearch?.();
  }

  function handleChange(event) {
    setSearch(event.target.value);
  }

  function clearSearch() {
    setSearch("");
  }

  return (
    <div className="mantos-header-search">
      <form onSubmit={handleSubmit} autoComplete="off">
        <SearchInput
          placeholder="Buscar times, ligas ou camisas..."
          value={search}
          onChange={handleChange}
          onClear={clearSearch}
          autoComplete="off"
          aria-label="Buscar produtos"
        />
      </form>
    </div>
  );
}
