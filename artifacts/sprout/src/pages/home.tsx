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
import { useUser } from "@clerk/clerk-react";

function taskIcon(taskType: string) {
  const base = "w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0";
  switch (taskType) {
    case "watering":
      return <div className={`${base} bg-water-blue`}><Droplets size={18} className="text-blue-500" /></div>;
    case "fertilizing":
      return <div className={`${base} bg-feed-amber`}><Sprout size={18} className="text-amber" /></div>;
    case "pruning":
      return <div className={`${base} bg-prune-green`}><Scissors size={18} className="text-forest-mid" /></div>;
    case "frost_alert":
      return <div className={`${base} bg-sage-light`}><Snowflake size={18} className="text-sage" /></div>;
    default:
      return <div className={`${base} bg-sage-light`}><Calendar size={18} className="text-sage" /></div>;
  }
}

function TaskCard({ task, onComplete }: { task: Task; onComplete: (id: number) => void }) {
  const [completing, setCompleting] = useState(false);
  const isFertilizer = task.taskType === "fertilizing";
  const isOverdue = !task.completedAt && isBefore(parseISO(task.dueDate), startOfDay(new Date()));

  const handleComplete = () => {
    setCompleting(true);
    onComplete(task.id);
  };

  if (completing) return null;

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
        {task.taskDetail && (
          <p className="font-sans text-[11px] text-sage mt-0.5 leading-snug">{task.taskDetail}</p>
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
        <Check size={12} className="text-forest-mid" />
      </button>
    </div>
  );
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
    };
  });

  const weekActivity = dashboard?.weeklyActivity ?? [];
  const getActivity = (d: Date) => {
    const str = format(d, "yyyy-MM-dd");
    return weekActivity.find((a) => a.date === str);
  };

  const activeTasks = (todayTasks ?? []).filter((t) => !t.completedAt);
  const pendingCount = activeTasks.length;

  return (
    <div className="min-h-[100dvh] bg-cream pb-20 max-w-[480px] mx-auto">
      <div className="px-5 pt-6 pb-4">
        <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-widest">{dayLabel}</p>
        <h1 className="font-serif font-semibold text-[28px] text-forest leading-tight mt-1">
          {greeting}, {firstName}.
        </h1>
        {pendingCount > 0 && (
          <p className="font-sans text-[13px] text-sage mt-1">
            {pendingCount} task{pendingCount !== 1 ? "s" : ""} need attention today
          </p>
        )}
        {me?.climateProfile && (
          <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-forest">
            <span className="font-sans text-[11px] text-cream">
              {me.climateProfile.zone} · Frost {me.climateProfile.firstFrost} · {me.climateProfile.growingSeasonDays} growing days
            </span>
          </div>
        )}
      </div>

      {/* Weekly strip */}
      <div className="px-5 mb-5">
        <div className="flex justify-between">
          {weekDays.map(({ date, label, isToday: today_, isPast }) => {
            const act = getActivity(date);
            const completed = (act?.completedCount ?? 0) > 0;
            const count = act?.taskCount ?? 0;
            return (
              <div key={label + date.toISOString()} className="flex flex-col items-center gap-1">
                <span className="font-sans text-[9px] uppercase text-sage">{label}</span>
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-sans font-medium
                    ${today_ ? "bg-terracotta text-cream" : isPast && completed ? "bg-forest text-cream" : "border border-border-color text-sage"}`}
                >
                  {today_ ? String(count) : isPast && completed ? <Check size={12} /> : count > 0 ? String(count) : ""}
                </div>
                {today_ && <span className="font-sans text-[8px] text-terracotta">today</span>}
              </div>
            );
          })}
        </div>
      </div>

      {/* Tasks */}
      <div className="px-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-serif font-medium text-base text-forest">Today</h2>
          {pendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-sage-light text-sage font-sans text-[11px]">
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
            <p className="font-serif font-medium text-lg text-forest">All done for today.</p>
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
      {streak && streak.currentStreak > 0 && (
        <div className="mx-5 mt-6 p-4 rounded-2xl flex items-center justify-between" style={{ background: "linear-gradient(135deg, #1a3a2a, #2d5a3d)" }}>
          <div>
            <p className="font-serif font-semibold text-[32px] text-cream">{streak.currentStreak}</p>
            <div className="flex gap-1 mt-1">
              {Array.from({ length: 7 }, (_, i) => (
                <div
                  key={i}
                  className={`w-[8px] h-[10px] rounded-[4px] ${i < streak.currentStreak % 7 ? "bg-terracotta" : "bg-[#0f2218]"}`}
                />
              ))}
            </div>
          </div>
          <div className="text-right">
            <p className="font-sans text-[13px] text-sage">Day streak</p>
            <p className="font-sans text-[11px] text-sage mt-1">Keep it up!</p>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
