import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  BookmarkPlus,
  Calendar,
  Clock,
  Edit3,
  Heart,
  Star,
  Share2,
  Trash2,
  Users,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import {
  addToLibrary,
  createReview,
  deleteReview,
  fetchRatings,
  fetchReviews,
  fetchSimilarTitles,
  fetchTitleDetail,
  toggleReviewLike,
  updateReview,
  upsertRating,
} from "../services/api";
import TitleCard from "../components/TitleCard";

const STATUS_OPTIONS = {
  movie: ["Want to Watch", "Currently Watching", "Watched"],
  series: ["Want to Watch", "Currently Watching", "Completed", "Dropped"],
};

export default function TitleDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [title, setTitle] = useState(null);
  const [ratingSummary, setRatingSummary] = useState({ average_rating: null, rating_count: 0, user_rating: null });
  const [reviews, setReviews] = useState([]);
  const [similar, setSimilar] = useState([]);
  const [sortBy, setSortBy] = useState("newest");
  const [libraryStatus, setLibraryStatus] = useState("");
  const [ratingPickerOpen, setRatingPickerOpen] = useState(false);
  const [reviewText, setReviewText] = useState("");
  const [editingReviewId, setEditingReviewId] = useState(null);
  const [editingText, setEditingText] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setReviewText("");
    setEditingReviewId(null);
    setEditingText("");

    Promise.all([
      fetchTitleDetail(id),
      fetchRatings(id),
      fetchReviews(id, sortBy),
      fetchSimilarTitles(id, 5).catch(() => ({ items: [] })),
    ])
      .then(([titleData, ratingData, reviewData, similarData]) => {
        if (!active) return;
        setTitle(titleData);
        setRatingSummary(ratingData);
        setReviews(reviewData);
        setSimilar(similarData.items || []);
        const defaultOpts = STATUS_OPTIONS[titleData.media_type] || STATUS_OPTIONS.movie;
        setLibraryStatus(defaultOpts[0]);
      })
      .catch(() => {
        if (active) setError("Could not load title details.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, sortBy]);

  const handleRate = async (score) => {
    if (!user) {
      showToast("Please sign in to rate titles.", "error");
      return;
    }
    try {
      const updated = await upsertRating(Number(id), score);
      setRatingSummary(updated);
      showToast(`Rated ${score}/10`);
    } catch {
      showToast("Could not save rating.", "error");
    }
  };

  const handleAddLibrary = async () => {
    if (!user) {
      showToast("Please sign in to save titles to your library.", "error");
      return;
    }
    try {
      await addToLibrary(Number(id), libraryStatus);
      showToast(`Saved as "${libraryStatus}"`);
    } catch (err) {
      showToast(err.response?.data?.detail || "Could not update library.", "error");
    }
  };

  const handleShare = async () => {
    const shareData = { title: title.title, url: window.location.href };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(shareData.url);
        showToast("Title link copied.");
      }
    } catch (err) {
      if (err.name !== "AbortError") showToast("Could not share this title.", "error");
    }
  };

  const handlePostReview = async (e) => {
    e.preventDefault();
    if (!user) {
      showToast("Please sign in to post a review.", "error");
      return;
    }
    try {
      const created = await createReview(Number(id), reviewText);
      setReviews((prev) => [created, ...prev]);
      setReviewText("");
      showToast("Review published!");
    } catch (err) {
      showToast(err.response?.data?.detail || "Could not post review.", "error");
    }
  };

  const handleSaveEdit = async (reviewId) => {
    try {
      const updated = await updateReview(reviewId, editingText);
      setReviews((prev) => prev.map((r) => (r.id === reviewId ? updated : r)));
      setEditingReviewId(null);
      showToast("Review updated.");
    } catch (err) {
      showToast(err.response?.data?.detail || "Could not update review.", "error");
    }
  };

  const handleDeleteReview = async (reviewId) => {
    try {
      await deleteReview(reviewId);
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      showToast("Review deleted.");
    } catch {
      showToast("Could not delete review.", "error");
    }
  };

  const handleLike = async (reviewId) => {
    if (!user) {
      showToast("Please sign in to like reviews.", "error");
      return;
    }
    try {
      const res = await toggleReviewLike(reviewId);
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId ? { ...r, liked_by_me: res.liked, like_count: res.like_count } : r
        )
      );
    } catch {
      showToast("Could not update like.", "error");
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-96 animate-pulse rounded-3xl bg-[#14141B]" />
      </div>
    );
  }

  if (error || !title) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-sm text-red-300">{error || "Title not found."}</p>
        <Link to="/explore" className="mt-4 inline-flex items-center gap-2 text-sm text-[#38BDF8] hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to Explore
        </Link>
      </div>
    );
  }

  const statusOptions = STATUS_OPTIONS[title.media_type] || STATUS_OPTIONS.movie;
  const userHasReview = user && reviews.some((r) => r.user_id === user.id);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-10">
      <Link to="/explore" className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Back to Explore
      </Link>

      {/* Main Details Card */}
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#14141B]">
        {title.backdrop_url && (
          <div className="absolute inset-0 opacity-20">
            <img src={title.backdrop_url} alt="" className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#14141B] via-[#14141B]/80 to-transparent" />
          </div>
        )}

        <div className="relative z-10 grid gap-8 p-6 sm:p-10 md:grid-cols-[260px_1fr]">
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0B0B0F]">
            {title.poster_url ? (
              <img src={title.poster_url} alt={title.title} className="h-full w-full object-cover" />
            ) : (
              <div className="flex aspect-[2/3] items-center justify-center text-sm text-[#A1A1AA]">
                No Poster
              </div>
            )}
          </div>

          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-full bg-[#8B5CF6]/20 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[#8B5CF6]">
                {title.media_type}
              </span>
              {title.genres?.map((genre) => (
                <span
                  key={genre}
                  className="rounded-full border border-white/10 bg-[#0B0B0F]/70 px-3 py-1 text-xs text-[#A1A1AA]"
                >
                  {genre}
                </span>
              ))}
            </div>

            <div>
              <h1 className="text-3xl font-extrabold text-white sm:text-4xl">{title.title}</h1>
              {title.tagline && <p className="mt-1 text-sm italic text-[#A1A1AA]">{title.tagline}</p>}
            </div>

            <div className="flex flex-wrap items-center gap-6 text-sm text-[#A1A1AA]">
              {title.release_date && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-[#8B5CF6]" />
                  {title.release_date}
                </span>
              )}
              {title.runtime_minutes && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-[#38BDF8]" />
                  {title.runtime_minutes} min
                </span>
              )}
              {title.metadata_rating != null && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <Star className="h-4 w-4 fill-[#38BDF8] text-[#38BDF8]" />
                  {title.metadata_rating} / 10 <span className="text-xs font-normal text-[#A1A1AA]">(External)</span>
                </span>
              )}
              {ratingSummary.average_rating != null && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <Star className="h-4 w-4 fill-[#8B5CF6] text-[#8B5CF6]" />
                  {ratingSummary.average_rating} / 10{" "}
                  <span className="text-xs font-normal text-[#A1A1AA]">({ratingSummary.rating_count} community)</span>
                </span>
              )}
            </div>

            <p className="leading-relaxed text-[#A1A1AA]">
              {title.description || "No overview available for this title."}
            </p>

            {title.cast_or_developers?.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Users className="h-4 w-4 text-[#8B5CF6]" />
                <span className="font-medium text-white">
                  Cast and creators:
                </span>
                <span className="text-[#A1A1AA]">{title.cast_or_developers.join(", ")}</span>
              </div>
            )}

            {/* Interactive Rating & Library Controls */}
            <div className="space-y-3 border-t border-white/10 pt-5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRatingPickerOpen((open) => !open)}
                  aria-expanded={ratingPickerOpen}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#8B5CF6] px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-110"
                >
                  <Star className="h-4 w-4" />
                  {ratingSummary.user_rating ? `Your rating · ${ratingSummary.user_rating}/10` : "Rate this title"}
                </button>
                <select
                  value={libraryStatus}
                  onChange={(e) => setLibraryStatus(e.target.value)}
                  aria-label="Library status"
                  className="min-w-36 rounded-xl border border-white/10 bg-[#0B0B0F] px-3 py-2.5 text-sm text-white outline-none focus:border-[#8B5CF6]"
                >
                  {statusOptions.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
                <button
                  type="button"
                  onClick={handleAddLibrary}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#14141B] px-4 py-2.5 text-sm font-semibold text-white transition hover:border-[#8B5CF6]/60"
                >
                  <BookmarkPlus className="h-4 w-4" /> Add to library
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#14141B] px-4 py-2.5 text-sm font-semibold text-white transition hover:border-[#8B5CF6]/60"
                >
                  <Share2 className="h-4 w-4" /> Share
                </button>
              </div>

              {ratingPickerOpen && (
                <div className="space-y-2 rounded-xl border border-white/10 bg-[#0B0B0F]/70 p-3">
                  <p className="text-xs font-medium text-[#A1A1AA]">Choose your rating from 1 to 10</p>
                  <div className="flex flex-wrap gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => handleRate(num)}
                      className={`h-8 w-8 rounded-lg text-xs font-semibold transition ${
                        ratingSummary.user_rating === num
                          ? "bg-[#8B5CF6] text-white"
                          : "border border-white/10 bg-[#0B0B0F] text-[#A1A1AA] hover:border-[#8B5CF6]/60 hover:text-white"
                      }`}
                      aria-label={`Rate ${num} out of 10`}
                    >
                      {num}
                    </button>
                  ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Community Reviews */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-white">Community Reviews ({reviews.length})</h2>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort reviews"
            className="rounded-xl border border-white/10 bg-[#14141B] px-3.5 py-2 text-sm text-white outline-none focus:border-[#8B5CF6]"
          >
            <option value="newest">Newest</option>
            <option value="most_liked">Most Liked</option>
            <option value="highest_rated">Highest Rated</option>
          </select>
        </div>

        {user && !userHasReview && (
          <form onSubmit={handlePostReview} className="rounded-2xl border border-white/10 bg-[#14141B] p-5 space-y-3">
            <label className="block text-sm font-semibold text-white">Write a review</label>
            <textarea
              rows={3}
              required
              minLength={3}
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="Share your thoughts on the story, visuals, performances, or pacing..."
              className="w-full rounded-xl border border-white/10 bg-[#0B0B0F] p-3 text-sm text-white placeholder-[#A1A1AA] outline-none focus:border-[#8B5CF6]"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#8B5CF6] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#7C3AED]"
            >
              Publish Review
            </button>
          </form>
        )}

        {!user && (
          <div className="rounded-2xl border border-white/10 bg-[#14141B] p-5 text-sm text-[#A1A1AA]">
            <Link to="/login" className="font-medium text-[#38BDF8] hover:underline">
              Sign in
            </Link>{" "}
            to rate this title, write a review, or save it to your library.
          </div>
        )}

        {reviews.length > 0 ? (
          <div className="space-y-4">
            {reviews.map((rev) => {
              const isOwner = user?.id === rev.user_id;
              const isEditing = editingReviewId === rev.id;

              return (
                <article key={rev.id} className="rounded-2xl border border-white/10 bg-[#14141B] p-5 space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-white">{rev.username}</span>
                      {rev.user_rating != null && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#8B5CF6]/15 px-2.5 py-0.5 text-xs font-semibold text-[#8B5CF6]">
                          <Star className="h-3 w-3 fill-[#8B5CF6]" /> {rev.user_rating}/10
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-[#A1A1AA]">
                      {new Date(rev.created_at).toLocaleDateString()}
                    </span>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        rows={3}
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        className="w-full rounded-xl border border-white/10 bg-[#0B0B0F] p-3 text-sm text-white outline-none focus:border-[#8B5CF6]"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(rev.id)}
                          className="rounded-lg bg-[#8B5CF6] px-3.5 py-1.5 text-xs font-semibold text-white"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingReviewId(null)}
                          className="rounded-lg border border-white/10 px-3.5 py-1.5 text-xs text-[#A1A1AA]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm leading-relaxed text-[#A1A1AA]">{rev.review_text}</p>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => handleLike(rev.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        rev.liked_by_me
                          ? "bg-pink-500/15 text-pink-400"
                          : "bg-white/5 text-[#A1A1AA] hover:text-white"
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${rev.liked_by_me ? "fill-pink-400" : ""}`} />
                      {rev.like_count}
                    </button>

                    {isOwner && !isEditing && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingReviewId(rev.id);
                            setEditingText(rev.review_text);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-[#A1A1AA] hover:text-white"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteReview(rev.id)}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-red-300 hover:bg-red-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-white/15 bg-[#14141B]/60 p-8 text-center text-sm text-[#A1A1AA]">
            No reviews yet. Be the first to share your thoughts!
          </div>
        )}
      </section>

      {similar.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-2xl font-bold text-white">Similar Titles</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {similar.map((item) => (
              <TitleCard key={`sim-${item.title.id}`} item={item.title} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
