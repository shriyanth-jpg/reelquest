import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowLeft, ArrowRight, BookmarkPlus, Compass, Film, Library, Sparkles, Star, Tv } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import SkeletonCard from "../components/SkeletonCard";
import TitleCard from "../components/TitleCard";
import { addToLibrary, fetchForYouRecommendations, fetchTrendingMovies, fetchTrendingSeries } from "../services/api";

const GENRES = [
  "Sci-Fi",
  "Action",
  "Drama",
  "Thriller",
  "Adventure",
  "Mystery",
  "Fantasy",
  "Comedy",
  "Indie",
];

async function fetchWithRetry(request, fallback) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
    try {
      const result = await request();
      if (result.source_status !== "error" || attempt === 2) return result;
    } catch {
      if (attempt === 2) return fallback;
    }
  }
  return fallback;
}

function MediaRow({ title, icon: Icon, items, loading, sourceStatus, missingKeyMessage, exploreLink, onRetry }) {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Icon className="h-5 w-5 text-[#8B5CF6]" />
          <h2 className="text-xl font-bold text-white">{title}</h2>
        </div>
        <Link to={exploreLink} className="inline-flex items-center gap-1 text-xs font-medium text-[#38BDF8] hover:underline">
          See more <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, idx) => (
            <SkeletonCard key={idx} />
          ))}
        </div>
      ) : items.length > 0 ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {items.slice(0, 10).map((item) => (
            <TitleCard key={`${item.media_type}-${item.id}`} item={item} />
          ))}
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-2xl border border-dashed border-white/15 bg-[#14141B]/60 p-6 text-sm text-[#A1A1AA]">
          <AlertCircle className="h-5 w-5 shrink-0 text-[#38BDF8]" />
          <div>
            <span>{sourceStatus === "error" ? "The catalog took too long to respond." : missingKeyMessage}</span>
            {sourceStatus === "error" && (
              <button type="button" onClick={onRetry} className="ml-2 font-semibold text-[#38BDF8] hover:underline">
                Try again
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default function HomePage({ apiStatus }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [movies, setMovies] = useState([]);
  const [series, setSeries] = useState([]);
  const [recommended, setRecommended] = useState([]);
  const [recStrategy, setRecStrategy] = useState("");
  const [loading, setLoading] = useState(true);
  const [statuses, setStatuses] = useState({});
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [feedReloadKey, setFeedReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetchWithRetry(() => fetchTrendingMovies(1), { items: [], source_status: "error" }),
      fetchWithRetry(() => fetchTrendingSeries(1), { items: [], source_status: "error" }),
      fetchWithRetry(() => fetchForYouRecommendations(10), { items: [], strategy: "" }),
    ]).then(([mRes, sRes, recRes]) => {
      if (!active) return;
      setMovies(mRes.items || []);
      setSeries(sRes.items || []);
      setRecommended(recRes.items || []);
      setRecStrategy(recRes.strategy || "");
      setStatuses({
        movies: mRes.source_status,
        series: sRes.source_status,
      });
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [feedReloadKey]);

  const retryFeeds = () => setFeedReloadKey((key) => key + 1);

  const suggestionPool = [...recommended.map((rec) => rec.title), ...movies, ...series].filter(
    (item, index, all) => item && all.findIndex((candidate) => candidate.id === item.id) === index
  );
  const featured = suggestionPool.length ? suggestionPool[spotlightIndex % suggestionPool.length] : null;

  const changeSpotlight = (direction) => {
    if (suggestionPool.length < 2) return;
    setSpotlightIndex((index) => (index + direction + suggestionPool.length) % suggestionPool.length);
  };

  const surpriseSpotlight = () => {
    if (suggestionPool.length < 2) return;
    const choices = suggestionPool.map((_, index) => index).filter((index) => index !== spotlightIndex);
    setSpotlightIndex(choices[Math.floor(Math.random() * choices.length)]);
  };

  const saveFeatured = async () => {
    if (!user) {
      showToast("Sign in to add a pick to your library.", "error");
      return;
    }
    if (!featured) return;
    try {
      await addToLibrary(featured.id, "Want to Watch");
      showToast(`Added “${featured.title}” to your library.`);
    } catch (err) {
      showToast(err.response?.data?.detail || "Could not save this title.", "error");
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-16 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <section aria-label="Cinematic suggestions" className="relative isolate overflow-hidden rounded-[2rem] border border-white/10 bg-[#14141B]">
        {featured?.backdrop_url && (
          <div className="absolute inset-0 -z-20">
            <img src={featured.backdrop_url} alt="" className="h-full w-full object-cover opacity-50 saturate-75" />
          </div>
        )}
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#84131d] via-[#84131d]/90 to-[#111014]/35" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#111014]/75 via-transparent to-transparent" />
        <div className="grid min-h-[530px] gap-8 p-6 sm:p-9 lg:grid-cols-[1fr_auto] lg:items-end lg:p-12">
          <div className="relative z-10 max-w-3xl space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#f3eee8]">
              <Sparkles className="h-4 w-4" /> YOUR NEXT FAVORITE STARTS HERE
            </div>
            {featured ? (
              <>
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full bg-black/30 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white">{featured.media_type === "series" ? "TV Series" : "Film"}</span>
                  {featured.genres?.slice(0, 2).map((genre) => <span key={genre} className="rounded-full border border-white/20 bg-black/20 px-3 py-1 text-xs text-white">{genre}</span>)}
                  {featured.metadata_rating != null && <span className="inline-flex items-center gap-1 rounded-full bg-black/30 px-3 py-1 text-xs font-semibold text-white"><Star className="h-3 w-3 fill-[#38BDF8] text-[#38BDF8]" />{Number(featured.metadata_rating).toFixed(1)}</span>}
                </div>
                <h1 className="max-w-3xl text-5xl font-black uppercase leading-[0.9] text-white sm:text-6xl lg:text-7xl">{featured.title}</h1>
                <p className="max-w-2xl text-sm leading-6 text-white/85 sm:text-base">
                  {featured.description?.slice(0, 190) || "A handpicked story to add to your next movie night."}{featured.description?.length > 190 ? "…" : ""}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link to={`/title/${featured.id}`} className="inline-flex items-center gap-2 rounded-full bg-[#8B5CF6] px-5 py-3 text-sm font-bold text-white transition hover:brightness-110">
                    Explore this pick <ArrowRight className="h-4 w-4" />
                  </Link>
                  <button type="button" onClick={saveFeatured} className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/30 px-5 py-3 text-sm font-semibold text-white transition hover:bg-black/50">
                    <BookmarkPlus className="h-4 w-4" /> Add to library
                  </button>
                  <button type="button" onClick={surpriseSpotlight} disabled={suggestionPool.length < 2} className="rounded-full px-4 py-3 text-sm font-semibold text-white/90 transition hover:text-white disabled:opacity-50">Surprise me ↻</button>
                </div>
              </>
            ) : (
              <>
                <h1 className="max-w-xl text-6xl font-black uppercase leading-[0.84] text-white sm:text-7xl lg:text-8xl">THE REEL PICK</h1>
                <p className="max-w-lg text-base leading-7 text-white/80 sm:text-lg">Movies, series and original voices for people who love pop culture.</p>
                <Link to="/explore" className="inline-flex items-center gap-2 rounded-full bg-[#8B5CF6] px-6 py-3 text-sm font-semibold text-white transition hover:brightness-110">Explore the collection <ArrowRight className="h-4 w-4" /></Link>
              </>
            )}
            <div className="flex items-center gap-2 pt-1 text-xs text-white/75">
              <span className={`h-1.5 w-1.5 rounded-full ${apiStatus?.connected ? "bg-emerald-400" : "bg-amber-400"}`} />
              <span>{apiStatus?.connected ? "Your discovery space is ready" : "Connecting to your discovery space"}</span>
            </div>
          </div>
          {featured && <div className="relative z-10 flex items-center justify-between gap-3 lg:justify-end">
            <button type="button" onClick={() => changeSpotlight(-1)} disabled={suggestionPool.length < 2} aria-label="Previous suggestion" className="grid h-11 w-11 place-items-center rounded-full border border-white/20 bg-black/30 text-white transition hover:bg-black/60 disabled:opacity-50"><ArrowLeft className="h-5 w-5" /></button>
            <span className="min-w-16 text-center text-xs font-bold tracking-widest text-white">{String((spotlightIndex % suggestionPool.length) + 1).padStart(2, "0")} / {String(suggestionPool.length).padStart(2, "0")}</span>
            <button type="button" onClick={() => changeSpotlight(1)} disabled={suggestionPool.length < 2} aria-label="Next suggestion" className="grid h-11 w-11 place-items-center rounded-full border border-white/20 bg-black/30 text-white transition hover:bg-black/60 disabled:opacity-50"><ArrowRight className="h-5 w-5" /></button>
          </div>}
        </div>
        {suggestionPool.length > 1 && <div className="relative z-10 grid grid-cols-2 gap-2 border-t border-white/10 bg-black/20 p-4 sm:grid-cols-4 sm:gap-3 sm:px-8 sm:py-5">
          {suggestionPool.slice(0, 4).map((item, index) => <button key={`${item.media_type}-${item.id}`} type="button" onClick={() => setSpotlightIndex(index)} aria-label={`Show ${item.title}`} aria-pressed={index === spotlightIndex} className={`group flex min-w-0 items-center gap-3 rounded-xl border p-2 text-left transition ${index === spotlightIndex ? "border-[#8B5CF6] bg-white/10" : "border-white/10 bg-black/20 hover:border-white/30"}`}>
            <span className="h-14 w-11 shrink-0 overflow-hidden rounded-md bg-[#14141B]">{item.poster_url && <img src={item.poster_url} alt="" className="h-full w-full object-cover" />}</span>
            <span className="min-w-0"><span className="block truncate text-[10px] uppercase tracking-wide text-white/65">{item.media_type === "series" ? "Series" : "Film"}</span><span className="block truncate text-xs font-bold text-white">{item.title}</span></span>
          </button>)}
        </div>}
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-white">Browse by Genre</h2>
          <Link to="/explore" className="text-xs font-medium text-[#38BDF8] hover:underline">
            View all filters
          </Link>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {GENRES.map((genre) => (
            <Link
              key={genre}
              to={`/explore?genre=${encodeURIComponent(genre)}`}
              className="rounded-full border border-white/10 bg-[#14141B] px-4 py-2 text-xs font-medium text-[#A1A1AA] transition hover:border-[#8B5CF6]/60 hover:text-white"
            >
              {genre}
            </Link>
          ))}
        </div>
      </section>

      <MediaRow
        title="Trending Movies"
        icon={Film}
        items={movies}
        loading={loading}
        sourceStatus={statuses.movies}
        onRetry={retryFeeds}
        exploreLink="/explore?media=movie"
        missingKeyMessage={
          statuses.movies === "tmdb_key_missing"
            ? "Add TMDB_API_KEY in backend/.env to load live trending movies."
            : "No trending movies available right now."
        }
      />

      <MediaRow
        title="Popular TV Series"
        icon={Tv}
        items={series}
        loading={loading}
        sourceStatus={statuses.series}
        onRetry={retryFeeds}
        exploreLink="/explore?media=series"
        missingKeyMessage={
          statuses.series === "tmdb_key_missing"
            ? "Add TMDB_API_KEY in backend/.env to load live popular TV series."
            : "No popular TV series available right now."
        }
      />

      {recommended.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-5 w-5 text-[#38BDF8]" />
              <h2 className="text-xl font-bold text-white">Recommended For You</h2>
            </div>
            {recStrategy && (
              <span className="rounded-full border border-white/10 bg-[#14141B] px-3 py-1 text-[11px] text-[#A1A1AA]">
                Engine: {recStrategy.replaceAll("_", " ")}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {recommended.slice(0, 10).map((rec) => (
              <div key={`rec-${rec.title.id}`} className="space-y-1.5">
                <TitleCard item={rec.title} />
                <p className="line-clamp-2 px-1 text-[11px] text-[#38BDF8]">{rec.explanation}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
