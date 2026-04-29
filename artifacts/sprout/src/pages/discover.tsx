import BottomNav from "@/components/BottomNav";
import { Compass } from "lucide-react";

export default function Discover() {
  return (
    <div className="min-h-[100dvh] bg-cream pb-20 max-w-[480px] mx-auto">
      <div className="px-5 pt-6 pb-4">
        <h1 className="font-serif font-semibold text-[26px] text-forest">Discover</h1>
      </div>
      <div className="flex flex-col items-center gap-3 py-16 text-center px-5">
        <Compass size={48} className="text-sage" />
        <p className="font-serif font-medium text-lg text-forest">Coming soon</p>
        <p className="font-sans text-sm text-sage">Plant guides and seasonal inspiration are on their way.</p>
      </div>
      <BottomNav />
    </div>
  );
}
