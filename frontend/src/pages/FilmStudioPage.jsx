import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Clapperboard, Star, Sparkles } from "lucide-react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

export default function FilmStudioPage() {
  const { user } = useAuth();
  const [films, setFilms] = useState([]);
  const [sort, setSort] = useState("for_you");
  const [error, setError] = useState("");
  const [form, setForm] = useState({ title:"", logline:"", synopsis:"", video_url:"", genre:"Drama" });
  const [videoFile, setVideoFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [rating, setRating] = useState({});
  const [critique, setCritique] = useState({});
  async function load() { try { const r = await api.get("/films", { params:{sort} }); setFilms(r.data.items || []); } catch { setError("Could not load community films."); } }
  useEffect(() => { load(); }, [sort]);
  async function publish(e) {
    e.preventDefault();
    setUploading(true);
    setError("");
    try {
      let videoUrl = form.video_url;
      if (videoFile) {
        const { data: upload } = await api.post("/films/upload-url", {
          filename: videoFile.name,
          content_type: videoFile.type,
          size: videoFile.size,
        });
        const response = await fetch(upload.upload_url, {
          method: "PUT",
          headers: { "Content-Type": videoFile.type, "x-upsert": "false" },
          body: videoFile,
        });
        if (!response.ok) throw new Error("Storage upload failed. Check that your Supabase bucket allows video uploads.");
        videoUrl = upload.public_url;
      }
      await api.post("/films", { ...form, video_url: videoUrl });
      setForm({ title:"", logline:"", synopsis:"", video_url:"", genre:"Drama" });
      setVideoFile(null);
      e.target.reset();
      await load();
    } catch (e) {
      setError(e.response?.data?.detail || e.message || "Please sign in and check the film details.");
    } finally { setUploading(false); }
  }
  async function review(id) { try { await api.post("/films/" + id + "/critiques", {rating:Number(rating[id] || 8), critique:critique[id] || ""}); setCritique({...critique,[id]:""}); await load(); } catch (e) { setError(e.response?.data?.detail || "Critique must be at least 20 characters."); } }
  return <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
    <header className="rounded-[2rem] border border-violet-400/20 bg-gradient-to-br from-violet-950 via-[#14141B] to-slate-950 p-8 sm:p-12">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-violet-300"><Sparkles size={16}/> Reelquest Creator Network</p>
      <h1 className="mt-4 text-4xl font-semibold sm:text-6xl">Make a film.<br/>Find your people.</h1>
      <p className="mt-4 max-w-2xl text-slate-300">Share your work, get thoughtful feedback, and discover independent voices.</p>
      <p className="mt-5 text-sm text-slate-300">{films.length} films · {new Set(films.map(f=>f.creator_id)).size} creators · {films.reduce((n,f)=>n+f.critique_count,0)} critiques</p>
    </header>
    {error && <p role="alert" className="rounded-xl bg-red-500/10 p-4 text-sm text-red-200">{error}</p>}
    <div className="grid gap-8 lg:grid-cols-[350px_1fr]">
      <aside className="h-fit rounded-3xl border border-white/10 bg-[#14141B] p-6"><h2 className="mb-4 flex items-center gap-2 font-semibold"><Clapperboard className="text-violet-300"/> Submit a short</h2>
        {user ? <form onSubmit={publish} className="space-y-3">
          <input required minLength="2" maxLength="160" placeholder="Film title" value={form.title} onChange={e=>setForm({...form,title:e.target.value})} className="field"/>
          <input required minLength="8" maxLength="240" placeholder="One-line hook" value={form.logline} onChange={e=>setForm({...form,logline:e.target.value})} className="field"/>
          <textarea required minLength="20" maxLength="4000" rows="4" placeholder="Synopsis" value={form.synopsis} onChange={e=>setForm({...form,synopsis:e.target.value})} className="field"/>
          <div className="space-y-2 rounded-xl border border-white/10 p-3">
            <label className="block text-xs font-semibold text-slate-300" htmlFor="film-video-file">Upload a video file (up to 50 MB)</label>
            <input id="film-video-file" type="file" accept="video/mp4,video/webm,video/quicktime,video/x-matroska" onChange={e=>setVideoFile(e.target.files?.[0] || null)} className="field"/>
            {videoFile && <p className="text-xs text-slate-400">{videoFile.name} · {(videoFile.size / (1024 * 1024)).toFixed(1)} MB</p>}
            <p className="text-xs text-slate-500">MP4, WebM, MOV, or MKV. Storage uploads go directly to your Supabase bucket.</p>
          </div>
          <div className="text-center text-xs text-slate-500">or share a hosted film</div>
          <input type="url" placeholder="YouTube or Vimeo link" value={form.video_url} onChange={e=>setForm({...form,video_url:e.target.value})} className="field" disabled={Boolean(videoFile)}/>
          <select value={form.genre} onChange={e=>setForm({...form,genre:e.target.value})} className="field">{["Drama","Comedy","Documentary","Animation","Thriller","Sci-Fi","Experimental"].map(g=><option key={g}>{g}</option>)}</select>
          <button disabled={uploading || (!videoFile && !form.video_url)} className="w-full rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold disabled:opacity-50">{uploading ? "Uploading and publishing…" : "Publish film"}</button>
        </form> : <p className="text-sm text-slate-400">Sign in to publish and critique. <Link className="text-violet-300" to="/login">Sign in</Link></p>}
      </aside>
      <section className="space-y-5">
        <div className="flex items-end justify-between"><div><p className="text-xs uppercase tracking-[.2em] text-violet-300">The screening room</p><h2 className="mt-1 text-2xl font-semibold">Community films</h2></div><select value={sort} onChange={e=>setSort(e.target.value)} className="field w-auto"><option value="for_you">Recommended</option><option value="newest">Newest</option><option value="top_rated">Top rated</option></select></div>
        {films.length===0 ? <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-slate-400"><Clapperboard className="mx-auto mb-3"/>Be the first to publish a short.</div> : films.map(f=><article key={f.id} className="overflow-hidden rounded-3xl border border-white/10 bg-[#14141B]">
          <div className="aspect-video bg-black">{f.video_url.includes("/storage/v1/object/public/") ? <video className="h-full w-full" src={f.video_url} title={f.title} controls preload="metadata"/> : <iframe className="h-full w-full" src={f.video_url} title={f.title} allowFullScreen loading="lazy"/>}</div>
          <div className="space-y-4 p-5 sm:p-7"><div className="flex justify-between gap-4"><div><span className="rounded-full bg-violet-500/15 px-3 py-1 text-xs text-violet-200">{f.genre}</span><p className="mt-3 text-xs text-slate-400">by {f.creator_username}</p><h3 className="mt-1 text-2xl font-semibold">{f.title}</h3><p className="mt-1 text-slate-300">{f.logline}</p></div><div className="text-right"><p className="flex items-center justify-end gap-1 text-xl font-bold">{f.average_rating ?? "—"}<Star size={16} className="fill-amber-400 text-amber-400"/></p><p className="text-xs text-slate-400">{f.critique_count} critiques</p></div></div>
            <p className="text-sm leading-6 text-slate-400">{f.synopsis}</p>
            {f.critiques?.length>0 && <div className="space-y-2 border-t border-white/10 pt-4"><h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Critics’ notes</h4>{f.critiques.slice(0,3).map(c=><div key={c.id} className="rounded-xl bg-[#0B0B0F] p-3"><div className="flex justify-between text-xs text-slate-400"><span>{c.username}</span><span>{c.rating}/10</span></div><p className="mt-1 text-sm text-slate-300">{c.critique}</p></div>)}</div>}
            <p className="flex items-center gap-2 rounded-xl bg-violet-500/5 p-3 text-xs text-violet-200"><Sparkles size={15}/>{f.ranking_explanation}</p>
            {user && user.id!==f.creator_id && <div className="grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-[90px_1fr_auto]"><select aria-label="Rating" value={rating[f.id]||8} onChange={e=>setRating({...rating,[f.id]:e.target.value})} className="field">{Array.from({length:10},(_,i)=><option key={i+1} value={i+1}>{i+1}/10</option>)}</select><textarea placeholder="Thoughtful critique (20+ characters)" value={critique[f.id]||""} onChange={e=>setCritique({...critique,[f.id]:e.target.value})} className="field"/><button onClick={()=>review(f.id)} className="rounded-xl border border-violet-400/40 px-4 text-sm text-violet-200">Rate & critique</button></div>}
          </div></article>)}
      </section>
    </div>
    <style>{".field{width:100%;border:1px solid rgba(255,255,255,.1);border-radius:.75rem;background:#0B0B0F;padding:.7rem .8rem;color:#fff;font-size:.875rem;outline:none}.field:focus{border-color:#8B5CF6}.field option{background:#14141B}"}</style>
  </div>;
}
