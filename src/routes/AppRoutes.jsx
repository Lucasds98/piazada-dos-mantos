import { Routes, Route } from "react-router-dom";

import PublicLayout from "../layouts/PublicLayout";

import Dashboard from "../pages/Dashboard";
import SelecaoBrasileira from "../pages/SelecaoBrasileira";
import CopaDoMundo from "../pages/CopaDoMundo";
import Time from "../pages/Time";
import TimeEuropa from "../pages/TimeEuropa";
import CamisaDetalhe from "../pages/CamisaDetalhe";
import Busca from "../pages/Busca";
import SizeGuide from "../pages/SizeGuide";

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/selecao-brasileira" element={<SelecaoBrasileira />} />
        <Route path="/copa-do-mundo" element={<CopaDoMundo />} />
        <Route path="/:pais/:liga/:time" element={<Time />} />
        <Route path="/guia-tamanhos" element={<SizeGuide />} />
        <Route path="/europa/:time" element={<TimeEuropa />} />
        <Route path="/camisa/:id" element={<CamisaDetalhe />} />
        <Route path="/buscar" element={<Busca />} />
      </Route>
    </Routes>
  );
}
