import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { Compass, Film, Library, LogOut, Menu, Search, Sparkles, User, X, Clapperboard } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { searchTitles } from "../services/api";

const navItems = [
  { to: "/", label: "Home", icon: Sparkles },
  { to: "/explore", label: "Explore", icon: Compass },
  { to: "/library", label: "My Library", icon: Library },
  { to: "/studio", label: "Film Studio", icon: Clapperboard },
];

export default function Navbar({ apiStatus }) {
  const { user, logout } = useAuth();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const searchRef = useRef(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await searchTitles(trimmed, "all", 1);
        setSuggestions((res.items || []).slice(0, 6));
        setShowDropdown(true);
      } catch {
        setSuggestions([]);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setShowDropdown(false);
    navigate(`/explore?q=${encodeURIComponent(trimmed)}`);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0B0B0F]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link to="/" className="group flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 transition group-hover:bg-[#8B5CF6]/20">
              <Film className="h-5 w-5 text-[#8B5CF6]" />
            </div>
            <span className="font-display text-2xl font-black tracking-[0.08em] text-white">
              REEL<span className="text-[#8B5CF6]">QUEST</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? "border-b-2 border-[#8B5CF6] text-[#8B5CF6]"
                      : "border-b-2 border-transparent text-[#A1A1AA] hover:text-white"
                  }`
                }
              >
                <Icon className="h-4 w-4 text-[#8B5CF6]" />
                {label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div ref={searchRef} className="relative hidden sm:flex flex-1 max-w-md">
          <form onSubmit={handleSearch} className="w-full">
            <div className="relative w-full">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => suggestions.length > 0 && setShowDropdown(true)}
                placeholder="Search titles..."
                aria-label="Search entertainment titles"
                className="w-full rounded-xl border border-white/10 bg-[#14141B] py-2 pl-10 pr-4 text-sm text-white placeholder-[#A1A1AA] outline-none transition focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/25"
              />
            </div>
          </form>

          {showDropdown && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-2 overflow-hidden rounded-2xl border border-white/10 bg-[#14141B] shadow-2xl">
              {suggestions.map((item) => (
                <button
                  key={`${item.media_type}-${item.id}`}
                  type="button"
                  onClick={() => {
                    setShowDropdown(false);
                    navigate(`/title/${item.id}`);
                  }}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-white/5"
                >
                  {item.poster_url ? (
                    <img
                      src={item.poster_url}
                      alt={item.title}
                      className="h-10 w-7 rounded object-cover"
                    />
                  ) : (
                    <div className="h-10 w-7 rounded bg-white/10" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white">{item.title}</p>
                    <p className="text-xs text-[#A1A1AA]">
                      {item.media_type.toUpperCase()} {item.release_year ? `• ${item.release_year}` : ""}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div
            title={apiStatus?.connected ? `API & DB Connected (${apiStatus.detail})` : "Checking backend status..."}
            className="hidden lg:flex items-center gap-2 rounded-full border border-white/10 bg-[#14141B] px-3 py-1.5 text-xs text-[#A1A1AA]"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                apiStatus?.connected ? "bg-emerald-400" : apiStatus?.checked ? "bg-amber-400" : "bg-zinc-500"
              }`}
            />
            <span>{apiStatus?.connected ? "API Online" : apiStatus?.checked ? "API Offline" : "Connecting"}</span>
          </div>

          {user ? (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                to="/profile"
                className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#14141B] px-3.5 py-2 text-sm font-medium text-white transition hover:border-[#8B5CF6]/60"
              >
                <User className="h-4 w-4 text-[#38BDF8]" />
                <span>{user.username}</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate("/");
                }}
                title="Sign out"
                className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-[#14141B] p-2 text-[#A1A1AA] transition hover:border-red-500/40 hover:text-red-300"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                to="/login"
                className="rounded-xl border border-white/10 bg-[#14141B] px-3.5 py-2 text-sm font-medium text-white transition hover:border-[#8B5CF6]/60"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="rounded-xl bg-[#8B5CF6] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#7C3AED]"
              >
                Join
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-full border border-white/10 bg-[#14141B] p-2 text-[#A1A1AA] hover:text-white md:hidden"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#0B0B0F] px-4 py-4 md:hidden">
          <form onSubmit={handleSearch} className="mb-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search titles..."
                className="w-full rounded-xl border border-white/10 bg-[#14141B] py-2.5 pl-10 pr-4 text-sm text-white placeholder-[#A1A1AA] outline-none focus:border-[#8B5CF6]"
              />
            </div>
          </form>
          <div className="flex flex-col gap-1">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                    isActive ? "bg-[#14141B] text-white" : "text-[#A1A1AA] hover:text-white"
                  }`
                }
              >
                <Icon className="h-4 w-4 text-[#8B5CF6]" />
                {label}
              </NavLink>
            ))}
            {user ? (
              <>
                <NavLink
                  to="/profile"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-[#A1A1AA] hover:text-white"
                >
                  <User className="h-4 w-4 text-[#38BDF8]" />
                  {user.username}
                </NavLink>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                    navigate("/");
                  }}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-red-300"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </>
            ) : (
              <NavLink
                to="/login"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-[#38BDF8]"
              >
                <User className="h-4 w-4" />
                Sign In / Register
              </NavLink>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
