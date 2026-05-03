import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
}

const FEATURES = [
  "Unlimited plants",
  "Advanced AI care schedules",
  "Garden map with bed zones",
  "Priority support",
];

export default function UpgradeModal({ open, onClose }: UpgradeModalProps) {
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-[340px] rounded-2xl bg-cream border border-terracotta p-6">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl text-forest">
            Upgrade to Premium
          </DialogTitle>
        </DialogHeader>

        <DialogDescription className="text-sm text-sage font-sans mt-2">
          You've reached the free plan limit of 5 plants. Upgrade to Sprout Premium for unlimited plants and more.
        </DialogDescription>

        <ul className="mt-4 flex flex-col gap-2">
          {FEATURES.map((f) => (
            <li key={f} className="flex items-center gap-2 text-sm text-forest font-sans">
              <span className="text-terracotta">✦</span>
              {f}
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-col gap-2">
          <a
            href="mailto:hello@sprout.app?subject=Sprout%20Premium"
            className="w-full h-12 rounded-[14px] bg-terracotta text-cream text-sm font-sans font-medium flex items-center justify-center active:scale-[0.97] transition-transform"
            onClick={onClose}
          >
            Get Premium
          </a>
          <button
            onClick={onClose}
            className="w-full h-10 rounded-[14px] text-sage text-sm font-sans"
          >
            Maybe later
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
