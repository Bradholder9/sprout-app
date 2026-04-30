import { useState } from "react";
import { format, isToday, isBefore, parseISO, startOfDay, addDays } from "date-fns";
import {
  useGetDashboardSummary,
  useGetMe,
  useListTasks,
  useCompleteTask,
  useGetStreak,
  getListTasksQueryKey,
  getGetStreakQueryKey,
  getGetDashboardSummaryQueryKey,
} from "@workspace/api-client-react";
import type { Task } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import BottomNav from "@/components/BottomNav";
import { Droplets, Sprout, Scissors, Calendar, Snowflake, Check } from "lucide-react";
import { useUser } from "@clerk/react";

function formatFrostDate(mmdd: string): string {
  if (!mmdd) return "";
  const [mm, dd] = mmdd.split("-").map(Number);
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${months[mm - 1]} ${dd}`;
}

function taskIcon(taskType: string) {
  const base = "w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0";
  switch (taskType) {
    case "watering":
      return <div className={`${base} bg-[#dbeafe]`}><Droplets size={18} className="text-[#5aaac4]" /></div>;
    case "fertilizing":
      return <div className={`${base} bg-[#fef3c7]`}><Sprout size={18} className="text-[#d4a853]" /></div>;
    case "pruning":
      return <div className={`${base} bg-[#e8f0e8]`}><Scissors size={18} className="text-forest" /></div>;
    case "frost_alert":
      return <div className={`${base} bg-[#e8f0e8]`}><Snowflake size={18} className="text-sage" /></div>;
    default:
      return <div className={`${base} bg-[#e8f0e8]`}><Calendar size={18} className="text-sage" /></div>;
  }
}

