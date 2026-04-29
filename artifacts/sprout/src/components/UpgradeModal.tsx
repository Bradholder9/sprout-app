import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useJoinWaitlist } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";

interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
}

export default function UpgradeModal({ open, onClose }: UpgradeModalProps) {
  const [email, setEmail] = useState("");
  const [joined, setJoined] = useState(false);
  const { mutate: joinWaitlist, isPending } = useJoinWaitlist();
  const { toast } = useToast();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    joinWaitlist(
      { data: { email } },
      {
        onSuccess: () => setJoined(true),
        onError: () =>
          toast({ title: "Something went wrong — please try again.", variant: "destructive" }),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-[340px] rounded-2xl bg-cream border border-terracotta p-6">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl text-forest">
            Your garden is growing
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-sage font-sans mt-2">
          You've reached the limit of 5 plants on the free plan. Join the waitlist for Sprout
          Premium to unlock unlimited plants, advanced care schedules, and more.
        </p>
        {joined ? (
          <p className="mt-4 text-sm text-forest-mid font-sans font-medium">
            You're on the list! We'll be in touch soon.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="your@email.com"
              className="w-full px-4 py-3 rounded-xl border border-border-color bg-cream text-forest text-sm font-sans outline-none focus:border-terracotta"
              data-testid="waitlist-email"
            />
            <button
              type="submit"
              disabled={isPending || !email}
              className="w-full h-12 rounded-[14px] bg-terracotta text-cream text-sm font-sans font-medium active:scale-[0.97] transition-transform disabled:opacity-60"
              data-testid="waitlist-submit"
            >
              {isPending ? "Joining..." : "Join the waitlist"}
            </button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
