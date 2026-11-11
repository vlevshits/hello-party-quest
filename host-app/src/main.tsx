import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

const params = new URLSearchParams(window.location.search);
if (params.get("view") === "projector") {
  document.documentElement.classList.add("projector-view");
  document.documentElement.setAttribute("data-view", "projector");
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
