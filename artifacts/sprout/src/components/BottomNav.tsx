import { useLocation, Link } from "wouter";
import { Home, Leaf, Plus, Compass, User } from "lucide-react";

const items = [
  { to: "/home", icon: Home, label: "Today" },
  { to: "/garden", icon: Leaf, label: "Garden" },
  { to: "/add-plant", icon: Plus, label: "" },
  { to: "/discover", icon: Compass, label: "Discover" },
  { to: "/settings", icon: User, label: "Profile" },
];

export default function BottomNav() {
  const [location] = useLocation();

  return (
    <nav
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] bg-cream border-t border-[#e0dbd4] z-50"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="flex items-end justify-around h-[60px] px-2">
        {items.map(({ to, icon: Icon, label }) => {
          const isAdd = label === "";
          const isActive = location === to || location.startsWith(to + "/");
          if (isAdd) {
            return (
              <Link key={to} to={to} data-testid="nav-add">
                <button
                  className="flex items-center justify-center w-11 h-11 rounded-[14px] bg-terracotta text-cream shadow-md active:scale-95 transition-transform mb-3"
                  aria-label="Add plant"
                >
                  <Icon size={22} />
                </button>
              </Link>
            );
          }
          return (
            <Link key={to} to={to} data-testid={`nav-${label.toLowerCase()}`}>
              <button className="flex flex-col items-center justify-end gap-0.5 pb-2 w-14">
                <Icon
                  size={20}
                  className={isActive ? "text-forest" : "text-sage"}
                  strokeWidth={isActive ? 2.5 : 1.8}
                />
                <span
                  className={`text-[10px] ${isActive ? "font-medium text-forest" : "font-normal text-sage"}`}
                >
                  {label}
                </span>
              </button>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
