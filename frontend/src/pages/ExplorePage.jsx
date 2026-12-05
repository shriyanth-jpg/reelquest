import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Compass, Film, Gamepad2, Search, SlidersHorizontal, Tv } from "lucide-react";
import SkeletonCard from "../components/SkeletonCard";
import TitleCard from "../components/TitleCard";
import { fetchTitles, searchTitles } from "../services/api";

const MEDIA_TABS = [
  { id: "all", label: "All Titles", icon: Compass },
  { id: "movie", label: "Movies", icon: Film },
  { id: "series", label: "TV Series", icon: Tv },
  { id: "game", label: "Video Games", icon: Gamepad2 },
];

export default function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [debouncedQuery, setDebouncedQuery] = useState(searchParams.get("q") || "");
  const [mediaType, setMediaType] = useState(searchParams.get("media") || "all");
  const [genre, setGenre] = useState(searchParams.get("genre") || "");
  const [year, setYear] = useState("");
  const [minRating, setMinRating] = useState("");
  const [platform, setPlatform] = useState("");
  const [sortBy, setSortBy] = useState("popular");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [totalPages, setTotalPages] = useState(1);
  const [sourceStatus, setSourceStatus] = useState("ok");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const nextQ = searchParams.get("q") || "";
    const nextMedia = searchParams.get("media") || "all";
    const nextGenre = searchParams.get("genre") || "";
    setQuery(nextQ);
    setDebouncedQuery(nextQ.trim());
    setMediaType(nextMedia);
    setGenre(nextGenre);
    setPage(1);
  }, [searchParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const request = debouncedQuery
      ? searchTitles(debouncedQuery, mediaType, page)
      : fetchTitles({
          media_type: mediaType,
          genre: genre || undefined,
          year: year || undefined,
          min_rating: minRating ? Number(minRating) : undefined,
          platform: mediaType === "game" && platform ? platform : undefined,
          sort_by: sortBy,
          page,
        });

    request
      .then((res) => {
        if (!active) return;
        setItems(res.items || []);
        setTotalPages(res.total_pages || 1);
        setSourceStatus(res.source_status || "ok");
      })
      .catch(() => {
        if (!active) return;
        setItems([]);
        setSourceStatus("error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedQuery, mediaType, genre, year, minRating, platform, sortBy, page]);

  const handleMediaChange = (nextMedia) => {
    setMediaType(nextMedia);
    setPage(1);
    const nextParams = new URLSearchParams(searchParams);
    if (nextMedia === "all") nextParams.delete("media");
    else nextParams.set("media", nextMedia);
    setSearchParams(nextParams, { replace: true });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Explore</h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Unified discovery across movies, TV series, and video games.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <SlidersHorizontal className="h-4 w-4 text-[#A1A1AA]" />
          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            aria-label="Sort titles"
            className="rounded-xl border border-white/10 bg-[#14141B] px-3.5 py-2 text-sm text-white outline-none focus:border-[#8B5CF6]"
          >
            <option value="popular">Most Popular</option>
            <option value="rating">Highest Rated</option>
            <option value="newest">Newest Releases</option>
            <option value="alpha">Alphabetical</option>
          </select>
        </div>
      </div>

      {/* Media Type Tabs */}
      <div className="flex flex-wrap gap-2">
        {MEDIA_TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => handleMediaChange(id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
              mediaType === id
                ? "bg-[#8B5CF6] text-white"
                : "border border-white/10 bg-[#14141B] text-[#A1A1AA] hover:text-white"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Search & Filters Bar */}
      <div className="grid gap-3 rounded-2xl border border-white/10 bg-[#14141B] p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title..."
            className="w-full rounded-xl border border-white/10 bg-[#0B0B0F] py-2 pl-9 pr-3 text-sm text-white placeholder-[#A1A1AA] outline-none focus:border-[#8B5CF6]"
          />
        </div>

        <input
          type="text"
          value={genre}
          onChange={(e) => {
            setGenre(e.target.value);
            setPage(1);
          }}
          placeholder="Genre (e.g. Sci-Fi, RPG)"
          className="rounded-xl border border-white/10 bg-[#0B0B0F] px-3 py-2 text-sm text-white placeholder-[#A1A1AA] outline-none focus:border-[#8B5CF6]"
        />

        <input
          type="text"
          value={year}
          onChange={(e) => {
            setYear(e.target.value);
            setPage(1);
          }}
          placeholder="Year (e.g. 2024)"
          className="rounded-xl border border-white/10 bg-[#0B0B0F] px-3 py-2 text-sm text-white placeholder-[#A1A1AA] outline-none focus:border-[#8B5CF6]"
        />

        <div className="flex gap-2">
          <input
            type="number"
            min="0"
            max="10"
            step="0.5"
            value={minRating}
            onChange={(e) => {
              setMinRating(e.target.value);
              setPage(1);
            }}
            placeholder="Min rating"
            className="w-full rounded-xl border border-white/10 bg-[#0B0B0F] px-3 py-2 text-sm text-white placeholder-[#A1A1AA] outline-none focus:border-[#8B5CF6]"
          />
          {mediaType === "game" && (
            <select
              value={platform}
              onChange={(e) => {
                setPlatform(e.target.value);
                setPage(1);
              }}
              aria-label="Game platform"
              className="rounded-xl border border-white/10 bg-[#0B0B0F] px-2.5 py-2 text-xs text-white outline-none focus:border-[#8B5CF6]"
            >
              <option value="">All Platforms</option>
              <option value="4">PC</option>
              <option value="187">PS5</option>
              <option value="186">Xbox Series</option>
              <option value="7">Switch</option>
            </select>
          )}
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, idx) => (
            <SkeletonCard key={idx} />
          ))}
        </div>
      ) : items.length > 0 ? (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {items.map((item) => (
              <TitleCard key={`${item.media_type}-${item.id}`} item={item} />
            ))}
          </div>

          <div className="flex items-center justify-center gap-4 pt-4">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#14141B] px-4 py-2 text-sm text-white disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" /> Prev
            </button>
            <span className="text-xs text-[#A1A1AA]">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#14141B] px-4 py-2 text-sm text-white disabled:opacity-40"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-white/15 bg-[#14141B]/60 p-12 text-center">
          <Compass className="mx-auto h-10 w-10 text-[#8B5CF6]" />
          <h2 className="mt-4 text-lg font-semibold text-white">No matching titles found</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#A1A1AA]">
            {sourceStatus.includes("key_missing")
              ? "Configure TMDB_API_KEY and RAWG_API_KEY in backend/.env to fetch live movies, series, and games."
              : "Try adjusting your search query or filter criteria."}
          </p>
        </div>
      )}
    </div>
  );
}
