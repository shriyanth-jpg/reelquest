import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, BookmarkPlus, ChevronLeft, ChevronRight, Compass, Film, Search, SlidersHorizontal, Sparkles, Star, Tv } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import SkeletonCard from "../components/SkeletonCard";
import TitleCard from "../components/TitleCard";
import { addToLibrary, fetchMoodRecommendations, fetchTitles, searchTitles } from "../services/api";

const GENRE_SUGGESTIONS = ["Sci-Fi", "Action", "Drama", "Thriller", "Adventure", "Mystery", "Fantasy", "Comedy"];

async function fetchWithRetry(request) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
    try {
      const result = await request();
      if (result.source_status !== "error" || attempt === 2) return result;
    } catch {
      if (attempt === 2) return { items: [], total_pages: 1, source_status: "error" };
    }
  }
  return { items: [], total_pages: 1, source_status: "error" };
}

const MEDIA_TABS = [
  { id: "all", label: "All Titles", icon: Compass },
  { id: "movie", label: "Movies", icon: Film },
  { id: "series", label: "TV Series", icon: Tv },
];

export default function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [debouncedQuery, setDebouncedQuery] = useState(searchParams.get("q") || "");
  const [mediaType, setMediaType] = useState(searchParams.get("media") || "all");
  const [genre, setGenre] = useState(searchParams.get("genre") || "");
  const [year, setYear] = useState("");
  const [minRating, setMinRating] = useState("");
  const [sortBy, setSortBy] = useState("popular");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [totalPages, setTotalPages] = useState(1);
  const [sourceStatus, setSourceStatus] = useState("ok");
  const [loading, setLoading] = useState(true);
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [retryKey, setRetryKey] = useState(0);
  const [moodPrompt, setMoodPrompt] = useState("");
  const [moodResults, setMoodResults] = useState([]);
  const [moodStrategy, setMoodStrategy] = useState("");
  const [moodLoading, setMoodLoading] = useState(false);
  const [moodError, setMoodError] = useState("");

  const spotlight = items.length ? items[spotlightIndex % items.length] : null;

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

    fetchWithRetry(() => debouncedQuery
      ? searchTitles(debouncedQuery, mediaType, page)
      : fetchTitles({
          media_type: mediaType,
          genre: genre || undefined,
          year: year || undefined,
          min_rating: minRating ? Number(minRating) : undefined,
          sort_by: sortBy,
          page,
        }))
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
  }, [debouncedQuery, mediaType, genre, year, minRating, sortBy, page, retryKey]);

  useEffect(() => {
    setSpotlightIndex(0);
  }, [debouncedQuery, mediaType, genre, year, minRating, sortBy, page]);

  const handleMediaChange = (nextMedia) => {
    setMediaType(nextMedia);
    setPage(1);
    const nextParams = new URLSearchParams(searchParams);
    if (nextMedia === "all") nextParams.delete("media");
    else nextParams.set("media", nextMedia);
    setSearchParams(nextParams, { replace: true });
  };

  const handleMoodSubmit = async (event) => {
    event.preventDefault();
    if (moodPrompt.trim().length < 3) {
      setMoodError("Describe your mood in at least 3 characters.");
      return;
    }
    setMoodLoading(true);
    setMoodError("");
    try {
      const result = await fetchMoodRecommendations(moodPrompt.trim(), mediaType);
      setMoodResults(result.items || []);
      setMoodStrategy(result.strategy || "");
      if (!result.items?.length) setMoodError("No matching movies or series are in the catalogue yet.");
    } catch (err) {
      setMoodError(err.response?.data?.detail || "Could not get mood picks. Please try again.");
      setMoodResults([]);
    } finally {
      setMoodLoading(false);
    }
  };

  const handleSurpriseMe = () => {
    if (items.length < 2) {
      showToast("Browse a few more titles to get a fresh pick.", "error");
      return;
    }
    const choices = items.map((_, index) => index).filter((index) => index !== spotlightIndex);
    setSpotlightIndex(choices[Math.floor(Math.random() * choices.length)]);
  };

  const handleSaveSpotlight = async () => {
    if (!user) {
      showToast("Sign in to add a pick to your library.", "error");
      return;
    }
    if (!spotlight) return;
    try {
      await addToLibrary(spotlight.id, "Want to Watch");
      showToast(`Added “${spotlight.title}” to your library.`);
    } catch (err) {
      showToast(err.response?.data?.detail || "Could not save this title.", "error");
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Explore</h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Discover movies and series picked for your taste.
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

      {!loading && !debouncedQuery && spotlight && (
        <section aria-label="Featured suggestion" className="relative isolate overflow-hidden rounded-[1.75rem] border border-white/10 bg-[#14141B]">
          {spotlight.backdrop_url && (
            <img src={spotlight.backdrop_url} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover opacity-45" />
          )}
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#84131d] via-[#84131d]/90 to-[#111014]/55" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#111014]/70 via-transparent to-transparent" />
          <div className="grid min-h-[360px] gap-8 p-6 sm:p-9 lg:grid-cols-[1fr_auto] lg:items-end lg:p-12">
            <div className="max-w-2xl space-y-5">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#f3eee8]">
                <Sparkles className="h-4 w-4" /> A suggestion for your next watch
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full bg-black/30 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white">{spotlight.media_type === "series" ? "Series" : "Film"}</span>
                {spotlight.genres?.slice(0, 2).map((tag) => <span key={tag} className="rounded-full border border-white/20 bg-black/20 px-3 py-1 text-xs text-white">{tag}</span>)}
              </div>
              <h2 className="max-w-2xl text-5xl font-black uppercase leading-[0.9] text-white sm:text-6xl">{spotlight.title}</h2>
              <p className="max-w-xl text-sm leading-6 text-white/80 sm:text-base">
                {spotlight.description?.slice(0, 190) || "A handpicked story to add to your next movie night."}{spotlight.description?.length > 190 ? "…" : ""}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link to={`/title/${spotlight.id}`} className="inline-flex items-center gap-2 rounded-full bg-[#8B5CF6] px-5 py-3 text-sm font-bold text-white transition hover:brightness-110">
                  Explore this pick <ArrowRight className="h-4 w-4" />
                </Link>
                <button type="button" onClick={handleSaveSpotlight} className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/30 px-5 py-3 text-sm font-semibold text-white transition hover:bg-black/50">
                  <BookmarkPlus className="h-4 w-4" /> Add to library
                </button>
                <button type="button" onClick={handleSurpriseMe} className="rounded-full px-4 py-3 text-sm font-semibold text-white/85 transition hover:text-white" aria-label="Pick another suggestion">
                  Surprise me ↻
                </button>
              </div>
              {spotlight.metadata_rating != null && <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/80"><Star className="h-3.5 w-3.5 fill-[#38BDF8] text-[#38BDF8]" />{Number(spotlight.metadata_rating).toFixed(1)} / 10</div>}
            </div>
            <div className="flex items-center justify-between gap-4 lg:justify-end">
              <button type="button" disabled={items.length < 2} onClick={() => setSpotlightIndex((index) => (index - 1 + items.length) % items.length)} className="grid h-11 w-11 place-items-center rounded-full border border-white/20 bg-black/30 text-white transition hover:bg-black/60 disabled:opacity-40" aria-label="Previous suggestion"><ChevronLeft className="h-5 w-5" /></button>
              <span className="min-w-16 text-center text-xs font-bold tracking-widest text-white">{String(spotlightIndex + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}</span>
              <button type="button" disabled={items.length < 2} onClick={() => setSpotlightIndex((index) => (index + 1) % items.length)} className="grid h-11 w-11 place-items-center rounded-full border border-white/20 bg-black/30 text-white transition hover:bg-black/60 disabled:opacity-40" aria-label="Next suggestion"><ChevronRight className="h-5 w-5" /></button>
            </div>
          </div>
        </section>
      )}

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

      <div className="flex flex-wrap items-center gap-2" aria-label="Quick genre suggestions">
        <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">Pick a mood</span>
        {GENRE_SUGGESTIONS.map((item) => (
          <button key={item} type="button" onClick={() => { setGenre(genre === item ? "" : item); setPage(1); }} aria-pressed={genre === item} className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${genre === item ? "border-[#8B5CF6] bg-[#8B5CF6] text-white" : "border-white/10 bg-[#14141B] text-[#A1A1AA] hover:border-white/25 hover:text-white"}`}>{item}</button>
        ))}
      </div>

      <section className="rounded-2xl border border-[#8B5CF6]/30 bg-gradient-to-br from-[#20172f] to-[#14141B] p-5 sm:p-6" aria-labelledby="mood-title">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#C4B5FD]"><Sparkles className="h-4 w-4" /> ReelQuest AI</div>
            <h2 id="mood-title" className="mt-2 text-xl font-bold text-white">What are you in the mood for?</h2>
            <p className="mt-1 text-sm text-[#A1A1AA]">Describe a vibe, and get picks from the movie and series catalogue.</p>
          </div>
          <span className="text-xs text-[#A1A1AA]">Local Ollama is optional · no per-request API charge</span>
        </div>
        <form onSubmit={handleMoodSubmit} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input value={moodPrompt} onChange={(event) => setMoodPrompt(event.target.value)} maxLength={240} minLength={3} placeholder="e.g. A clever mystery with a cozy, rainy-night feel" aria-label="Describe what you are in the mood for" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0B0B0F] px-4 py-3 text-sm text-white placeholder-[#85858F] outline-none focus:border-[#8B5CF6]" />
          <button type="submit" disabled={moodLoading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#8B5CF6] px-5 py-3 text-sm font-bold text-white transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60"><Sparkles className="h-4 w-4" />{moodLoading ? "Finding picks…" : "Find my next watch"}</button>
        </form>
        {moodError && <p role="status" className="mt-3 text-sm text-rose-300">{moodError}</p>}
        {moodResults.length > 0 && (
          <div className="mt-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-white">Your mood picks</h3><span className="text-xs text-[#A1A1AA]">{moodStrategy === "ollama_mood_match" ? "Matched by local Ollama" : "ReelQuest catalogue picks"}</span></div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {moodResults.map(({ title, explanation }) => <div key={title.id}><TitleCard item={title} /><p className="mt-2 line-clamp-2 text-xs leading-5 text-[#A1A1AA]">{explanation}</p></div>)}
            </div>
          </div>
        )}
      </section>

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
            {sourceStatus === "error"
              ? "The catalog took too long to respond. Try again in a moment."
              : sourceStatus.includes("key_missing")
              ? "Configure TMDB_API_KEY in backend/.env to fetch live movies and series."
              : "Try adjusting your search query or filter criteria."}
          </p>
          {sourceStatus === "error" && (
            <button type="button" onClick={() => setRetryKey((key) => key + 1)} className="mt-4 rounded-full bg-[#8B5CF6] px-5 py-2 text-sm font-semibold text-white transition hover:brightness-110">
              Try again
            </button>
          )}
        </div>
      )}
    </div>
  );
}
