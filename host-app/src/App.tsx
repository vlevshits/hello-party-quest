import { lazy, Suspense } from "react";

const ProjectorApp = lazy(() => import("./components/App/ProjectorApp"));
const OperatorApp = lazy(() => import("./components/App/OperatorApp"));

function App() {
  const params = new URLSearchParams(window.location.search);
  const isProjector = params.get("view") === "projector";

  return (
    <Suspense fallback={<div className="min-h-[100dvh] w-screen bg-zinc-950" />}>
      {isProjector ? <ProjectorApp /> : <OperatorApp />}
    </Suspense>
  );
}

export default App;
