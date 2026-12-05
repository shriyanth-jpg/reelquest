import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Film, Gamepad2, MessageSquare, Star, Tv, User } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { fetchUserProfile, updateUserProfile } from "../services/api";

export default function ProfilePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  const [bio, setBio] = useState("");
  const [profileImage, setProfileImage] = useState("");
  const [genresText, setGenresText] = useState("");
  const [platformsText, setPlatformsText] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  useEffect(() => {
    if (!user?.username) return;
    setLoading(true);
    fetchUserProfile(user.username)
      .then((data) => {
        setProfile(data);
        setBio(data.bio || "");
        setProfileImage(data.profile_image || "");
        setGenresText((data.favourite_genres || []).join(", "));
        setPlatformsText((data.favourite_platforms || []).join(", "));
      })
      .finally(() => setLoading(false));
  }, [user?.username]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSavedMsg("");
    const updated = await updateUserProfile({
      bio,
      profile_image: profileImage,
      favourite_genres: genresText.split(",").map((s) => s.trim()).filter(Boolean),
      favourite_platforms: platformsText.split(",").map((s) => s.trim()).filter(Boolean),
    });
    setProfile(updated);
    setEditing(false);
    setSavedMsg("Profile updated.");
  };

  if (loading || !profile) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-64 animate-pulse rounded-3xl bg-[#14141B]" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="rounded-3xl border border-white/10 bg-[#14141B] p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            {profile.profile_image ? (
              <img
                src={profile.profile_image}
                alt={profile.username}
                className="h-16 w-16 rounded-2xl object-cover ring-2 ring-[#8B5CF6]/50"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#8B5CF6]/20 ring-1 ring-[#8B5CF6]/40">
                <User className="h-8 w-8 text-[#8B5CF6]" />
              </div>
            )}
            <div>
              <h1 className="text-2xl font-bold text-white">{profile.username}</h1>
              <p className="mt-1 text-sm text-[#A1A1AA]">
                {profile.bio || "No bio yet. Tell the community what you love to watch and play."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditing((prev) => !prev)}
            className="rounded-xl border border-white/15 bg-[#0B0B0F] px-4 py-2 text-sm font-medium text-white transition hover:border-[#8B5CF6]"
          >
            {editing ? "Cancel" : "Edit Profile"}
          </button>
        </div>

        {savedMsg && (
          <div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs text-emerald-300">
            <Check className="h-4 w-4" /> {savedMsg}
          </div>
        )}

        {editing && (
          <form onSubmit={handleSave} className="mt-6 space-y-4 border-t border-white/10 pt-6">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#A1A1AA]">Bio</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0B0B0F] p-3 text-sm text-white outline-none focus:border-[#8B5CF6]"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#A1A1AA]">Avatar Image URL</label>
                <input
                  type="url"
                  value={profileImage}
                  onChange={(e) => setProfileImage(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-white/10 bg-[#0B0B0F] px-3 py-2 text-sm text-white outline-none focus:border-[#8B5CF6]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#A1A1AA]">Favourite Genres (comma-separated)</label>
                <input
                  type="text"
                  value={genresText}
                  onChange={(e) => setGenresText(e.target.value)}
                  placeholder="Sci-Fi, RPG, Thriller"
                  className="w-full rounded-xl border border-white/10 bg-[#0B0B0F] px-3 py-2 text-sm text-white outline-none focus:border-[#8B5CF6]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#A1A1AA]">Favourite Platforms (comma-separated)</label>
                <input
                  type="text"
                  value={platformsText}
                  onChange={(e) => setPlatformsText(e.target.value)}
                  placeholder="PC, PS5, Switch"
                  className="w-full rounded-xl border border-white/10 bg-[#0B0B0F] px-3 py-2 text-sm text-white outline-none focus:border-[#8B5CF6]"
                />
              </div>
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#8B5CF6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7C3AED]"
            >
              Save Changes
            </button>
          </form>
        )}

        <div className="mt-6 flex flex-wrap gap-2">
          {profile.favourite_genres?.map((g) => (
            <span key={g} className="rounded-full bg-[#8B5CF6]/15 px-3 py-1 text-xs font-medium text-[#8B5CF6]">
              {g}
            </span>
          ))}
          {profile.favourite_platforms?.map((p) => (
            <span key={p} className="rounded-full bg-[#38BDF8]/15 px-3 py-1 text-xs font-medium text-[#38BDF8]">
              {p}
            </span>
          ))}
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <div className="rounded-2xl border border-white/10 bg-[#14141B] p-4">
          <MessageSquare className="h-4 w-4 text-[#8B5CF6]" />
          <p className="mt-2 text-2xl font-bold text-white">{profile.stats.review_count}</p>
          <p className="text-xs text-[#A1A1AA]">Reviews</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#14141B] p-4">
          <Star className="h-4 w-4 text-[#38BDF8]" />
          <p className="mt-2 text-2xl font-bold text-white">{profile.stats.average_rating_given ?? "—"}</p>
          <p className="text-xs text-[#A1A1AA]">Avg Rating</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#14141B] p-4">
          <Film className="h-4 w-4 text-[#8B5CF6]" />
          <p className="mt-2 text-2xl font-bold text-white">{profile.stats.watched_movies}</p>
          <p className="text-xs text-[#A1A1AA]">Watched Movies</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#14141B] p-4">
          <Tv className="h-4 w-4 text-[#38BDF8]" />
          <p className="mt-2 text-2xl font-bold text-white">{profile.stats.completed_series}</p>
          <p className="text-xs text-[#A1A1AA]">Completed Series</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#14141B] p-4">
          <Gamepad2 className="h-4 w-4 text-[#8B5CF6]" />
          <p className="mt-2 text-2xl font-bold text-white">{profile.stats.completed_games}</p>
          <p className="text-xs text-[#A1A1AA]">Completed Games</p>
        </div>
      </div>

      {/* Favourite Movies, Series & Games */}
      {(profile.favourite_movies?.length > 0 ||
        profile.favourite_series?.length > 0 ||
        profile.favourite_games?.length > 0) && (
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { label: "Favourite Movies", items: profile.favourite_movies || [] },
            { label: "Favourite TV Series", items: profile.favourite_series || [] },
            { label: "Favourite Games", items: profile.favourite_games || [] },
          ].map((group) => (
            <div key={group.label} className="rounded-2xl border border-white/10 bg-[#14141B] p-5 space-y-3">
              <h2 className="text-sm font-bold text-white">{group.label}</h2>
              {group.items.length > 0 ? (
                <ul className="space-y-2">
                  {group.items.map((item) => (
                    <li key={item.id} className="flex items-center justify-between text-xs">
                      <Link to={`/title/${item.id}`} className="truncate text-[#A1A1AA] hover:text-white">
                        {item.title}
                      </Link>
                      <span className="ml-2 shrink-0 font-semibold text-[#38BDF8]">{item.rating}/10</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-[#A1A1AA]">Rate titles 7+ to feature them here.</p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Recent Activity */}
      <div className="rounded-3xl border border-white/10 bg-[#14141B] p-6">
        <h2 className="text-lg font-bold text-white">Recent Activity</h2>
        {profile.recent_activity?.length > 0 ? (
          <ul className="mt-4 divide-y divide-white/10">
            {profile.recent_activity.map((act, idx) => (
              <li key={idx} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <span className="font-medium text-white">{act.title}</span>{" "}
                  <span className="text-[#A1A1AA]">— {act.detail}</span>
                </div>
                <span className="text-xs text-[#A1A1AA]">{new Date(act.timestamp).toLocaleDateString()}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-[#A1A1AA]">No activity recorded yet.</p>
        )}
      </div>
    </div>
  );
}
