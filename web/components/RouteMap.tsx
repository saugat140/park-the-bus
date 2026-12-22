export function RouteMap() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <svg
        className="absolute inset-y-0 right-[-10%] h-full w-[120%] max-w-none opacity-25 sm:right-0 sm:w-full sm:opacity-90"
        viewBox="0 0 800 640"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          className="route-line"
          d="M40 520 C 160 480, 200 360, 280 300 S 420 220, 500 180 S 640 80, 760 60"
          stroke="var(--route)"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <circle cx="280" cy="300" r="11" fill="var(--asphalt)" stroke="var(--signal)" strokeWidth="4" />
        <circle cx="500" cy="180" r="11" fill="var(--asphalt)" stroke="var(--signal)" strokeWidth="4" />
        <circle cx="760" cy="60" r="14" fill="var(--signal)" />
      </svg>
    </div>
  );
}
