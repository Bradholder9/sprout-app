import { useState } from "react";
import { useLocation } from "wouter";
import { useGetShoppingList, useToggleShoppingItem } from "@workspace/api-client-react";
import { ChevronLeft, ShoppingCart, Leaf, Check, ChevronDown, ChevronRight } from "lucide-react";
import BottomNav from "@/components/BottomNav";
import { useQueryClient } from "@tanstack/react-query";

interface ShoppingPlantRef {
  plant_id: number;
  plant_name: string;
  use_for?: string;
  frequency?: string | null;
  amount_per_plant?: string | null;
}

interface ShoppingItemData {
  id: string;
  category: string;
  product_type: string;
  npk: string | null;
  urgency: "now" | "soon" | "later";
  season: string;
  application_method: string | null;
  rationale: string | null;
  organic_alternatives: string[];
  data_source: string;
  plants: ShoppingPlantRef[];
  checked: boolean;
}

interface ShoppingListData {
  current_season: string;
  next_season: string;
  sections: {
    buy_now: ShoppingItemData[];
    buy_soon: ShoppingItemData[];
    plan_ahead: ShoppingItemData[];
  };
  total_items: number;
  generated_at: string;
}

const URGENCY_CONFIG = {
  now: { label: "Buy Now", color: "#c4622d", bg: "#fdf0e8", border: "#f0c0a0" },
  soon: { label: "Buy Soon", color: "#8a5e1a", bg: "#fef9ec", border: "#f0dca0" },
  later: { label: "Plan Ahead", color: "#1a3a2a", bg: "#e8f0e8", border: "#c0d8c0" },
};

function SourceBadge({ source }: { source: string }) {
  if (!source || source === "claude") return null;
  const colors: Record<string, string> = {
    tag: "#1a3a2a", perenual: "#2563eb", trefle: "#7c3aed", climate: "#0891b2",
  };
  const color = colors[source] ?? "#8aab8c";
  return (
    <span
      className="inline-block px-1.5 py-0.5 rounded font-sans text-[9px] font-medium"
      style={{ background: color + "18", color }}
    >
      {source === "tag" ? "From tag" : source.charAt(0).toUpperCase() + source.slice(1)}
    </span>
  );
}

