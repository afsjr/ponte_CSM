export default function DashboardLoading() {
  return (
    <div className="flex flex-col gap-6 animate-pulse">
      <div className="h-24 rounded-2xl bg-gray-200/70 dark:bg-slate-800/70" />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="h-24 rounded-xl bg-gray-200/70 dark:bg-slate-800/70" />
        <div className="h-24 rounded-xl bg-gray-200/70 dark:bg-slate-800/70" />
        <div className="h-24 rounded-xl bg-gray-200/70 dark:bg-slate-800/70" />
        <div className="h-24 rounded-xl bg-gray-200/70 dark:bg-slate-800/70" />
      </div>
      <div className="h-72 rounded-xl bg-gray-200/70 dark:bg-slate-800/70" />
    </div>
  )
}
