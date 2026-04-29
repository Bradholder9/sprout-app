import { useState } from "react";
import { useLocation } from "wouter";
import { useGenerateClimateProfile, useListPlants, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Camera, Search } from "lucide-react";

function SproutSVG() {
  return (
    <svg width="120" height="120" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
      <style>{`
        @keyframes stemGrow { from { clip-path: inset(100% 0 0 0); } to { clip-path: inset(0 0 0 0); } }
        @keyframes leafLeft { from { transform-origin: 60px 55px; transform: rotate(-60deg) scale(0); } to { transform-origin: 60px 55px; transform: rotate(0deg) scale(1); } }
        @keyframes leafRight { from { transform-origin: 60px 45px; transform: rotate(60deg) scale(0); } to { transform-origin: 60px 45px; transform: rotate(0deg) scale(1); } }
        .stem { animation: stemGrow 1s ease-out 0.2s both; }
        .leaf-left { animation: leafLeft 0.7s ease-out 1s both; }
        .leaf-right { animation: leafRight 0.7s ease-out 1.3s both; }
      `}</style>
      <g className="stem">
        <rect x="56" y="30" width="8" height="65" rx="4" fill="#1a3a2a" />
      </g>
      <ellipse className="leaf-left" cx="38" cy="55" rx="22" ry="12" transform="rotate(-30 38 55)" fill="#2d5a3d" />
      <ellipse className="leaf-right" cx="82" cy="45" rx="22" ry="12" transform="rotate(30 82 45)" fill="#2d5a3d" />
      <circle cx="60" cy="95" rx="18" ry="6" fill="#e8f0e8" />
    </svg>
  );
}

function LeafPulse() {
  return (
    <svg className="animate-pulse" width="24" height="24" viewBox="0 0 24 24" fill="none">
      <path d="M12 2C6 2 2 8 2 14c0 4 3 7 6 8 1-2 2-4 4-5.5C14 18 15 20 16 22c3-1 6-4 6-8C22 8 18 2 12 2z" fill="#8aab8c" />
    </svg>
  );
}

export default function Onboarding() {
  const [step, setStep] = useState(1);
  const [postalCode, setPostalCode] = useState("");
  const [climate, setClimate] = useState<null | { zone: string; firstFrost: string; lastFrost: string; climateDescription: string; growingSeasonDays: number }>(null);
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { mutate: generateClimate, isPending: climateLoading, isError: climateError } = useGenerateClimateProfile();

  const handleClimateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!postalCode.trim()) return;
    generateClimate(
      { data: { postalCode: postalCode.trim() } },
      {
        onSuccess: (data) => {
          setClimate(data);
          queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
        },
        onError: () => {
          toast({
            title: "We didn't recognise that code — double-check it and try again.",
            variant: "destructive",
          });
        },
      },
    );
  };

  return (
    <div className="min-h-[100dvh] bg-cream flex flex-col items-center justify-center px-6 max-w-[480px] mx-auto">
      {step === 1 && (
        <div className="flex flex-col items-center gap-6 text-center animate-in fade-in duration-300">
          <SproutSVG />
          <h1 className="font-serif font-semibold text-[32px] text-forest leading-tight">
            Your garden, your climate, your schedule.
          </h1>
          <p className="font-sans font-normal text-[15px] text-sage leading-relaxed">
            Sprout learns your local growing conditions and tells you exactly what to do, when.
          </p>
          <button
            className="w-full h-[52px] rounded-[14px] bg-terracotta text-cream font-sans font-medium text-sm active:scale-[0.97] transition-transform mt-4"
            onClick={() => setStep(2)}
            data-testid="onboarding-start"
          >
            Get started →
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="w-full flex flex-col gap-6 animate-in fade-in duration-300">
          <h2 className="font-serif font-semibold text-2xl text-forest">
            Where does your garden grow?
          </h2>
          <form onSubmit={handleClimateSubmit} className="flex flex-col gap-4">
            <input
              type="text"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder="e.g. M5V 2T6 or 90210"
              className="w-full px-4 py-4 text-forest text-base font-sans bg-cream border-[1.5px] border-forest rounded-[12px] outline-none focus:border-terracotta placeholder-sage"
              data-testid="postal-code-input"
            />
            {climateError && !climateLoading && (
              <p className="text-terracotta text-sm font-sans">
                We didn't recognise that code — double-check and try again
              </p>
            )}
            {!climate ? (
              <button
                type="submit"
                disabled={climateLoading || !postalCode.trim()}
                className="w-full h-[52px] rounded-[14px] bg-terracotta text-cream font-sans font-medium text-sm active:scale-[0.97] transition-transform disabled:opacity-60 flex items-center justify-center gap-2"
                data-testid="climate-submit"
              >
                {climateLoading ? (
                  <>
                    <LeafPulse />
                    <span>Learning your climate...</span>
                  </>
                ) : (
                  "Find my garden →"
                )}
              </button>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="p-4 rounded-[14px] bg-parchment border border-border-color">
                  <p className="font-sans font-medium text-sm text-forest">{climate.zone}</p>
                  <p className="font-sans text-[13px] text-sage mt-1">{climate.climateDescription}</p>
                  <div className="mt-3 flex gap-4 text-xs font-sans text-sage">
                    <span>First frost: <span className="text-forest">{climate.firstFrost}</span></span>
                    <span>Last frost: <span className="text-forest">{climate.lastFrost}</span></span>
                  </div>
                  <p className="mt-1 text-xs font-sans text-sage">Growing season: <span className="text-forest">{climate.growingSeasonDays} days</span></p>
                </div>
                <button
                  type="button"
                  className="w-full h-[52px] rounded-[14px] bg-terracotta text-cream font-sans font-medium text-sm active:scale-[0.97] transition-transform"
                  onClick={() => setStep(3)}
                  data-testid="climate-confirm"
                >
                  That's my garden →
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {step === 3 && (
        <div className="w-full flex flex-col gap-6 animate-in fade-in duration-300">
          <h2 className="font-serif font-semibold text-2xl text-forest">
            Add your first plant
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <button
              className="flex flex-col items-center justify-center gap-2 p-5 rounded-[14px] bg-parchment border border-border-color active:scale-[0.97] transition-transform"
              onClick={() => navigate("/add-plant?mode=scan")}
              data-testid="onboarding-scan"
            >
              <Camera size={28} className="text-sage" />
              <span className="font-sans font-medium text-sm text-forest">Scan tag</span>
            </button>
            <button
              className="flex flex-col items-center justify-center gap-2 p-5 rounded-[14px] bg-parchment border border-border-color active:scale-[0.97] transition-transform"
              onClick={() => navigate("/add-plant?mode=search")}
              data-testid="onboarding-search"
            >
              <Search size={28} className="text-sage" />
              <span className="font-sans font-medium text-sm text-forest">Search by name</span>
            </button>
          </div>
          <p className="text-center font-sans text-[12px] text-sage">
            You can always add more plants later
          </p>
        </div>
      )}
    </div>
  );
}