function TaskCard({ task, onComplete }: { task: Task; onComplete: (id: number) => void }) {
  const [completing, setCompleting] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const isFertilizer = task.taskType === "fertilizing";
  const isOverdue = !task.completedAt && isBefore(parseISO(task.dueDate), startOfDay(new Date()));

  const handleComplete = () => {
    setCompleting(true);
    onComplete(task.id);
  };

  if (completing) return null;

  const detail = task.taskDetail ?? "";
  // Approximate 2-line limit: show "More" toggle if text is long
  const isLong = detail.length > 80;

  return (
    <div
      className={`flex items-start gap-3 p-[14px] rounded-2xl border ${isFertilizer ? "bg-[#fffbf5] border-[#f0d5a0]" : "bg-parchment border-border-color"}`}
      data-testid={`task-card-${task.id}`}
    >
      {taskIcon(task.taskType)}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          {task.plantDisplayPhotoUrl ? (
            <img
              src={task.plantDisplayPhotoUrl}
              alt={task.plantName ?? ""}
              className="w-6 h-6 rounded-full object-cover shrink-0"
            />
          ) : null}
          <span className="font-sans font-medium text-[11px] text-sage uppercase tracking-wide truncate">
            {task.plantName}
          </span>
        </div>
        <p className={`font-sans font-medium text-sm leading-snug ${isOverdue ? "text-terracotta" : "text-forest"}`}>
          {task.taskTitle}
        </p>
        {detail && (
          <>
            <p
              className="font-sans text-[11px] text-sage mt-0.5 leading-snug"
              style={!expanded && isLong ? {
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              } : undefined}
            >
              {detail}
            </p>
            {isLong && (
              <button
                onClick={() => setExpanded((e) => !e)}
                className="font-sans text-[11px] text-sage mt-0.5 underline"
              >
                {expanded ? "Less" : "More"}
              </button>
            )}
          </>
        )}
        {task.npkNote && (
          <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[#f5e6c0] text-[#8a5e1a] font-sans font-medium text-[10px]">
            {task.npkNote}
          </span>
        )}
      </div>
      <button
        className="shrink-0 w-[22px] h-[22px] rounded-full border-[1.5px] border-[#c4e2c4] flex items-center justify-center active:scale-90 transition-transform"
        onClick={handleComplete}
        aria-label="Complete task"
        data-testid={`complete-task-${task.id}`}
      >
        <Check size={12} className="text-forest" />
      </button>
    </div>
  );
}

function streakCopy(n: number): { title: string; sub: string } {
  if (n === 0) return { title: "Start your streak today", sub: "Check off your first task" };
  if (n === 1) return { title: "You're off to a great start 🌱", sub: "Complete a task tomorrow to keep it going" };
  if (n <= 6)  return { title: "You're building momentum 🔥", sub: `You haven't missed a task in ${n} days` };
  if (n <= 13) return { title: "One week strong 💪", sub: "Your garden is loving the consistency" };
  if (n <= 29) return { title: "Two weeks without missing a beat", sub: "Your plants can tell the difference" };
  return { title: "A month of showing up for your garden 🏆", sub: `${n} days and counting` };
}

export default function Home() {
  const { user: clerkUser } = useUser();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const today = new Date();
  const todayStr = format(today, "yyyy-MM-dd");

  const { data: me } = useGetMe();
  const { data: dashboard } = useGetDashboardSummary({ query: { queryKey: getGetDashboardSummaryQueryKey() } });
  const { data: todayTasks } = useListTasks({ date: todayStr }, { query: { queryKey: getListTasksQueryKey({ date: todayStr }) } });
  const { data: streak } = useGetStreak({ query: { queryKey: getGetStreakQueryKey() } });

  const { mutate: completeTask } = useCompleteTask();

  const handleComplete = (taskId: number) => {
    completeTask(
      { taskId },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListTasksQueryKey({ date: todayStr }) });
          queryClient.invalidateQueries({ queryKey: getGetStreakQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
        },
        onError: () => toast({ title: "Something went wrong — please try again.", variant: "destructive" }),
      },
    );
  };

  const firstName = me?.firstName ?? clerkUser?.firstName ?? "there";
  const greeting = (() => {
    const h = today.getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  })();

  const dayLabel = format(today, "EEEE, MMMM d").toUpperCase();

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(startOfDay(today), i - 3);
    return {
      date: d,
      label: format(d, "EEE").toUpperCase().slice(0, 2),
      isToday: isToday(d),
      isPast: isBefore(d, startOfDay(today)),
      isFuture: !isToday(d) && !isBefore(d, startOfDay(today)),
    };
  });

  const weekActivity = dashboard?.weeklyActivity ?? [];
  const getActivity = (d: Date) => {
    const str = format(d, "yyyy-MM-dd");
    return weekActivity.find((a) => a.date === str);
  };

  const activeTasks = (todayTasks ?? []).filter((t) => !t.completedAt);
  const pendingCount = activeTasks.length;
  const streakCount = streak?.currentStreak ?? 0;
  const sc = streakCopy(streakCount);

  return (
    <div className="min-h-[100dvh] bg-cream pb-20 max-w-[480px] mx-auto">
      <div className="px-5 pt-6 pb-4">
        <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-widest">{dayLabel}</p>
        <h1 className="font-serif font-semibold text-[28px] text-forest leading-tight mt-1">
          {greeting}, {firstName}
        </h1>
        {pendingCount > 0 && (
          <p className="font-sans text-[13px] text-sage mt-1">
            {pendingCount} task{pendingCount !== 1 ? "s" : ""} need attention today
          </p>
        )}
        {me?.climateProfile && (
          <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-forest">
            <span className="font-sans text-[11px] text-cream">
              {(() => {
                const cp = me.climateProfile as { zone?: string; lastFrostSafe?: string; lastFrost?: string; growingSeasonDays?: number };
                const frostDate = cp.lastFrostSafe ?? cp.lastFrost ?? "";
                const label = frostDate ? formatFrostDate(frostDate) : null;
                return `${cp.zone ?? ""}${label ? ` · Safe to plant after ${label}` : ""} · ${cp.growingSeasonDays ?? 0} growing days`;
              })()}
            </span>
          </div>
        )}
      </div>

      {/* Weekly strip */}
      <div className="px-5 mb-5">
        <div className="flex justify-between">
          {weekDays.map(({ date, label, isToday: today_, isPast, isFuture }) => {
            const act = getActivity(date);
            const completedCount = act?.completedCount ?? 0;
            const taskCount = act?.taskCount ?? 0;
            const hasCompleted = completedCount > 0;
            const hasTasks = taskCount > 0;
            const dayNum = format(date, "d");

            // Circle styling — always shows the date number
            let circleClass = "";
            let numColor = "text-sage";

            if (today_) {
              circleClass = "bg-terracotta";
              numColor = "text-cream";
            } else if (isPast && hasCompleted) {
              circleClass = "bg-forest";
              numColor = "text-cream";
            } else if (isPast) {
              circleClass = "bg-[#e8e4de]";
              numColor = "text-[#b0aba2]";
            } else if (isFuture && hasTasks) {
              circleClass = "border-[1.5px] border-[#8aab8c]";
              numColor = "text-sage";
            } else {
              circleClass = "border border-[#e8e4de]";
              numColor = "text-[#c8c4bc]";
            }

            // Sub-label below the circle
            let sublabel: React.ReactNode = null;
            if (today_) {
              sublabel = <span className="font-sans text-[8px] text-terracotta">today</span>;
            } else if (isPast && hasCompleted) {
              sublabel = <span className="font-sans text-[8px] text-sage">done</span>;
            } else if (isFuture && hasTasks) {
              sublabel = (
                <span className="font-sans text-[8px] text-sage">
                  {taskCount} task{taskCount !== 1 ? "s" : ""}
                </span>
              );
            }

            return (
              <div key={label + date.toISOString()} className="flex flex-col items-center gap-1">
                <span className="font-sans text-[9px] uppercase text-sage">{label}</span>
                <div className={`w-7 h-7 rounded-full flex items-center justify-center ${circleClass}`}>
                  <span className={`font-sans font-medium text-[11px] ${numColor}`}>{dayNum}</span>
                </div>
                {sublabel ?? <span className="h-[12px]" />}
              </div>
            );
          })}
        </div>
      </div>

      {/* Tasks */}
      <div className="px-5 mt-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-serif font-medium text-base text-forest">Today</h2>
          {pendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#e8f0e8] text-sage font-sans text-[11px]">
              {pendingCount} tasks
            </span>
          )}
        </div>

        {activeTasks.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
              <circle cx="32" cy="22" r="14" fill="#f5e6a0" />
              <rect x="28" y="36" width="8" height="18" rx="4" fill="#2d5a3d" />
              <ellipse cx="20" cy="44" rx="14" ry="7" transform="rotate(-20 20 44)" fill="#8aab8c" />
              <ellipse cx="44" cy="40" rx="14" ry="7" transform="rotate(20 44 40)" fill="#8aab8c" />
            </svg>
            <p className="font-serif font-medium text-lg text-forest">All done for today</p>
            <p className="font-sans text-sm text-sage">Your garden is well looked after. Check back tomorrow.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {activeTasks.map((task) => (
              <TaskCard key={task.id} task={task} onComplete={handleComplete} />
            ))}
          </div>
        )}
      </div>

      {/* Streak card */}
      {streakCount > 0 && (
        <div className="mx-5 mt-6 p-4 rounded-2xl flex items-center justify-between" style={{ background: "linear-gradient(135deg, #1a3a2a, #2d5a3d)" }}>
          <div>
            <p className="font-serif font-semibold text-[32px] text-cream">{streakCount}</p>
            <div className="flex gap-1 mt-1">
              {Array.from({ length: 7 }, (_, i) => (
                <div
                  key={i}
                  className={`w-[8px] h-[10px] rounded-[4px] ${i < streakCount % 7 ? "bg-terracotta" : "bg-[#0f2218]"}`}
                />
              ))}
            </div>
          </div>
          <div className="text-right">
            <p className="font-sans text-[13px] text-sage-light">Day streak</p>
            <p className="font-sans font-medium text-[13px] text-cream mt-0.5">{sc.title}</p>
            <p className="font-sans text-[11px] text-sage mt-0.5">{sc.sub}</p>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
