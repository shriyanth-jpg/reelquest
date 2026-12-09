import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Film, Library, Plus, Trash2, Tv } from "lucide-react";
import { useToast } from "../context/ToastContext";
import { useAuth } from "../context/AuthContext";
import { createCommunitySeries, deleteCommunitySeries, fetchCommunitySeries, fetchLibrary, removeFromLibrary, updateLibraryEntry } from "../services/api";

const STATUS_MAP = {
  movie: ["Want to Watch", "Currently Watching", "Watched"],
  series: ["Want to Watch", "Currently Watching", "Completed", "Dropped"],
};

export default function LibraryPage() {
  const { showToast } = useToast();
  const { user } = useAuth();
  const [tab, setTab] = useState("movie");
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [community, setCommunity] = useState([]);
  const [communityTab, setCommunityTab] = useState(false);
  const [form, setForm] = useState({ title: "", logline: "", synopsis: "", genre: "Drama", poster_url: "" });
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchLibrary(), fetchCommunitySeries()])
      .then(([data, series]) => { setEntries(data || []); setCommunity(series || []); })
      .catch(() => showToast("Could not load your library or community series.", "error"))
      .finally(() => setLoading(false));
  }, [showToast]);

  const handlePublish = async (event) => {
    event.preventDefault();
    setPublishing(true);
    try {
      const created = await createCommunitySeries({ ...form, poster_url: form.poster_url || null });
      setCommunity((prev) => [created, ...prev]);
      setForm({ title: "", logline: "", synopsis: "", genre: "Drama", poster_url: "" });
      showToast("Your series pitch is now in the community library.");
    } catch (error) {
      showToast(error.response?.data?.detail || "Could not publish your series pitch.", "error");
    } finally { setPublishing(false); }
  };

  const handleDeletePitch = async (id) => {
    try { await deleteCommunitySeries(id); setCommunity((prev) => prev.filter((item) => item.id !== id)); showToast("Series pitch removed."); }
    catch { showToast("Could not remove this pitch.", "error"); }
  };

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
          Your watchlist and the community’s original series pitches, in one place.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setCommunityTab(false)} className={`rounded-xl px-4 py-2 text-sm font-semibold ${!communityTab ? "bg-[#8B5CF6] text-white" : "border border-white/10 bg-[#14141B] text-[#A1A1AA]"}`}><Library className="mr-2 inline h-4 w-4"/>My watchlist</button>
        <button type="button" onClick={() => setCommunityTab(true)} className={`rounded-xl px-4 py-2 text-sm font-semibold ${communityTab ? "bg-[#8B5CF6] text-white" : "border border-white/10 bg-[#14141B] text-[#A1A1AA]"}`}><Tv className="mr-2 inline h-4 w-4"/>Community series <span className="ml-1 opacity-70">{community.length}</span></button>
      </div>

      {communityTab ? (
        <section className="grid items-start gap-6 lg:grid-cols-[minmax(260px,360px)_1fr]">
          <form onSubmit={handlePublish} className="space-y-3 rounded-2xl border border-white/10 bg-[#14141B] p-5">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-[#8B5CF6]">Create something new</p>
            <h2 className="text-xl font-semibold text-white">Pitch an original series</h2>
            <input required minLength="2" maxLength="160" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Series title" className="w-full rounded-xl border border-white/10 bg-[#0B0B0F] px-3 py-2 text-sm" />
            <input required minLength="8" maxLength="240" value={form.logline} onChange={(e) => setForm({ ...form, logline: e.target.value })} placeholder="One-line hook" className="w-full rounded-xl border border-white/10 bg-[#0B0B0F] px-3 py-2 text-sm" />
            <textarea required minLength="20" maxLength="4000" rows="5" value={form.synopsis} onChange={(e) => setForm({ ...form, synopsis: e.target.value })} placeholder="Tell the community what makes it worth watching" className="w-full rounded-xl border border-white/10 bg-[#0B0B0F] px-3 py-2 text-sm" />
            <select value={form.genre} onChange={(e) => setForm({ ...form, genre: e.target.value })} className="w-full rounded-xl border border-white/10 bg-[#0B0B0F] px-3 py-2 text-sm">{["Drama", "Comedy", "Documentary", "Animation", "Thriller", "Sci-Fi", "Fantasy", "Experimental"].map((genre) => <option key={genre}>{genre}</option>)}</select>
            <input type="url" value={form.poster_url} onChange={(e) => setForm({ ...form, poster_url: e.target.value })} placeholder="Poster image URL (optional)" className="w-full rounded-xl border border-white/10 bg-[#0B0B0F] px-3 py-2 text-sm" />
            <button disabled={publishing} className="w-full rounded-xl bg-[#8B5CF6] px-4 py-3 text-sm font-bold text-white disabled:opacity-60"><Plus className="mr-2 inline h-4 w-4"/>{publishing ? "Publishing…" : "Publish series pitch"}</button>
          </form>
          <div className="space-y-4">
            <div><p className="text-xs font-bold uppercase tracking-[.2em] text-[#38BDF8]">From the community</p><h2 className="mt-1 text-2xl font-semibold text-white">Original series pitches</h2></div>
            {community.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{community.map((item) => <article key={item.id} className="overflow-hidden rounded-2xl border border-white/10 bg-[#14141B]">{item.poster_url ? <img src={item.poster_url} alt={`${item.title} poster`} className="h-52 w-full object-cover" loading="lazy"/> : <div className="flex h-36 items-end bg-gradient-to-br from-[#8B5CF6] via-[#b3202e] to-[#0B0B0F] p-4"><span className="font-display text-3xl font-black text-white">{item.title}</span></div>}<div className="space-y-3 p-4"><div className="flex items-center justify-between gap-2"><span className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-[#38BDF8]">{item.genre}</span>{item.creator_id === user?.id && <button type="button" onClick={() => handleDeletePitch(item.id)} aria-label={`Remove ${item.title}`} className="rounded-lg p-2 text-[#A1A1AA] hover:bg-red-500/10 hover:text-red-300"><Trash2 className="h-4 w-4"/></button>}</div><h3 className="text-xl font-bold text-white">{item.title}</h3><p className="text-sm font-semibold text-[#A1A1AA]">{item.logline}</p><p className="text-sm leading-6 text-[#A1A1AA]">{item.synopsis}</p><p className="border-t border-white/10 pt-3 text-xs text-[#A1A1AA]">Created by <span className="font-semibold text-white">{item.creator_username}</span></p></div></article>)}</div> : <div className="rounded-2xl border border-dashed border-white/15 bg-[#14141B] p-10 text-center text-[#A1A1AA]">The community library is ready for its first original series.</div>}
          </div>
        </section>
      ) : <>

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
      </>}
    </div>
  );
}
