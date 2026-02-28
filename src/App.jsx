import { BrowserRouter, Routes, Route } from "react-router-dom";
import Header from "./components/Header/Header";
import Footer from "./components/Footer/Footer";
import Time from "./pages/Time";

import Categoria from "./pages/Categoria";
import CamisaDetalhe from "./pages/CamisaDetalhe";

import "./styles.css";
import Busca from "./pages/Busca";

function App() {
  return (
    <BrowserRouter>
      <Header />

      <main>
        <Routes>
          <Route path="/:pais/:liga/:time" element={<Time />} />
          <Route path="/camisa/:id" element={<CamisaDetalhe />} />
          <Route path="/buscar" element={<Busca />} />
        </Routes>
      </main>

      <Footer />
    </BrowserRouter>
  );
}

export default App;

