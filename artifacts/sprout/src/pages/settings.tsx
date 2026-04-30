import { useState } from "react";
import {
  useGetMe,
  useUpdateMe,
  useGenerateClimateProfile,
  useJoinWaitlist,
  useGetStreak,
  useListPlants,
  getGetMeQueryKey,
  getGetStreakQueryKey,
  getListPlantsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useClerk } from "@clerk/react";
import BottomNav from "@/components/BottomNav";
import { ChevronRight, FlaskConical } from "lucide-react";

export default function Settings() {
  const { data: me, isLoading } = useGetMe({ query: { queryKey: getGetMeQueryKey() } });
  const { data: streak } = useGetStreak({ query: { queryKey: getGetStreakQueryKey() } });
  const { data: plants } = useListPlants({}, { query: { queryKey: getListPlantsQueryKey({}) } });
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { signOut } = useClerk();

  const { mutate: updateMe, isPending: updating } = useUpdateMe();
  const { mutate: generateClimate, isPending: generatingClimate } = useGenerateClimateProfile();
  const { mutate: joinWaitlist, isPending: joiningWaitlist } = useJoinWaitlist();

  const [postalCode, setPostalCode] = useState(me?.postalCode ?? "");
  const [notificationTime, setNotificationTime] = useState(me?.notificationTime ?? "08:00");
  const [waitlistEmail, setWaitlistEmail] = useState("");
  const [waitlistJoined, setWaitlistJoined] = useState(false);
  const [editingPostal, setEditingPostal] = useState(false);
  const [togglingPremium, setTogglingPremium] = useState(false);

  const handleTogglePremium = async () => {
    setTogglingPremium(true);
    try {
      await fetch("/api/users/me/toggle-premium", { method: "POST" });
      await queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      toast({ title: me?.isPremium ? "Switched to free plan." : "Switched to premium plan." });
    } catch {
      toast({ title: "Toggle failed.", variant: "destructive" });
    } finally {
      setTogglingPremium(false);
    }
  };

  const handlePostalUpdate = () => {
    if (!postalCode.trim()) return;
    generateClimate(
      { data: { postalCode: postalCode.trim() } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
          setEditingPostal(false);
          toast({ title: "Climate profile updated." });
        },
        onError: () => toast({ title: "We didn't recognise that postal code — try again.", variant: "destructive" }),
      },
    );
  };

  const handleNotificationSave = () => {
    updateMe(
      { data: { notificationTime } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
          toast({ title: "Notification time updated." });
        },
        onError: () => toast({ title: "Something went wrong — please try again.", variant: "destructive" }),
      },
    );
  };

  const handleWaitlist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!waitlistEmail) return;
    joinWaitlist(
      { data: { email: waitlistEmail } },
      {
        onSuccess: () => setWaitlistJoined(true),
        onError: () => toast({ title: "Something went wrong — please try again.", variant: "destructive" }),
      },
    );
  };

  if (isLoading) {
    return (
      <div className="min-h-[100dvh] bg-cream flex items-center justify-center max-w-[480px] mx-auto">
        <div className="animate-pulse w-8 h-8 rounded-full bg-[#e8f0e8]" />
      </div>
    );
  }

  const plantCount = plants?.length ?? 0;
  const streakDays = streak?.currentStreak ?? 0;
  const growingDays = (me?.climateProfile as { growingSeasonDays?: number } | null)?.growingSeasonDays ?? 0;

  return (
    <div className="min-h-[100dvh] bg-cream pb-24 max-w-[480px] mx-auto">
      <div className="px-5 pt-6 pb-2">
        <h1 className="font-serif font-semibold text-[26px] text-forest">Settings</h1>
      </div>

      {/* Garden stats row */}
      <div className="px-5 py-4 mb-2 flex justify-around">
        {[
          { value: plantCount, label: "plants" },
          { value: streakDays, label: "day streak" },
          { value: growingDays, label: "growing days" },
        ].map(({ value, label }) => (
          <div key={label} className="flex flex-col items-center gap-0.5">
            <span className="font-serif font-medium text-[22px] text-forest">{value}</span>
            <span className="font-sans text-[11px] text-sage mt-0.5">{label}</span>
          </div>
        ))}
      </div>

      <div className="px-5 flex flex-col gap-6">
        {/* Your Garden */}
        <section>
          <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wider mb-3">Your Garden</p>
          <div className="bg-parchment rounded-2xl border border-border-color overflow-hidden">
            <div className="p-4">
              <p className="font-sans text-[11px] text-sage uppercase tracking-wide mb-1">Postal code</p>
              {editingPostal ? (
                <div className="flex gap-2 mt-1">
                  <input
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-lg border border-border-color bg-cream text-forest text-sm font-sans outline-none focus:border-terracotta"
                    placeholder="Enter postal code"
                    data-testid="postal-code-edit"
                  />
                  <button
                    onClick={handlePostalUpdate}
                    disabled={generatingClimate || !postalCode.trim()}
                    className="px-4 py-2 rounded-lg bg-terracotta text-cream font-sans text-sm disabled:opacity-60"
                    data-testid="save-postal"
                  >
                    {generatingClimate ? "…" : "Save"}
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => { setPostalCode(me?.postalCode ?? ""); setEditingPostal(true); }}
                  className="flex items-center justify-between w-full"
                  data-testid="edit-postal"
                >
                  <span className="font-sans text-sm text-forest">{me?.postalCode ?? "Not set"}</span>
                  <ChevronRight size={16} className="text-sage" />
                </button>
              )}
            </div>
            {me?.climateProfile && (
              <div className="px-4 pb-4 border-t border-border-color pt-3">
                {(() => {
                  const cp = me.climateProfile as {
                    zone?: string;
                    growingSeasonDays?: number;
                    lastFrost?: string;
                    lastFrostSafe?: string;
                    firstFrost?: string;
                    climateDescription?: string;
                    climateDataVerified?: boolean;
                    dataSource?: string;
                  };
                  const fmt = (mmdd?: string) => {
                    if (!mmdd) return "–";
                    const [mm, dd] = mmdd.split("-").map(Number);
                    const m = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
                    return `${m[mm - 1]} ${dd}`;
                  };
                  return (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded font-sans font-medium text-[11px] bg-forest text-cream">Zone {cp.zone}</span>
                        <span className="font-sans text-[11px] text-sage">{cp.growingSeasonDays} growing days</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 mt-1">
                        {[
                          { label: "Last frost (avg)", val: fmt(cp.lastFrost) },
                          { label: "Safe to plant", val: fmt(cp.lastFrostSafe) },
                          { label: "First fall frost", val: fmt(cp.firstFrost) },
                        ].map(({ label, val }) => (
                          <div key={label}>
                            <p className="font-sans text-[9px] text-sage uppercase tracking-wide">{label}</p>
                            <p className="font-sans font-medium text-[13px] text-forest mt-0.5">{val}</p>
                          </div>
                        ))}
                      </div>
                      {cp.climateDescription && (
                        <p className="font-sans text-[11px] text-sage italic leading-relaxed mt-1">{cp.climateDescription}</p>
                      )}
                      {cp.climateDataVerified ? (
                        <p className="font-sans text-[10px] text-sage">Frost dates calculated from 30-year ERA5 climate data (1991–2020)</p>
                      ) : (
                        <p className="font-sans text-[10px]" style={{ color: "#d4922a" }}>⚠ Frost dates are estimates — verify with your local weather service</p>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </section>

        {/* Notifications */}
        <section>
          <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wider mb-3">Notifications</p>
          <div className="bg-parchment rounded-2xl border border-border-color p-4">
            <p className="font-sans text-[11px] text-sage uppercase tracking-wide mb-2">Daily reminder time</p>
            <div className="flex items-center gap-3">
              <input
                type="time"
                value={notificationTime}
                onChange={(e) => setNotificationTime(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-border-color bg-cream text-forest text-sm font-sans outline-none focus:border-terracotta"
                data-testid="notification-time"
              />
              <button
                onClick={handleNotificationSave}
                disabled={updating}
                className="px-4 py-2 rounded-lg bg-forest text-cream font-sans text-sm disabled:opacity-60"
                data-testid="save-notification"
              >
                {updating ? "…" : "Save"}
              </button>
            </div>
          </div>
        </section>

        {/* Account */}
        <section>
          <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wider mb-3">Account</p>
          <div className="bg-parchment rounded-2xl border border-border-color p-4">
            <p className="font-sans text-[11px] text-sage uppercase tracking-wide mb-1">Email</p>
            <p className="font-sans text-sm text-forest">{me?.email ?? "—"}</p>
          </div>
          {/* Standalone sign-out row */}
          <button
            onClick={() => signOut()}
            className="w-full text-left px-0 py-4 font-sans font-medium text-[14px] text-terracotta"
            data-testid="sign-out"
          >
            Sign out
          </button>
        </section>

        {/* Upgrade (free users) */}
        {!me?.isPremium && (
          <section>
            <div className="bg-parchment rounded-2xl border-2 border-terracotta p-5">
              <p className="font-serif font-medium text-base text-forest mb-1">Unlock the full garden</p>
              <p className="font-sans text-sm text-sage mb-4">
                Get unlimited plants, detailed feeding schedules, pruning guides, and seasonal care tips with Sprout Premium.
              </p>
              {waitlistJoined ? (
                <p className="font-sans text-sm text-forest font-medium">
                  You're on the waitlist! We'll be in touch soon.
                </p>
              ) : (
                <form onSubmit={handleWaitlist} className="flex flex-col gap-2">
                  <input
                    type="email"
                    value={waitlistEmail}
                    onChange={(e) => setWaitlistEmail(e.target.value)}
                    placeholder="your@email.com"
                    className="w-full px-4 py-3 rounded-xl border border-border-color bg-cream text-forest text-sm font-sans outline-none focus:border-terracotta"
                    data-testid="upgrade-email"
                  />
                  <button
                    type="submit"
                    disabled={joiningWaitlist || !waitlistEmail}
                    className="w-full h-12 rounded-[14px] bg-terracotta text-cream font-sans font-medium text-sm disabled:opacity-60"
                    data-testid="upgrade-submit"
                  >
                    {joiningWaitlist ? "Joining…" : "Join the waitlist"}
                  </button>
                </form>
              )}
            </div>
          </section>
        )}

        {/* Dev Testing */}
        <section>
          <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <FlaskConical size={11} />
            Developer Testing
          </p>
          <div className="bg-parchment rounded-2xl border border-border-color p-4 flex items-center justify-between gap-4">
            <div>
              <p className="font-sans text-sm text-forest font-medium">Premium status</p>
              <p className="font-sans text-xs text-sage mt-0.5">
                Currently:{" "}
                <span className={me?.isPremium ? "text-terracotta font-medium" : "text-sage"}>
                  {me?.isPremium ? "Premium ✓" : "Free"}
                </span>
              </p>
            </div>
            <button
              onClick={handleTogglePremium}
              disabled={togglingPremium}
              data-testid="toggle-premium"
              className={`px-4 py-2 rounded-xl font-sans text-sm font-medium transition-colors disabled:opacity-60 ${
                me?.isPremium
                  ? "bg-cream border border-border-color text-sage"
                  : "bg-forest text-cream"
              }`}
            >
              {togglingPremium ? "…" : me?.isPremium ? "Downgrade" : "Upgrade"}
            </button>
          </div>
        </section>
      </div>

      <BottomNav />
    </div>
  );
}
