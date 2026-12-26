import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider, createBrowserRouter } from "react-router-dom";
import "@fontsource/young-serif/400.css";
import "@fontsource-variable/hanken-grotesk";
import "@fontsource/hind-siliguri/bengali-400.css";
import "@fontsource/hind-siliguri/bengali-600.css";
import "./styles.css";
import Layout from "./components/Layout.jsx";
import { Loading } from "./components/ui.jsx";
import { AppProvider } from "./lib/app.jsx";
import { Crash, NotFound } from "./pages/Errors.jsx";
import Home from "./pages/Home.jsx";

const page = (load) => {
  const Page = lazy(load);
  return <Suspense fallback={<Loading />}><Page /></Suspense>;
};

const router = createBrowserRouter([{
  element: <Layout />,
  errorElement: <Crash />,
  children: [
    { path: "/", element: <Home /> },
    { path: "/ask", element: page(() => import("./pages/Ask.jsx")) },
    { path: "/library", element: page(() => import("./pages/Library.jsx")) },
    { path: "/library/:code", element: page(() => import("./pages/Course.jsx")) },
    { path: "/questions", element: page(() => import("./pages/Questions.jsx")) },
    { path: "/questions/new", element: page(() => import("./pages/NewQuestion.jsx")) },
    { path: "/questions/:id", element: page(() => import("./pages/Question.jsx")) },
    { path: "/people/:username", element: page(() => import("./pages/Profile.jsx")) },
    { path: "/signin", element: page(() => import("./pages/SignIn.jsx")) },
    { path: "/moderation", element: page(() => import("./pages/Moderation.jsx")) },
    { path: "*", element: <NotFound /> },
  ],
}]);

createRoot(document.getElementById("root")).render(
  <StrictMode><AppProvider><RouterProvider router={router} /></AppProvider></StrictMode>,
);
