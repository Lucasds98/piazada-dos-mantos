import MenuItem from "./MenuItem";

import useNavigation from "../../../hooks/useNavigation";

import "./HeaderNavigation.css";

export default function HeaderNavigation() {
  const { navigation, loading } = useNavigation();

  if (loading) {
    return (
      <nav className="desktop-nav">
        <span>Carregando...</span>
      </nav>
    );
  }

  return (
    <nav className="desktop-nav">
      {navigation.map((item) => (
        <MenuItem key={item.id} item={item} />
      ))}
    </nav>
  );
}
