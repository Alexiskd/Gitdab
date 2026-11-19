import type { ReactNode } from "react";
import SvgIcon from "@mui/material/SvgIcon";
import type { SvgIconProps } from "@mui/material/SvgIcon";

const SLASHES = "M8.2 9.6v4.8M12 9.6v4.8M15.8 9.6v4.8";

function Baguette({ children }: { children?: ReactNode }) {
  return (
    <>
      <g transform="rotate(-45 12 12)">
        <rect x="2.5" y="8" width="19" height="8" rx="4" fill="currentColor" />
        <path
          d={SLASHES}
          transform="rotate(-45 12 12)"
          stroke="var(--bg-raise, #fff)"
          strokeWidth="1.5"
          strokeLinecap="round"
          fill="none"
        />
      </g>
      {children}
    </>
  );
}

const STROKE = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export function BaguetteCodeIcon(props: SvgIconProps) {
  return (
    <SvgIcon viewBox="0 0 24 24" {...props}>
      <Baguette>
        <path d="M9.5 10l-2.5 2.5L9.5 15m5-5 2.5 2.5L14.5 15M13.5 9l-3 6" {...STROKE} />
      </Baguette>
    </SvgIcon>
  );
}

export function BaguetteCubeIcon(props: SvgIconProps) {
  return (
    <SvgIcon viewBox="0 0 24 24" {...props}>
      <Baguette>
        <path d="M12 4.5l7.5 4.2v6.6L12 19.5l-7.5-4.2V8.7L12 4.5z M12 12.5V19.5 M4.5 8.7l7.5 3.8 7.5-3.8" {...STROKE} />
      </Baguette>
    </SvgIcon>
  );
}

export function BaguetteMergeIcon(props: SvgIconProps) {
  return (
    <SvgIcon viewBox="0 0 24 24" {...props}>
      <Baguette>
        <path d="M4.5 9h13m-3.5-3.5L17.5 9 14 12.5M19.5 15h-13M10 18.5 6.5 15 10 11.5" {...STROKE} />
      </Baguette>
    </SvgIcon>
  );
}

export function BaguetteHistoryIcon(props: SvgIconProps) {
  return (
    <SvgIcon viewBox="0 0 24 24" {...props}>
      <Baguette>
        <path d="M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm0 3.5V12l3 2" {...STROKE} />
      </Baguette>
    </SvgIcon>
  );
}

export function BaguetteClockIcon(props: SvgIconProps) {
  return <BaguetteHistoryIcon {...props} />;
}

export function BaguetteLockIcon(props: SvgIconProps) {
  return (
    <SvgIcon viewBox="0 0 24 24" {...props}>
      <Baguette>
        <path d="M7.5 10.5h9v7a1.5 1.5 0 0 1-1.5 1.5h-6a1.5 1.5 0 0 1-1.5-1.5v-7zM9.5 10.5V7.8a2.5 2.5 0 0 1 5 0v2.7M12 14v2" {...STROKE} />
      </Baguette>
    </SvgIcon>
  );
}

export function BaguetteOpenedIcon(props: SvgIconProps) {
  return (
    <SvgIcon viewBox="0 0 24 24" {...props}>
      <Baguette>
        <path d="M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm0 3.2v3.3l2.2 1.5" {...STROKE} />
      </Baguette>
    </SvgIcon>
  );
}

export function BaguetteClosedIcon(props: SvgIconProps) {
  return (
    <SvgIcon viewBox="0 0 24 24" {...props}>
      <Baguette>
        <path d="M12 6.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zm-2.5 5.7 1.8 1.8 3.7-3.7" {...STROKE} />
      </Baguette>
    </SvgIcon>
  );
}
