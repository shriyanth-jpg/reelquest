import { Link } from "react-router-dom";
import { Star } from "lucide-react";

const MEDIA_BADGE = {
  movie: "Movie",
  series: "TV Series",
  game: "Game",
};

export default function TitleCard({ item }) {
  const displayRating = item.community_rating ?? item.metadata_rating;
  const primaryGenre = item.genres?.[0] || "Uncategorized";

  return (
    <Link
      to={`/title/${item.id}`}
      className="group block overflow-hidden rounded-[1.15rem] border border-white/10 bg-[#14141B] transition duration-500 ease-out hover:-translate-y-1.5 hover:border-[#8B5CF6]/50 hover:shadow-xl hover:shadow-[#8B5CF6]/10"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#1A1A24]">
        {item.poster_url ? (
          <img
            src={item.poster_url}
            alt={item.title}
            className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.045]"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center px-3 text-center text-xs text-[#A1A1AA]">
            {item.title}
          </div>
        )}

        <div className="absolute left-3 top-3 rounded-full bg-[#0B0B0F]/80 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md ring-1 ring-white/10">
          {MEDIA_BADGE[item.media_type] || item.media_type}
        </div>

        {displayRating != null && (
          <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-[#0B0B0F]/80 px-2.5 py-1 text-xs font-semibold text-[#38BDF8] backdrop-blur-md ring-1 ring-white/10">
            <Star className="h-3.5 w-3.5 fill-[#38BDF8] text-[#38BDF8]" />
            <span>{Number(displayRating).toFixed(1)}</span>
          </div>
        )}
      </div>

      <div className="p-3.5">
        <h3 className="truncate text-sm font-semibold text-white transition group-hover:text-[#8B5CF6]">
          {item.title}
        </h3>
        <div className="mt-1 flex items-center justify-between text-xs text-[#A1A1AA]">
          <span>{item.release_year || "TBA"}</span>
          <span className="max-w-[65%] truncate">{primaryGenre}</span>
        </div>
      </div>
    </Link>
  );
}
