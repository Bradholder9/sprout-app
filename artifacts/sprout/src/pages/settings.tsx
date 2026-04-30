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
import { ChevronRight, FlaskConical, X } from "lucide-react";
import { CANADIAN_PROVINCES, US_STATES } from "@/data/locations";

function fmtDate(mmdd: string | null | undefined): string {
  if (!mmdd) return "–";
  const [mm, dd] = mmdd.split("-").map(Number);
  const m = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${m[mm - 1]} ${dd}`;
}

function LocationBottomSheet({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const [country, setCountry] = useState<"Canada" | "United States">("Canada");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [locationError, setLocationError] = useState<string | null>(null);
  const { mutate: generateClimate, isPending } = useGenerateClimateProfile();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const regions = country === "Canada" ? CANADIAN_PROVINCES : US_STATES;
  const selectedRegion = regions.find((r) => r.code === province);
  const canSubmit = city.trim().length >= 2 && province !== "";

  const handleCountryToggle = (c: "Canada" | "United States") => {
    setCountry(c);
    setProvince("");
  };

  const handleSave = () => {
    if (!canSubmit) return;
    setLocationError(null);
    generateClimate(
      { data: { city: city.trim(), provinceOrState: selectedRegion?.name ?? province, country } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
          toast({ title: "Location updated." });
          onSaved();
        },
        onError: (err: unknown) => {
          const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
            ?? "We couldn't find that location — check the spelling and try again.";
          setLocationError(msg);
        },
      },
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end" style={{ background: "rgba(0,0,0,0.4)" }}>
      <div className="bg-cream rounded-t-[24px] px-5 pt-5 pb-8 flex flex-col gap-5 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between mb-1">
          <p className="font-serif font-medium text-[18px] text-forest">Update your location</p>
          <button onClick={onClose} className="p-1 rounded-full">
            <X size={20} className="text-sage" />
          </button>
        </div>

        {isPending ? (
          <div className="flex flex-col items-center gap-4 py-10">
            <div className="animate-spin w-8 h-8 border-2 border-forest border-t-transparent rounded-full" />
            <p className="font-sans text-[14px] text-sage">
              Updating your garden for {city}, {selectedRegion?.code ?? province}…
            </p>
          </div>
        ) : (
          <>
            {/* Country toggle */}
            <div className="flex gap-2">
              {(["Canada", "United States"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => handleCountryToggle(c)}
                  className="flex-1 h-12 rounded-full font-sans font-medium text-[14px] transition-colors border-[1.5px]"
                  style={
                    country === c
                      ? { background: "#1a3a2a", color: "#f5f0e8", borderColor: "#1a3a2a" }
                      : { background: "#f5f0e8", color: "#1a3a2a", borderColor: "#1a3a2a" }
                  }
                >
                  {c === "Canada" ? "🍁 Canada" : "🇺🇸 United States"}
                </button>
              ))}
            </div>

            {/* City */}
            <div className="flex flex-col gap-1.5">
              <label className="font-sans text-[11px] text-sage uppercase tracking-widest">Your City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Paris"
                className="w-full px-4 py-4 text-forest text-base font-sans bg-cream border-[1.5px] border-forest rounded-[12px] outline-none focus:border-terracotta placeholder-sage"
                data-testid="city-input-settings"
              />
            </div>

            {/* Province / State */}
            <div className="flex flex-col gap-1.5">
              <label className="font-sans text-[11px] text-sage uppercase tracking-widest">
                {country === "Canada" ? "Province" : "State"}
              </label>
              <div className="grid grid-cols-3 gap-2 overflow-y-auto pr-1" style={{ maxHeight: 180 }}>
                {regions.map((r) => (
                  <button
                    key={r.code}
                    type="button"
                    onClick={() => setProvince(r.code)}
                    className="py-2 rounded-full font-sans text-[13px] border transition-colors"
                    style={
                      province === r.code
                        ? { background: "#1a3a2a", color: "#f5f0e8", borderColor: "#1a3a2a", fontWeight: 500 }
                        : { background: "#f5f0e8", color: "#8aab8c", borderColor: "#e8e4de" }
                    }
                  >
                    {r.code}
                  </button>
                ))}
              </div>
              {selectedRegion && (
                <p className="font-sans text-[12px] text-sage">{selectedRegion.name}</p>
              )}
            </div>

            {locationError && (
              <p className="font-sans text-[14px] text-terracotta">{locationError}</p>
            )}

            <button
              type="button"
              onClick={handleSave}
              disabled={!canSubmit}
              className="w-full h-[52px] rounded-[14px] font-sans font-medium text-[16px] transition-colors"
              style={
                canSubmit
                  ? { background: "#c4622d", color: "#fff" }
                  : { background: "#e8e4de", color: "#8aab8c" }
              }
              data-testid="save-location"
            >
              Save location
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default function Settings() {
  const { data: me, isLoading } = useGetMe({ query: { queryKey: getGetMeQueryKey() } });
  const { data: streak } = useGetStreak({ query: { queryKey: getGetStreakQueryKey() } });
  const { data: plants } = useListPlants({}, { query: { queryKey: getListPlantsQueryKey({}) } });
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { signOut } = useClerk();

  const { mutate: updateMe, isPending: updating } = useUpdateMe();
  const { mutate: joinWaitlist, isPending: joiningWaitlist } = useJoinWaitlist();

  const [notificationTime, setNotificationTime] = useState(me?.notificationTime ?? "08:00");
  const [waitlistEmail, setWaitlistEmail] = useState("");
  const [waitlistJoined, setWaitlistJoined] = useState(false);
  const [showLocationSheet, setShowLocationSheet] = useState(false);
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
  const cp = me?.climateProfile as {
    zone?: string;
    growingSeasonDays?: number;
    lastFrost?: string | null;
    lastFrostSafe?: string | null;
    firstFrost?: string | null;
    climateDescription?: string;
    climateDataVerified?: boolean;
    frostFree?: boolean;
    zoneDataVerified?: boolean;
    zoneSource?: string;
    country?: string;
  } | null;

  const locationLabel = me?.locationDisplay
    ? `${me.locationDisplay}, ${me.country ?? "Canada"}`
    : me?.postalCode
    ? me.postalCode
    : "Not set";

  return (
    <div className="min-h-[100dvh] bg-cream pb-24 max-w-[480px] mx-auto">
      {showLocationSheet && (
        <LocationBottomSheet
          onClose={() => setShowLocationSheet(false)}
          onSaved={() => setShowLocationSheet(false)}
        />
      )}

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
            {/* Location row */}
            <div className="p-4">
              <p className="font-sans text-[11px] text-sage uppercase tracking-wide mb-1">Your Location</p>
              <button
                onClick={() => setShowLocationSheet(true)}
                className="flex items-center justify-between w-full"
                data-testid="edit-location"
              >
                <span className="font-sans text-sm text-forest">{locationLabel}</span>
                <span className="font-sans text-[12px] text-terracotta">Edit →</span>
              </button>
            </div>

            {/* Climate data */}
            {cp && (
              <div className="px-4 pb-4 border-t border-border-color pt-3">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded font-sans font-medium text-[11px] bg-forest text-cream">
                      Zone {cp.zone}
                    </span>
                    <span className="font-sans text-[11px] text-sage">{cp.growingSeasonDays} growing days</span>
                  </div>

                  {cp.frostFree ? (
                    <p className="font-sans text-[13px] text-sage mt-1">Frost-free growing zone 🌴</p>
                  ) : (
                    <div className="mt-1">
                      {/* Two-column frost grid */}
                      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                        <div>
                          <p className="font-sans text-[10px] text-sage uppercase tracking-wide">Last Frost (Avg)</p>
                          <p className="font-sans font-medium text-[16px] text-forest mt-0.5">{fmtDate(cp.lastFrost)}</p>
                        </div>
                        <div>
                          <p className="font-sans text-[10px] text-sage uppercase tracking-wide">Safe to Plant</p>
                          <p className="font-sans font-medium text-[16px] text-forest mt-0.5">{fmtDate(cp.lastFrostSafe)}</p>
                        </div>
                      </div>
                      {/* Full-width first fall frost */}
                      <div className="mt-3">
                        <p className="font-sans text-[10px] text-sage uppercase tracking-wide">First Fall Frost</p>
                        <p className="font-sans font-medium text-[16px] text-forest mt-0.5">{fmtDate(cp.firstFrost)}</p>
                      </div>
                    </div>
                  )}

                  {cp.climateDescription && (
                    <p className="font-sans text-[13px] text-sage italic leading-relaxed mt-2">
                      {cp.climateDescription}
                    </p>
                  )}
                  {cp.climateDataVerified ? (
                    <p className="font-sans text-[11px] text-sage mt-1">
                      Frost dates from ERA5 climate data (1991–2020)
                    </p>
                  ) : (
                    <p className="font-sans text-[11px] mt-1" style={{ color: "#d4922a" }}>
                      ⚠ Frost dates are estimates — verify locally
                    </p>
                  )}
                  {cp.zoneDataVerified ? (
                    <p className="font-sans text-[11px] text-sage mt-0.5">
                      Zone from {cp.country === "Canada"
                        ? "Natural Resources Canada (Plant Hardiness Map)"
                        : "USDA Plant Hardiness Zone Map"}
                    </p>
                  ) : (
                    <p className="font-sans text-[11px] mt-0.5" style={{ color: "#d4922a" }}>
                      ⚠ Zone is an estimate — verify at planthardiness.gc.ca or planthardiness.ars.usda.gov
                    </p>
                  )}
                </div>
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
