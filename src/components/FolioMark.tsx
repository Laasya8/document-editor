interface FolioMarkProps {
  className?: string;
}

export function FolioMark({ className = "h-8 w-8" }: FolioMarkProps) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="h-[54%] w-[54%]"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 4h10l4 4v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4Z" />
        <path d="M14 4v5h5" />
        <path d="M9 13h6" />
        <path d="M9 17h4" />
      </svg>
    </div>
  );
}
