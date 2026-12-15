import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./estilos.css";
import { aplicar } from "./prefs";

aplicar();

ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);

if ("serviceWorker" in navigator) navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js").catch(() => {});
