export default function SkeletonCard() {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#14141B] animate-pulse">
      <div className="aspect-[2/3] w-full bg-white/5" />
      <div className="space-y-2 p-3.5">
        <div className="h-4 w-3/4 rounded bg-white/10" />
        <div className="flex justify-between">
          <div className="h-3 w-1/4 rounded bg-white/5" />
          <div className="h-3 w-1/3 rounded bg-white/5" />
        </div>
      </div>
    </div>
  );
}