function ShoppingItem({ item, onToggle }: { item: ShoppingItemData; onToggle: (id: string, checked: boolean) => void }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className={`rounded-2xl border transition-opacity ${item.checked ? "opacity-50" : ""}`}
      style={{ background: "#fafaf7", borderColor: "#e2ddd6" }}
    >
      <div className="flex items-start gap-3 p-4">
        {/* Checkbox */}
        <button
          onClick={() => onToggle(item.id, !item.checked)}
          className="shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 transition-colors"
          style={{
            borderColor: item.checked ? "#8aab8c" : "#c4d4c4",
            background: item.checked ? "#8aab8c" : "transparent",
          }}
        >
          {item.checked && <Check size={11} className="text-white" />}
        </button>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className={`font-sans font-medium text-sm ${item.checked ? "line-through text-sage" : "text-forest"}`}>
                {item.product_type}
              </p>
              {item.npk && (
                <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-[#f5e6c0] text-[#8a5e1a] font-sans font-medium text-[10px]">
                  NPK {item.npk}
                </span>
              )}
            </div>
            <button
              onClick={() => setExpanded(v => !v)}
              className="shrink-0 p-0.5 text-sage"
            >
              {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </button>
          </div>

          {/* Plants using this */}
          <div className="flex flex-wrap gap-1 mt-2">
            {item.plants.slice(0, 3).map((p) => (
              <span key={p.plant_id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#e8f0e8] font-sans text-[10px] text-forest">
                <Leaf size={9} />
                {p.plant_name}
              </span>
            ))}
            {item.plants.length > 3 && (
              <span className="px-2 py-0.5 rounded-full bg-[#e8f0e8] font-sans text-[10px] text-sage">
                +{item.plants.length - 3} more
              </span>
            )}
          </div>

          <div className="mt-1.5">
            <SourceBadge source={item.data_source} />
          </div>
        </div>
      </div>

      {/* Expanded details */}
      {expanded && (
        <div className="px-4 pb-4 border-t border-[#e2ddd6] pt-3 flex flex-col gap-2">
          {item.application_method && (
            <div>
              <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wide">How to apply</p>
              <p className="font-sans text-[12px] text-forest mt-0.5">{item.application_method}</p>
            </div>
          )}
          {item.rationale && (
            <div>
              <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wide">Why</p>
              <p className="font-sans text-[12px] text-sage mt-0.5 italic">{item.rationale}</p>
            </div>
          )}
          {item.organic_alternatives.length > 0 && (
            <div>
              <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wide">Organic options</p>
              <div className="flex flex-wrap gap-1 mt-1">
                {item.organic_alternatives.map((alt, i) => (
                  <span key={i} className="px-2 py-0.5 bg-[#d4e6d5] rounded-full font-sans text-[10px] text-forest">{alt}</span>
                ))}
              </div>
            </div>
          )}
          {item.plants.map((p) => p.amount_per_plant && (
            <p key={p.plant_id} className="font-sans text-[11px] text-sage">
              {p.plant_name}: {p.amount_per_plant} · {p.frequency}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function SectionGroup({ urgency, items, onToggle }: {
  urgency: "now" | "soon" | "later";
  items: ShoppingItemData[];
  onToggle: (id: string, checked: boolean) => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const config = URGENCY_CONFIG[urgency];
  if (!items.length) return null;

  const unchecked = items.filter(i => !i.checked).length;

  return (
    <div className="mb-5">
      <button
        onClick={() => setCollapsed(v => !v)}
        className="w-full flex items-center justify-between mb-3"
      >
        <div className="flex items-center gap-2">
          <span
            className="px-3 py-1 rounded-full font-sans font-medium text-[12px]"
            style={{ background: config.bg, color: config.color, border: `1px solid ${config.border}` }}
          >
            {config.label}
          </span>
          <span className="font-sans text-[12px] text-sage">{unchecked} item{unchecked !== 1 ? "s" : ""}</span>
        </div>
        {collapsed ? <ChevronRight size={16} className="text-sage" /> : <ChevronDown size={16} className="text-sage" />}
      </button>
      {!collapsed && (
        <div className="flex flex-col gap-2">
          {items.map((item) => (
            <ShoppingItem key={item.id} item={item} onToggle={onToggle} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function Shopping() {
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const { data, isLoading } = useGetShoppingList();
  const { mutate: toggleItem } = useToggleShoppingItem();

  // Optimistic toggle
  const handleToggle = (itemId: string, checked: boolean) => {
    toggleItem(
      { data: { item_id: itemId, checked } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["getShoppingList"] });
        },
      }
    );
  };

  const list = data?.shopping_list as ShoppingListData | null | undefined;

  return (
    <div className="min-h-[100dvh] bg-cream pb-20 max-w-[480px] mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 pt-6 pb-4">
        <button onClick={() => navigate("/garden")} data-testid="back-button">
          <ChevronLeft size={24} className="text-forest" />
        </button>
        <div className="flex-1">
          <h1 className="font-serif font-semibold text-[24px] text-forest">Shopping List</h1>
          {list && (
            <p className="font-sans text-[12px] text-sage">
              {list.total_items} item{list.total_items !== 1 ? "s" : ""} · {list.current_season} season
            </p>
          )}
        </div>
        <ShoppingCart size={22} className="text-terracotta shrink-0" />
      </div>

      <div className="px-5">
        {isLoading ? (
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 bg-parchment rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : !list ? (
          <div className="flex flex-col items-center gap-4 py-16 text-center">
            <div className="w-16 h-16 rounded-full bg-[#e8f0e8] flex items-center justify-center">
              <ShoppingCart size={28} className="text-sage" />
            </div>
            <div>
              <p className="font-serif font-medium text-lg text-forest">No shopping needed yet</p>
              <p className="font-sans text-sm text-sage mt-1">
                Add plants and generate care schedules to see what supplies to buy.
              </p>
            </div>
            <button
              onClick={() => navigate("/garden")}
              className="px-6 py-2.5 rounded-full bg-forest text-cream font-sans text-sm font-medium"
            >
              Go to Garden
            </button>
          </div>
        ) : list.total_items === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <p className="font-serif font-medium text-lg text-forest">You're all stocked up!</p>
            <p className="font-sans text-sm text-sage">No purchases needed right now.</p>
          </div>
        ) : (
          <>
            <SectionGroup urgency="now" items={list.sections.buy_now} onToggle={handleToggle} />
            <SectionGroup urgency="soon" items={list.sections.buy_soon} onToggle={handleToggle} />
            <SectionGroup urgency="later" items={list.sections.plan_ahead} onToggle={handleToggle} />
          </>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
