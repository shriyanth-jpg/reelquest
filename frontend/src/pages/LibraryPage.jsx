import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Film, Gamepad2, Library, Trash2, Tv } from "lucide-react";
import { useToast } from "../context/ToastContext";
import { fetchLibrary, removeFromLibrary, updateLibraryEntry } from "../services/api";

const STATUS_MAP = {
  movie: ["Want to Watch", "Currently Watching", "Watched"],
  series: ["Want to Watch", "Currently Watching", "Completed", "Dropped"],
  game: ["Want to Play", "Currently Playing", "Completed", "Abandoned"],
};

export default function LibraryPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState("movie");
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchLibrary()
      .then((data) => setEntries(data || []))
      .catch(() => showToast("Could not load your library.", "error"))
      .finally(() => setLoading(false));
  }, [showToast]);

  const handleStatusChange = async (entryId, nextStatus) => {
    try {
      const updated = await updateLibraryEntry(entryId, nextStatus);
      setEntries((prev) => prev.map((e) => (e.id === entryId ? updated : e)));
      showToast(`Moved to "${nextStatus}"`);
    } catch {
      showToast("Failed to update status.", "error");
    }
  };

  const handleRemove = async (entryId) => {
    try {
      await removeFromLibrary(entryId);
      setEntries((prev) => prev.filter((e) => e.id !== entryId));
      showToast("Removed from library.");
    } catch {
      showToast("Failed to remove title.", "error");
    }
  };

  const tabEntries = entries.filter((e) => e.title.media_type === tab);
  const statuses = STATUS_MAP[tab];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-white">My Library</h1>
        <p className="mt-1 text-sm text-[#A1A1AA]">
          Organize your movie watchlist, TV series tracker, and video game backlog.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("movie")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
            tab === "movie" ? "bg-[#8B5CF6] text-white" : "border border-white/10 bg-[#14141B] text-[#A1A1AA]"
          }`}
        >
          <Film className="h-4 w-4" /> Movies
        </button>
        <button
          type="button"
          onClick={() => setTab("series")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
            tab === "series" ? "bg-[#8B5CF6] text-white" : "border border-white/10 bg-[#14141B] text-[#A1A1AA]"
          }`}
        >
          <Tv className="h-4 w-4" /> TV Series
        </button>
        <button
          type="button"
          onClick={() => setTab("game")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
            tab === "game" ? "bg-[#8B5CF6] text-white" : "border border-white/10 bg-[#14141B] text-[#A1A1AA]"
          }`}
        >
          <Gamepad2 className="h-4 w-4" /> Games
        </button>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {statuses.map((st) => (
            <div key={st} className="h-48 animate-pulse rounded-2xl bg-[#14141B]" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {statuses.map((status) => {
            const items = tabEntries.filter((e) => e.status === status);
            return (
              <div key={status} className="rounded-2xl border border-white/10 bg-[#14141B] p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-white">{status}</h2>
                  <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-xs text-[#A1A1AA]">
                    {items.length}
                  </span>
                </div>

                {items.length > 0 ? (
                  <div className="space-y-3">
                    {items.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-xl border border-white/10 bg-[#0B0B0F] p-3 space-y-2.5"
                      >
                        <div className="flex items-start gap-3">
                          {entry.title.poster_url ? (
                            <img
                              src={entry.title.poster_url}
                              alt={entry.title.title}
                              className="h-14 w-10 rounded object-cover"
                            />
                          ) : (
                            <div className="h-14 w-10 rounded bg-white/5" />
                          )}
                          <div className="min-w-0 flex-1">
                            <Link
                              to={`/title/${entry.title.id}`}
                              className="line-clamp-2 text-xs font-semibold text-white hover:text-[#8B5CF6]"
                            >
                              {entry.title.title}
                            </Link>
                            <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
                              {entry.title.release_year || "TBA"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            value={entry.status}
                            onChange={(e) => handleStatusChange(entry.id, e.target.value)}
                            aria-label={`Change status for ${entry.title.title}`}
                            className="flex-1 rounded-lg border border-white/10 bg-[#14141B] px-2 py-1 text-[11px] text-white outline-none focus:border-[#8B5CF6]"
                          >
                            {statuses.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => handleRemove(entry.id)}
                            title="Remove from library"
                            className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-red-500/10 hover:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <Library className="h-6 w-6 text-[#A1A1AA]/60" />
                    <p className="mt-2 text-xs text-[#A1A1AA]">No titles yet</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
