import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles.css';
// Antes do App: o guarda de Voltar/Avançar precisa ser o primeiro ouvinte
// de popstate, registrado antes do <BrowserRouter> (ver utils/historyGuard)
import './utils/historyGuard';
import App from './App';
import reportWebVitals from './reportWebVitals';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
