import { useState } from "react";
import { Outlet } from "react-router-dom";

import Footer from "../components/Footer/Footer";
import Header from "../components/Header/Header";
import Sidebar from "../components/Layout/Sidebar/Sidebar";

import "./PublicLayout.css";

export default function PublicLayout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  function toggleSidebar() {
    setSidebarCollapsed((value) => !value);
  }

  return (
    <>
      <Header
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={toggleSidebar}
      />

      <div className={`public-layout ${sidebarCollapsed ? "collapsed" : ""}`}>
        <Sidebar collapsed={sidebarCollapsed} />

        <main className="public-content">
          <Outlet />
        </main>
      </div>

      <Footer />
    </>
  );
}
