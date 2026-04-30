import { useState } from "react";
import { useLocation } from "wouter";
import { useGenerateClimateProfile, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, Search } from "lucide-react";
import { CANADIAN_PROVINCES, US_STATES } from "@/data/locations";

interface ClimateResult {
  zone: string;
  lastFrost: string | null;
  firstFrost: string | null;
  climateDescription: string;
  growingSeasonDays: number;
  displayName?: string;
  formattedAddress?: string;
  frostFree?: boolean;
}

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

function GrowingPlantSVG() {
  return (
    <svg width="80" height="80" viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <style>{`
        @keyframes stemPulse { 0%, 100% { clip-path: inset(20% 0 0 0); } 50% { clip-path: inset(0 0 0 0); } }
        @keyframes leafPulse { 0%, 100% { transform: scale(0.8); } 50% { transform: scale(1); } }
        .stem-anim { animation: stemPulse 1.5s ease-in-out infinite; }
        .leaf-anim { animation: leafPulse 1.5s ease-in-out infinite; }
      `}</style>
      <g className="stem-anim">
        <rect x="37" y="20" width="6" height="45" rx="3" fill="#1a3a2a" />
      </g>
      <g className="leaf-anim" style={{ transformOrigin: "40px 40px" }}>
        <ellipse cx="25" cy="38" rx="15" ry="8" transform="rotate(-25 25 38)" fill="#8aab8c" />
        <ellipse cx="55" cy="30" rx="15" ry="8" transform="rotate(25 55 30)" fill="#8aab8c" />
      </g>
      <ellipse cx="40" cy="65" rx="14" ry="4" fill="#e8f0e8" />
    </svg>
  );
}

function fmtDate(mmdd: string | null | undefined): string {
  if (!mmdd) return "";
  const [mm, dd] = mmdd.split("-").map(Number);
  const m = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${m[mm - 1]} ${dd}`;
}

export default function Onboarding() {
  const [step, setStep] = useState(1);
  const [country, setCountry] = useState<"Canada" | "United States">("Canada");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [climate, setClimate] = useState<ClimateResult | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const { mutate: generateClimate, isPending: climateLoading } = useGenerateClimateProfile();

  const regions = country === "Canada" ? CANADIAN_PROVINCES : US_STATES;
  const selectedRegion = regions.find((r) => r.code === province);
  const canSubmit = city.trim().length >= 2 && province !== "";

  const handleCountryToggle = (c: "Canada" | "United States") => {
    setCountry(c);
    setProvince("");
  };

  const handleClimateSubmit = () => {
    if (!canSubmit) return;
    setLocationError(null);
    generateClimate(
      { data: { city: city.trim(), provinceOrState: selectedRegion?.name ?? province, country } },
      {
        onSuccess: (data) => {
          setClimate(data as ClimateResult);
          queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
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
        <div className="w-full flex flex-col gap-6 animate-in fade-in duration-300 py-8">
          <div>
            <h2 className="font-serif font-semibold text-2xl text-forest">
              Where does your garden grow?
            </h2>
            <p className="font-sans font-normal text-[14px] text-sage mt-2 leading-relaxed">
              Tell us your city and we'll build schedules that work for your actual climate — not a generic one.
            </p>
          </div>

          {/* Loading state */}
          {climateLoading && (
            <div className="flex flex-col items-center gap-4 py-8">
              <GrowingPlantSVG />
              <p className="font-serif font-medium text-[18px] text-forest">Building your climate profile</p>
              <p className="font-sans text-[13px] text-sage">
                Finding your growing conditions in {city}, {selectedRegion?.code ?? province}…
              </p>
            </div>
          )}

          {/* Success state */}
          {!climateLoading && climate && (
            <div className="flex flex-col gap-4">
              <div className="p-5 rounded-[16px] bg-cream border-[1.5px] border-forest text-center">
                <p className="font-serif font-medium text-[22px] text-forest">
                  {climate.displayName ?? `${city}, ${selectedRegion?.code ?? province}`}
                </p>
                <p className="font-sans text-[13px] text-sage mt-1">
                  Zone {climate.zone} · {climate.growingSeasonDays} growing days
                </p>
                {climate.frostFree ? (
                  <p className="font-sans text-[12px] text-sage italic mt-2">Frost-free growing zone 🌴</p>
                ) : (
                  <p className="font-sans text-[12px] text-sage italic mt-2 leading-relaxed">
                    {climate.climateDescription}
                  </p>
                )}
                {climate.formattedAddress && (
                  <p className="font-sans text-[11px] text-sage mt-3 border-t border-[#e8e4de] pt-3">
                    Based on: {climate.formattedAddress}
                  </p>
                )}
              </div>
              <button
                type="button"
                className="w-full h-[52px] rounded-[14px] bg-terracotta text-cream font-sans font-medium text-sm active:scale-[0.97] transition-transform"
                onClick={() => setStep(3)}
                data-testid="climate-confirm"
              >
                That's my garden →
              </button>
              <button
                type="button"
                className="font-sans text-[13px] text-sage underline text-center"
                onClick={() => setClimate(null)}
              >
                That's not right — try again
              </button>
            </div>
          )}

          {/* Form state */}
          {!climateLoading && !climate && (
            <div className="flex flex-col gap-5">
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

              {/* City input */}
              <div className="flex flex-col gap-1.5">
                <label className="font-sans text-[11px] text-sage uppercase tracking-widest">Your City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Paris"
                  className="w-full px-4 py-4 text-forest text-base font-sans bg-cream border-[1.5px] border-forest rounded-[12px] outline-none focus:border-terracotta placeholder-sage"
                  data-testid="city-input"
                />
              </div>

              {/* Province / State grid */}
              <div className="flex flex-col gap-1.5">
                <label className="font-sans text-[11px] text-sage uppercase tracking-widest">
                  {country === "Canada" ? "Province" : "State"}
                </label>
                <div
                  className="grid grid-cols-3 gap-2 overflow-y-auto pr-1"
                  style={{ maxHeight: 200 }}
                >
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
                  <p className="font-sans text-[12px] text-sage mt-0.5">{selectedRegion.name}</p>
                )}
              </div>

              {locationError && (
                <p className="font-sans text-[14px] text-terracotta">{locationError}</p>
              )}

              <button
                type="button"
                onClick={handleClimateSubmit}
                disabled={!canSubmit}
                className="w-full h-[52px] rounded-[14px] font-sans font-medium text-[16px] transition-colors"
                style={
                  canSubmit
                    ? { background: "#c4622d", color: "#fff" }
                    : { background: "#e8e4de", color: "#8aab8c" }
                }
                data-testid="climate-submit"
              >
                Build my climate profile →
              </button>
            </div>
          )}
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
