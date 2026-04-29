import { useState } from "react";
import { useGetMe, useUpdateMe, useGenerateClimateProfile, useJoinWaitlist, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useClerk } from "@clerk/clerk-react";
import BottomNav from "@/components/BottomNav";
import { ChevronRight } from "lucide-react";

export default function Settings() {
  const { data: me, isLoading } = useGetMe({ query: { queryKey: getGetMeQueryKey() } });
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
    return <div className="min-h-[100dvh] bg-cream flex items-center justify-center max-w-[480px] mx-auto">
      <div className="animate-pulse w-8 h-8 rounded-full bg-sage-light" />
    </div>;
  }

  return (
    <div className="min-h-[100dvh] bg-cream pb-24 max-w-[480px] mx-auto">
      <div className="px-5 pt-6 pb-4">
        <h1 className="font-serif font-semibold text-[26px] text-forest">Settings</h1>
      </div>

      <div className="px-5 flex flex-col gap-6">
        {/* Your garden */}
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
                    {generatingClimate ? "..." : "Save"}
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
                <p className="font-sans text-[11px] text-sage">
                  {me.climateProfile.zone} · {me.climateProfile.growingSeasonDays} growing days
                </p>
                <p className="font-sans text-[11px] text-sage mt-0.5 italic">{me.climateProfile.climateDescription}</p>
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
                {updating ? "..." : "Save"}
              </button>
            </div>
          </div>
        </section>

        {/* Account */}
        <section>
          <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wider mb-3">Account</p>
          <div className="bg-parchment rounded-2xl border border-border-color overflow-hidden">
            <div className="p-4">
              <p className="font-sans text-[11px] text-sage uppercase tracking-wide mb-1">Email</p>
              <p className="font-sans text-sm text-forest">{me?.email ?? "—"}</p>
            </div>
            <div className="border-t border-border-color">
              <button
                onClick={() => signOut()}
                className="w-full p-4 text-left font-sans text-sm text-terracotta"
                data-testid="sign-out"
              >
                Sign out
              </button>
            </div>
          </div>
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
                <p className="font-sans text-sm text-forest-mid font-medium">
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
                    {joiningWaitlist ? "Joining..." : "Join the waitlist"}
                  </button>
                </form>
              )}
            </div>
          </section>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
