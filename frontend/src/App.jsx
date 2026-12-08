import { Suspense, lazy, useEffect, useState } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import Footer from "./components/Footer";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { fetchHealth } from "./services/api";

const HomePage = lazy(() => import("./pages/HomePage"));
const ExplorePage = lazy(() => import("./pages/ExplorePage"));
const TitleDetailPage = lazy(() => import("./pages/TitleDetailPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const RegisterPage = lazy(() => import("./pages/RegisterPage"));
const LibraryPage = lazy(() => import("./pages/LibraryPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const FilmStudioPage = lazy(() => import("./pages/FilmStudioPage"));

function PageLoader() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-[#A1A1AA]">
      Loading...
    </div>
  );
}

export default function App() {
  const [apiStatus, setApiStatus] = useState({
    checked: false,
    connected: false,
    detail: "",
  });

  useEffect(() => {
    let mounted = true;
    fetchHealth()
      .then((data) => {
        if (!mounted) return;
        setApiStatus({
          checked: true,
          connected: Boolean(data?.database?.connected),
          detail: data?.database?.detail || "ok",
        });
      })
      .catch(() => {
        if (!mounted) return;
        setApiStatus({
          checked: true,
          connected: false,
          detail: "unreachable",
        });
      });

    return () => {
      mounted = false;
    };
  }, []);

  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <div className="flex min-h-screen flex-col bg-[#0B0B0F] text-white">
            <Navbar apiStatus={apiStatus} />
            <main className="flex-1">
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/" element={<HomePage apiStatus={apiStatus} />} />
                  <Route path="/explore" element={<ExplorePage />} />
                  <Route path="/title/:id" element={<TitleDetailPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route
                    path="/library"
                    element={
                      <ProtectedRoute>
                        <LibraryPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="/studio" element={<FilmStudioPage />} />
                  <Route
                    path="/profile"
                    element={
                      <ProtectedRoute>
                        <ProfilePage />
                      </ProtectedRoute>
                    }
                  />
                </Routes>
              </Suspense>
            </main>
            <Footer />
          </div>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
