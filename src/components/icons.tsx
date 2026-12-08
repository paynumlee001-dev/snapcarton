interface IconProps {
  size?: number
  strokeWidth?: number
}

const base = (size = 18, strokeWidth = 1.8) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false,
})

export function CartMarkIcon({ size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      <path
        d="M3 4.5h2.1l2.2 10.2a1.8 1.8 0 0 0 1.76 1.4h7.9a1.8 1.8 0 0 0 1.76-1.4L20 8H6.1"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="9.4" cy="19.4" r="1.35" fill="currentColor" />
      <circle cx="17" cy="19.4" r="1.35" fill="currentColor" />
      <path d="M13.2 3.1l.55 1.75L15.5 5.4l-1.75.55-.55 1.75-.55-1.75L10.9 5.4l1.75-.55z" fill="currentColor" />
    </svg>
  )
}

export function SparkIcon({ size = 16 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 3.5l1.6 4.4L18 9.5l-4.4 1.6L12 15.5l-1.6-4.4L6 9.5l4.4-1.6z" />
      <path d="M18.5 15.5l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z" />
    </svg>
  )
}

export function UploadIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 16V4.5" />
      <path d="M8 8.5l4-4 4 4" />
      <path d="M4.5 15.5v2.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2.5" />
    </svg>
  )
}

export function PlusIcon({ size = 16 }: IconProps) {
  return (
    <svg {...base(size, 2)}>
      <path d="M12 5.5v13M5.5 12h13" />
    </svg>
  )
}

export function MinusIcon({ size = 16 }: IconProps) {
  return (
    <svg {...base(size, 2)}>
      <path d="M5.5 12h13" />
    </svg>
  )
}

export function CheckIcon({ size = 16 }: IconProps) {
  return (
    <svg {...base(size, 2.2)}>
      <path d="M5 12.5l4.4 4.4L19 7" />
    </svg>
  )
}

export function CopyIcon({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <rect x="9" y="9" width="11" height="11" rx="2.2" />
      <path d="M15 6.2V5.2A1.2 1.2 0 0 0 13.8 4H5.2A1.2 1.2 0 0 0 4 5.2v8.6A1.2 1.2 0 0 0 5.2 15h1" />
    </svg>
  )
}

export function DownloadIcon({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 4v10" />
      <path d="M8 10.4l4 4 4-4" />
      <path d="M4.8 17.2v1.4a1.4 1.4 0 0 0 1.4 1.4h11.6a1.4 1.4 0 0 0 1.4-1.4v-1.4" />
    </svg>
  )
}

export function XIcon({ size = 16 }: IconProps) {  return (
    <svg {...base(size, 2)}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

export function TrashIcon({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M4.5 7h15" />
      <path d="M9 7V5.2A1.2 1.2 0 0 1 10.2 4h3.6A1.2 1.2 0 0 1 15 5.2V7" />
      <path d="M6.3 7l.8 11.1A2 2 0 0 0 9.1 20h5.8a2 2 0 0 0 2-1.9L17.7 7" />
    </svg>
  )
}

export function PencilIcon({ size = 14 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M4.5 19.5h3.2L19 8.2a2 2 0 0 0 0-2.8l-.4-.4a2 2 0 0 0-2.8 0L4.5 16.3z" />
    </svg>
  )
}

export function KeyIcon({ size = 16 }: IconProps) {
  return (
    <svg {...base(size)}>
      <circle cx="8" cy="15.8" r="3.2" />
      <path d="M10.4 13.4L19 4.8" />
      <path d="M16.2 7.6l2 2M18.4 5.4l2 2" />
    </svg>
  )
}

export function GithubIcon({ size = 17 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden focusable="false">
      <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.15-1.11-1.46-1.11-1.46-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.89 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.6 9.6 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2z" />
    </svg>
  )
}

export function LockIcon({ size = 14 }: IconProps) {
  return (
    <svg {...base(size)}>
      <rect x="4.8" y="10.5" width="14.4" height="9" rx="2" />
      <path d="M8.4 10.5V8a3.6 3.6 0 0 1 7.2 0v2.5" />
    </svg>
  )
}

export function ImageIcon({ size = 20 }: IconProps) {
  return (
    <svg {...base(size)}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <circle cx="9" cy="9.6" r="1.6" />
      <path d="M4.2 17l4.6-4.4a1.8 1.8 0 0 1 2.5 0l3.2 3.1 1.6-1.5a1.8 1.8 0 0 1 2.5 0l1.6 1.6" />
    </svg>
  )
}

export function InfoIcon({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5.2M12 8.2v.1" />
    </svg>
  )
}

export function WarningIcon({ size = 15 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 4.5l8.2 14.2a1 1 0 0 1-.87 1.5H4.67a1 1 0 0 1-.87-1.5z" />
      <path d="M12 9.5v4.2M12 16.8v.1" />
    </svg>
  )
}

export function ScanIcon({ size = 20 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5" />
      <path d="M4 12h16" />
    </svg>
  )
}
