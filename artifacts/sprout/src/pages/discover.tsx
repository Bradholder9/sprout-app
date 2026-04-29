import { useState, useEffect, useRef } from "react";
import { useGetMe, useListPlants, getGetMeQueryKey, getListPlantsQueryKey } from "@workspace/api-client-react";
import BottomNav from "@/components/BottomNav";
import { Leaf, RotateCw } from "lucide-react";
import { format } from "date-fns";

interface DiscoverTip {
  emoji: string;
  title: string;
  body: string;
  urgency: "this_week" | "this_month" | "just_so_you_know";
}
interface DiscoverData {
  season_greeting: string;
  tips: DiscoverTip[];
}

const CACHE_KEY = "sprout_discover_";

function getCachedTips(): DiscoverData | null {
  try {
    const today = format(new Date(), "yyyy-MM-dd");
    const raw = sessionStorage.getItem(CACHE_KEY + today);
    return raw ? (JSON.parse(raw) as DiscoverData) : null;
  } catch {
    return null;
  }
}
function cacheTips(data: DiscoverData) {
  try {
    const today = format(new Date(), "yyyy-MM-dd");
    sessionStorage.setItem(CACHE_KEY + today, JSON.stringify(data));
  } catch {}
}

function UrgencyBadge({ urgency }: { urgency: DiscoverTip["urgency"] }) {
  if (urgency === "just_so_you_know") return null;
  const styles =
    urgency === "this_week"
      ? "bg-[#fdf0e8] text-terracotta"
      : "bg-[#e8f0e8] text-sage";
  const label = urgency === "this_week" ? "This week" : "This month";
  return (
    <span className={`px-2.5 py-1 rounded-full font-sans text-[11px] font-medium ${styles}`}>
      {label}
    </span>
  );
}

export default function Discover() {
  const { data: me } = useGetMe({ query: { queryKey: getGetMeQueryKey() } });
  const { data: plants } = useListPlants({}, { query: { queryKey: getListPlantsQueryKey({}) } });

  const [tips, setTips] = useState<DiscoverData | null>(() => getCachedTips());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fetchedRef = useRef(false);

  const zone = (me?.climateProfile as { zone?: string } | null)?.zone ?? "";
  const currentMonth = format(new Date(), "MMMM");

  const fetchTips = async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch("/api/ai/discover", { method: "POST" });
      if (!resp.ok) throw new Error("Failed");
      const data = (await resp.json()) as DiscoverData;
      cacheTips(data);
      setTips(data);
    } catch {
      setError("Couldn't load tips right now. Try again.");
    } finally {
      setLoading(false);
    }
  };

  // Auto-fetch once when user + plants are loaded and no cached tips
  useEffect(() => {
    if (fetchedRef.current) return;
    if (!me?.climateProfile) return;
    if (tips) return;
    fetchedRef.current = true;
    fetchTips();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.climateProfile]);

  const handleRefresh = () => {
    try {
      const today = format(new Date(), "yyyy-MM-dd");
      sessionStorage.removeItem(CACHE_KEY + today);
    } catch {}
    setTips(null);
    fetchedRef.current = false;
    fetchTips();
  };

  return (
    <div className="min-h-[100dvh] bg-cream pb-24 max-w-[480px] mx-auto">
      <div className="px-5 pt-6 pb-2">
        <h1 className="font-serif font-semibold text-[28px] text-forest">Discover</h1>

        {tips?.season_greeting && (
          <p className="font-sans text-[14px] text-sage italic mt-1 leading-relaxed">
            {tips.season_greeting}
          </p>
        )}

        {zone && (
          <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-forest">
            <span className="font-sans text-[11px] text-cream">
              {zone} · {currentMonth}
            </span>
          </div>
        )}
      </div>

      <div className="px-5 mt-4">
        {/* Loading state */}
        {loading && (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <div className="animate-pulse">
              <Leaf size={36} className="text-sage" />
            </div>
            <p className="font-sans text-[14px] text-sage">
              {zone
                ? `Finding what's growing in ${zone} right now…`
                : "Gathering seasonal tips…"}
            </p>
          </div>
        )}

        {/* No climate profile yet */}
        {!loading && !me?.climateProfile && (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <Leaf size={36} className="text-sage" />
            <p className="font-serif font-medium text-base text-forest">Set your location first</p>
            <p className="font-sans text-sm text-sage">
              Add your postal code in Settings to get climate-tailored tips.
            </p>
          </div>
        )}

        {/* Error state */}
        {!loading && error && (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <p className="font-sans text-sm text-sage">{error}</p>
            <button
              onClick={handleRefresh}
              className="px-5 py-2 rounded-full bg-terracotta text-cream font-sans text-sm"
            >
              Try again
            </button>
          </div>
        )}

        {/* Tips */}
        {!loading && tips && (
          <div className="flex flex-col gap-3">
            {tips.tips.map((tip, i) => (
              <div
                key={i}
                className="bg-white border border-[#e8e4de] rounded-2xl p-4"
              >
                <div className="flex items-center justify-between">
                  <div
                    className="w-9 h-9 rounded-[10px] flex items-center justify-center text-lg"
                    style={{ background: "#e8f0e8" }}
                  >
                    {tip.emoji}
                  </div>
                  <UrgencyBadge urgency={tip.urgency} />
                </div>
                <p className="font-sans font-medium text-[14px] text-forest mt-[10px]">
                  {tip.title}
                </p>
                <p className="font-sans text-[13px] text-sage mt-1 leading-[1.6]">
                  {tip.body}
                </p>
              </div>
            ))}

            {/* Footer */}
            <div className="flex items-center justify-center gap-1.5 mt-2 py-3">
              <RotateCw size={12} className="text-sage" />
              <p className="font-sans text-[12px] text-sage">
                Tips refresh weekly · Tailored to {zone || "your zone"}
              </p>
            </div>
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
