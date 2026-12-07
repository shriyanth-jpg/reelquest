import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowRight, Compass, Film, Gamepad2, Library, Sparkles, Tv } from "lucide-react";
import SkeletonCard from "../components/SkeletonCard";
import TitleCard from "../components/TitleCard";
import { fetchForYouRecommendations, fetchTrendingGames, fetchTrendingMovies, fetchTrendingSeries } from "../services/api";

const GENRES = [
  "Sci-Fi",
  "Action",
  "Drama",
  "RPG",
  "Thriller",
  "Adventure",
  "Mystery",
  "Fantasy",
  "Comedy",
  "Indie",
];

function MediaRow({ title, icon: Icon, items, loading, missingKeyMessage, exploreLink }) {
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
          <span>{missingKeyMessage}</span>
        </div>
      )}
    </section>
  );
}

export default function HomePage({ apiStatus }) {
  const [movies, setMovies] = useState([]);
  const [series, setSeries] = useState([]);
  const [games, setGames] = useState([]);
  const [recommended, setRecommended] = useState([]);
  const [recStrategy, setRecStrategy] = useState("");
  const [loading, setLoading] = useState(true);
  const [statuses, setStatuses] = useState({});

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchTrendingMovies(1).catch(() => ({ items: [], source_status: "error" })),
      fetchTrendingSeries(1).catch(() => ({ items: [], source_status: "error" })),
      fetchTrendingGames(1).catch(() => ({ items: [], source_status: "error" })),
      fetchForYouRecommendations(10).catch(() => ({ items: [], strategy: "" })),
    ]).then(([mRes, sRes, gRes, recRes]) => {
      if (!active) return;
      setMovies(mRes.items || []);
      setSeries(sRes.items || []);
      setGames(gRes.items || []);
      setRecommended(recRes.items || []);
      setRecStrategy(recRes.strategy || "");
      setStatuses({
        movies: mRes.source_status,
        series: sRes.source_status,
        games: gRes.source_status,
      });
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const featured = movies[0] || games[0] || series[0] || null;

  return (
    <div className="mx-auto max-w-7xl space-y-16 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <section className="relative isolate grid min-h-[440px] overflow-hidden rounded-[2rem] border border-white/10 bg-[#14141B] p-7 sm:p-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:p-14">
        {featured?.backdrop_url && (
          <div className="absolute inset-0 -z-10 opacity-20">
            <img src={featured.backdrop_url} alt="" className="h-full w-full object-cover saturate-50" />
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-r from-white via-white/95 to-transparent" />
        <div className="relative z-10 max-w-2xl space-y-6">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#8B5CF6]">
            <Sparkles className="h-4 w-4" />
            <span>{featured ? `In the spotlight · ${featured.title}` : "The good stuff, all in one place"}</span>
          </div>

          <h1 className="max-w-xl text-5xl leading-[0.98] text-white sm:text-6xl lg:text-7xl">
            Find your next <span className="text-[#8B5CF6]">favourite</span> thing.
          </h1>

          <p className="max-w-lg text-base leading-7 text-[#A1A1AA] sm:text-lg">
            {featured?.description
              ? featured.description.slice(0, 180) + (featured.description.length > 180 ? "..." : "")
              : "A considered collection of films, series and games — picked for your taste, not the algorithm’s."}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {featured ? (
              <Link
                to={`/title/${featured.id}`}
                className="inline-flex items-center gap-2 rounded-full bg-[#8B5CF6] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#7C3AED]"
              >
                Meet the pick
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <Link
                to="/explore"
                className="inline-flex items-center gap-2 rounded-full bg-[#8B5CF6] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#7C3AED]"
              >
                Explore the collection
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
            <Link
              to="/library"
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#0B0B0F] px-6 py-3 text-sm font-semibold text-white transition hover:border-[#38BDF8]/60"
            >
              <Library className="h-4 w-4 text-[#8B5CF6]" />
              Your library
            </Link>
          </div>

          <div className="flex items-center gap-2 pt-2 text-xs text-[#A1A1AA]">
            <span className={`h-1.5 w-1.5 rounded-full ${apiStatus?.connected ? "bg-emerald-500" : "bg-amber-500"}`} />
            <span>
              {apiStatus?.connected ? "Your discovery space is ready" : "Connecting to your discovery space"}
            </span>
          </div>
        </div>

        <div className="relative hidden h-72 items-center justify-center lg:flex">
          <div className="absolute h-64 w-64 rounded-full border border-[#8B5CF6]/20" />
          <div className="absolute h-48 w-48 rounded-full border border-[#8B5CF6]/20" />
          <div className="absolute h-32 w-32 rounded-full bg-[#8B5CF6]/10 blur-2xl" />
          <div className="relative grid grid-cols-2 gap-3">
            <div className="flex h-32 w-32 -translate-y-5 flex-col justify-between rounded-2xl border border-white/15 bg-[#14141B]/90 p-4 shadow-xl">
              <Film className="h-5 w-5 text-[#8B5CF6]" />
              <span className="text-xs font-medium uppercase tracking-[0.16em] text-white">Films</span>
            </div>
            <div className="flex h-32 w-32 translate-y-6 flex-col justify-between rounded-2xl border border-white/15 bg-[#14141B]/90 p-4 shadow-xl">
              <Tv className="h-5 w-5 text-[#38BDF8]" />
              <span className="text-xs font-medium uppercase tracking-[0.16em] text-white">Series</span>
            </div>
            <div className="col-span-2 mx-auto flex h-24 w-40 -translate-y-2 flex-col justify-between rounded-2xl border border-white/15 bg-[#14141B]/90 p-4 shadow-xl">
              <Gamepad2 className="h-5 w-5 text-[#38BDF8]" />
              <span className="text-xs font-medium uppercase tracking-[0.16em] text-white">Games</span>
            </div>
          </div>
        </div>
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
        exploreLink="/explore?media=series"
        missingKeyMessage={
          statuses.series === "tmdb_key_missing"
            ? "Add TMDB_API_KEY in backend/.env to load live popular TV series."
            : "No popular TV series available right now."
        }
      />

      <MediaRow
        title="Popular Video Games"
        icon={Gamepad2}
        items={games}
        loading={loading}
        exploreLink="/explore?media=game"
        missingKeyMessage={
          statuses.games === "rawg_key_missing"
            ? "Add RAWG_API_KEY in backend/.env to load live popular video games."
            : "No popular games available right now."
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
