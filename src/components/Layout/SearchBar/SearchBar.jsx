import "./SearchBar.css";

import { FiSearch } from "react-icons/fi";

export default function SearchBar() {
  return (
    <div className="search-bar">
      <input type="text" placeholder="Buscar camisas, times, ligas..." />

      <button type="button">
        <FiSearch />
      </button>
    </div>
  );
}
