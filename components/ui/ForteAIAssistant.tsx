"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import ForteAIChatPanel from "@/components/ui/ForteAIChatPanel";
import { isAutomatedAudit } from "@/lib/audit";
import {
  buildFallbackReply,
  MAX_AI_REQUESTS_PER_SESSION,
  MAX_HISTORY_ITEM_CHARS,
  MAX_HISTORY_ITEMS,
  MAX_USER_MESSAGE_CHARS,
  resolveLocalReply,
  SECTION_GREETINGS,
  type ChatMessage,
  type QuickActionItem,
} from "@/lib/forteai-knowledge";

const TRACKED_SECTIONS = [
  "home",
  "layanan",
  "kapabilitas",
  "keunggulan",
  "alur-kerja",
  "faq",
  "kontak",
] as const;

const SEND_COOLDOWN_MS = 2200;
const MAX_SPARKLES = 36;

type MascotPose = "greet" | "forward" | "fly";

interface Point {
  x: number;
  y: number;
}

interface FlightArc {
  active: boolean;
  from: Point;
  cp1: Point;
  cp2: Point;
  to: Point;
  startAt: number;
  duration: number;
}

interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;
  isStar: boolean;
  rotation: number;
  vr: number;
}

const SPARKLE_COLORS = [
  "103, 232, 249", // cyan
  "192, 132, 252", // violet
  "255, 255, 255", // bright white
  "253, 230, 138", // warm fairy dust gold
];

function getRobotDimensions(vw: number) {
  const isMobile = vw < 768;
  return {
    isMobile,
    w: isMobile ? 64 : 92,
    h: isMobile ? 84 : 118,
  };
}

function easeFairyFlight(t: number): number {
  // Smooth C-infinity warped quintic curve: lively takeoff -> soft, natural deceleration flare
  const warped = t + 0.16 * Math.sin(Math.PI * t);
  return warped * warped * warped * (10 - 15 * warped + 6 * warped * warped);
}

function sampleCubicBezier(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  return {
    x: uu * u * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + tt * t * p3.x,
    y: uu * u * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + tt * t * p3.y,
  };
}

/**
 * Clamp robot coordinates strictly inside safe viewport bounds while leaving headroom
 * for the contextual bubble below the fixed Header and clearing FloatingWhatsApp.
 */
function clampRobotPosition(x: number, y: number, vw: number, vh: number): Point {
  const { isMobile, w, h } = getRobotDimensions(vw);
  const edgePadX = isMobile ? 22 : 28;
  const minX = edgePadX;
  const maxX = Math.max(minX, vw - w - edgePadX);
  const minY = isMobile ? 122 : 136;
  const maxY = Math.max(minY, vh - h - 22);

  let cx = Math.max(minX, Math.min(maxX, x));
  let cy = Math.max(minY, Math.min(maxY, y));

  const waWidth = isMobile ? 176 : 264;
  const waTop = vh - 98;
  const waLeft = vw - waWidth;

  if (cx + w > waLeft && cy + h > waTop) {
    const aboveWaY = waTop - h - 14;
    if (aboveWaY >= minY) {
      cy = aboveWaY;
    } else {
      cx = Math.max(minX, waLeft - w - 14);
    }
  }

  return { x: cx, y: cy };
}

function pickRandomSafeWaypoint(
  vw: number,
  vh: number,
  avoidPos?: Point,
  preferredSide?: "left" | "right"
): Point {
  const { isMobile, w, h } = getRobotDimensions(vw);
  const minY = isMobile ? 118 : 128;
  const maxY = Math.max(minY, vh - h - 24);

  if (isMobile) {
    const minTravel = 34;
    const minLeft = 14;
    const maxLeft = Math.max(24, Math.min(72, vw - 216));
    const lowMinY = Math.max(minY, vh - h - 185);

    let best = clampRobotPosition(18, vh - h - 32, vw, vh);
    for (let attempt = 0; attempt < 6; attempt++) {
      const rx = minLeft + Math.random() * Math.max(8, maxLeft - minLeft);
      const ry = lowMinY + Math.random() * Math.max(24, maxY - lowMinY);
      const cand = clampRobotPosition(rx, ry, vw, vh);
      best = cand;
      if (!avoidPos || Math.hypot(cand.x - avoidPos.x, cand.y - avoidPos.y) >= minTravel) {
        return cand;
      }
    }
    return best;
  }

  const bandWidth = Math.max(48, Math.min(180, vw * 0.14));
  const minTravel = 135;

  let best = clampRobotPosition(24, vh - h - 28, vw, vh);
  for (let attempt = 0; attempt < 8; attempt++) {
    const chooseLeft =
      preferredSide && attempt === 0
        ? preferredSide === "left"
        : avoidPos
          ? Math.random() < 0.62
            ? avoidPos.x + w / 2 > vw / 2
            : Math.random() < 0.5
          : Math.random() < 0.5;

    const rx = chooseLeft
      ? 18 + Math.random() * bandWidth
      : vw - w - 18 - Math.random() * bandWidth;
    const ry = minY + Math.random() * Math.max(40, maxY - minY);
    const cand = clampRobotPosition(rx, ry, vw, vh);
    best = cand;

    if (!avoidPos || Math.hypot(cand.x - avoidPos.x, cand.y - avoidPos.y) >= minTravel) {
      return cand;
    }
  }

  return best;
}

function getViewportSize() {
  const vv = typeof window !== "undefined" ? window.visualViewport : null;
  return {
    vw: Math.round(vv?.width ?? window.innerWidth),
    vh: Math.round(vv?.height ?? window.innerHeight),
    offsetTop: Math.round(vv?.offsetTop ?? 0),
  };
}

function computeChatPanelStyle(
  robotPos: Point,
  vw: number,
  vh: number,
  offsetTop = 0
): React.CSSProperties {
  // Mobile portrait, phone landscape, or soft keyboard open on touch devices
  if (vw < 640 || vh < 480) {
    if (vh < 480) {
      const top = Math.max(8, offsetTop + 10);
      const maxHeight = Math.max(180, vh - 20);
      return {
        top: `${top}px`,
        maxHeight: `${maxHeight}px`,
        ...(vw < 640 ? { left: "12px" } : { right: "16px" }),
      };
    }

    const safeTop = 76;
    const bottomClearance = 88;
    const maxHeight = Math.max(200, Math.min(500, vh - safeTop - bottomClearance));
    return {
      left: "12px",
      bottom: `${bottomClearance}px`,
      maxHeight: `${maxHeight}px`,
    };
  }

  const safeTop = 84;
  const { w, h } = getRobotDimensions(vw);
  const panelW = Math.min(372, vw - 24);

  const isRightSide = robotPos.x + w / 2 > vw / 2;
  let left = isRightSide ? robotPos.x + w - panelW : robotPos.x;
  left = Math.max(16, Math.min(vw - panelW - 16, left));

  // Keep panel clear of the bottom-right FloatingWhatsApp CTA button
  const waLeft = vw - 254;
  const bottomLimit = left + panelW > waLeft ? vh - 88 : vh - 20;
  const maxAvailableH = Math.max(220, bottomLimit - safeTop);
  const targetH = Math.min(510, maxAvailableH);

  const isLowerHalf = robotPos.y + h / 2 > vh / 2;
  let top = isLowerHalf ? robotPos.y - targetH - 12 : robotPos.y + h + 12;
  top = Math.max(safeTop, Math.min(bottomLimit - targetH, top));

  const maxHeight = Math.max(220, Math.min(520, bottomLimit - top));

  return {
    left: `${Math.round(left)}px`,
    top: `${Math.round(top)}px`,
    maxHeight: `${Math.round(maxHeight)}px`,
  };
}

function detectActiveSection(): string {
  const triggerY = Math.max(140, window.innerHeight * 0.35);
  let current: string = TRACKED_SECTIONS[0];
  for (const id of TRACKED_SECTIONS) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (el.getBoundingClientRect().top <= triggerY) {
      current = id;
    }
  }
  return current;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rotation: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const outerX = Math.cos(angle) * radius;
    const outerY = Math.sin(angle) * radius;
    const innerAngle = angle + Math.PI / 4;
    const innerX = Math.cos(innerAngle) * (radius * 0.28);
    const innerY = Math.sin(innerAngle) * (radius * 0.28);
    if (i === 0) ctx.moveTo(outerX, outerY);
    else ctx.lineTo(outerX, outerY);
    ctx.lineTo(innerX, innerY);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

interface WingSocketTransform {
  x: number;
  y: number;
  sx: number;
  sy: number;
  rot: number;
}

interface WingPosePreset {
  viewBox: string;
  spine: { x: number; y: number };
  left: WingSocketTransform;
  right: WingSocketTransform;
}

/**
 * Calibrated 1:1 wing coordinates measured from each mascot sprite's pixel silhouette
 * so left/right wings remain anchored to the robot's shoulder blades across every pose.
 */
const POSE_WING_PRESETS: Record<MascotPose, WingPosePreset> = {
  greet: {
    viewBox: "0 0 262 340",
    spine: { x: 138, y: 178 },
    left: { x: 128, y: 178, sx: 1, sy: 1, rot: 0 },
    right: { x: 148, y: 178, sx: 1, sy: 1, rot: 0 },
  },
  forward: {
    viewBox: "0 0 252 340",
    spine: { x: 125, y: 174 },
    left: { x: 114, y: 174, sx: 0.94, sy: 1.12, rot: 8 },
    right: { x: 136, y: 174, sx: 0.94, sy: 1.12, rot: -8 },
  },
  fly: {
    viewBox: "0 0 282 340",
    spine: { x: 129, y: 174 },
    left: { x: 114, y: 178, sx: 1.02, sy: 0.98, rot: 6 },
    right: { x: 144, y: 168, sx: 0.8, sy: 1.05, rot: -6 },
  },
};

function renderWingBlade(side: -1 | 1) {
  const sx = (v: number) => v * side;
  const upperPath = `M 0 -4 C ${sx(40)} -58, ${sx(126)} -122, ${sx(186)} -138 C ${sx(196)} -140, ${sx(198)} -124, ${sx(182)} -100 C ${sx(156)} -62, ${sx(96)} -20, ${sx(16)} 12 C ${sx(8)} 14, 0 8, 0 -4 Z`;
  const upperRimHighlight = `M ${sx(10)} -12 C ${sx(52)} -62, ${sx(128)} -118, ${sx(180)} -132`;
  const upperVein1 = `M ${sx(4)} 0 C ${sx(56)} -44, ${sx(118)} -88, ${sx(166)} -114`;
  const upperVein2 = `M ${sx(6)} 4 C ${sx(58)} -24, ${sx(106)} -52, ${sx(148)} -76`;
  const upperVein3 = `M ${sx(8)} 8 C ${sx(48)} -4, ${sx(82)} -18, ${sx(112)} -34`;

  const lowerPath = `M ${sx(2)} 10 C ${sx(54)} 14, ${sx(118)} 32, ${sx(142)} 66 C ${sx(156)} 84, ${sx(134)} 106, ${sx(98)} 94 C ${sx(64)} 82, ${sx(26)} 52, 0 28 Z`;
  const lowerVein1 = `M ${sx(6)} 18 C ${sx(52)} 34, ${sx(92)} 54, ${sx(122)} 76`;
  const lowerVein2 = `M ${sx(4)} 24 C ${sx(42)} 44, ${sx(72)} 64, ${sx(94)} 82`;

  return (
    <>
      {/* Upper sweeping primary fairy wing */}
      <path
        d={upperPath}
        fill="url(#forteai-wing-upper)"
        stroke="url(#forteai-wing-rim)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d={upperRimHighlight}
        fill="none"
        stroke="rgba(255, 255, 255, 0.72)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d={upperVein1}
        fill="none"
        stroke="rgba(224, 242, 254, 0.48)"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <path
        d={upperVein2}
        fill="none"
        stroke="rgba(196, 181, 253, 0.45)"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path
        d={upperVein3}
        fill="none"
        stroke="rgba(103, 232, 249, 0.42)"
        strokeWidth="1.05"
        strokeLinecap="round"
      />

      {/* Lower teardrop secondary fairy wing */}
      <path
        d={lowerPath}
        fill="url(#forteai-wing-lower)"
        stroke="url(#forteai-wing-rim)"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d={lowerVein1}
        fill="none"
        stroke="rgba(165, 243, 252, 0.48)"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path
        d={lowerVein2}
        fill="none"
        stroke="rgba(196, 181, 253, 0.38)"
        strokeWidth="1.0"
        strokeLinecap="round"
      />
    </>
  );
}

/**
 * Shared SVG gradient definitions mounted once with zero layout footprint (must not use
 * display:none so gradient url(#...) resolves cleanly across all pose SVG layers).
 */
function CyberFairyWingDefs() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute h-0 w-0 overflow-hidden"
    >
      <defs>
        <linearGradient id="forteai-wing-upper" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f5f3ff" stopOpacity="0.68" />
          <stop offset="45%" stopColor="#a5f3fc" stopOpacity="0.46" />
          <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.28" />
        </linearGradient>
        <linearGradient id="forteai-wing-lower" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.58" />
          <stop offset="55%" stopColor="#67e8f9" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#c4b5fd" stopOpacity="0.24" />
        </linearGradient>
        <linearGradient id="forteai-wing-rim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.88" />
          <stop offset="50%" stopColor="#67e8f9" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#c4b5fd" stopOpacity="0.65" />
        </linearGradient>
        <radialGradient id="forteai-wing-spine-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}

/**
 * Translucent iridescent fairy wings mapped 1:1 to a specific mascot pose's dimensions.
 */
function CyberFairyWings({ pose }: { pose: MascotPose }) {
  const preset = POSE_WING_PRESETS[pose];
  const modeClass =
    pose === "fly"
      ? "forteai-wings--fly"
      : pose === "forward"
        ? "forteai-wings--forward"
        : "";
  const activeFlight = pose !== "greet";

  return (
    <svg
      viewBox={preset.viewBox}
      overflow="visible"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 -z-10 h-full w-full overflow-visible transition-opacity duration-500 ${modeClass} ${
        activeFlight
          ? "opacity-95 drop-shadow-[0_0_10px_rgba(125,211,252,0.48)]"
          : "opacity-80 drop-shadow-[0_0_7px_rgba(167,139,250,0.34)]"
      }`}
    >
      <ellipse
        cx={preset.spine.x}
        cy={preset.spine.y}
        rx="22"
        ry="18"
        fill="url(#forteai-wing-spine-glow)"
      />

      <g
        transform={`translate(${preset.left.x} ${preset.left.y}) rotate(${preset.left.rot}) scale(${preset.left.sx} ${preset.left.sy})`}
      >
        <g className="forteai-wing-left">{renderWingBlade(-1)}</g>
      </g>

      <g
        transform={`translate(${preset.right.x} ${preset.right.y}) rotate(${preset.right.rot}) scale(${preset.right.sx} ${preset.right.sy})`}
      >
        <g className="forteai-wing-right">{renderWingBlade(1)}</g>
      </g>
    </svg>
  );
}

export default function ForteAIAssistant() {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("home");
  const [pose, setPose] = useState<MascotPose>("greet");
  const [facingLeft, setFacingLeft] = useState<boolean>(false);
  const [flightPosesReady, setFlightPosesReady] = useState(false);
  const [bubbleDismissed, setBubbleDismissed] = useState(false);
  const [bubbleOnLeft, setBubbleOnLeft] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState<React.CSSProperties>({
    left: "16px",
    bottom: "88px",
  });

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sessionAiRemaining, setSessionAiRemaining] = useState(MAX_AI_REQUESTS_PER_SESSION);

  const robotRef = useRef<HTMLDivElement>(null);
  const trailCanvasRef = useRef<HTMLCanvasElement>(null);
  const leftEyeRef = useRef<HTMLSpanElement>(null);
  const rightEyeRef = useRef<HTMLSpanElement>(null);

  const curPosRef = useRef<Point>({ x: 24, y: 400 });
  const targetPosRef = useRef<Point>({ x: 24, y: 400 });
  const flightRef = useRef<FlightArc>({
    active: false,
    from: { x: 24, y: 400 },
    cp1: { x: 24, y: 400 },
    cp2: { x: 24, y: 400 },
    to: { x: 24, y: 400 },
    startAt: 0,
    duration: 1400,
  });

  const activeSectionRef = useRef<string>("home");
  const poseRef = useRef<MascotPose>("greet");
  const facingLeftRef = useRef<boolean>(false);
  const bubbleOnLeftRef = useRef<boolean>(false);
  const settleTimerRef = useRef<number | null>(null);
  const sparklesRef = useRef<SparkleParticle[]>([]);
  const lastSparkleAtRef = useRef<number>(0);

  const manualHoldUntilRef = useRef<number>(0);
  const isHoveringRef = useRef<boolean>(false);
  const isDraggingRef = useRef<boolean>(false);
  const chatOpenRef = useRef<boolean>(false);
  const smoothTiltRef = useRef<number>(0);
  const scrollTiltRef = useRef<number>(0);
  const dragTiltRef = useRef<number>(0);
  const lastScrollYRef = useRef<number>(0);
  const pointerPosRef = useRef<Point>({ x: -1, y: -1 });
  const lastSendAtRef = useRef<number>(0);
  const responseCacheRef = useRef<Map<string, { reply: string; suggestWhatsApp: boolean }>>(
    new Map()
  );

  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    lastPointerX: number;
    robotX: number;
    robotY: number;
    moved: boolean;
  }>({
    pointerX: 0,
    pointerY: 0,
    lastPointerX: 0,
    robotX: 24,
    robotY: 400,
    moved: false,
  });

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const applyPose = useCallback((nextPose: MascotPose, faceLeft?: boolean) => {
    // Keep prior facingLeft when leaving "fly" so the fading-out fly layer doesn't flip mid-crossfade
    const resolvedLeft =
      nextPose === "fly" && faceLeft !== undefined ? faceLeft : facingLeftRef.current;
    if (nextPose !== "greet") {
      setFlightPosesReady(true);
    }
    poseRef.current = nextPose;
    facingLeftRef.current = resolvedLeft;
    setPose(nextPose);
    setFacingLeft(resolvedLeft);
  }, []);

  const scheduleReturnToGreet = useCallback(
    (delayMs = 1200) => {
      clearSettleTimer();
      settleTimerRef.current = window.setTimeout(() => {
        settleTimerRef.current = null;
        if (!isDraggingRef.current && !flightRef.current.active) {
          applyPose("greet");
        }
      }, delayMs);
    },
    [applyPose, clearSettleTimer]
  );

  useEffect(() => {
    chatOpenRef.current = chatOpen;
    if (chatOpen) {
      clearSettleTimer();
      flightRef.current.active = false;
      applyPose("greet");
    }
  }, [chatOpen, applyPose, clearSettleTimer]);

  useEffect(() => {
    if (!chatOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setChatOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [chatOpen]);

  useEffect(() => {
    if (mounted && robotRef.current) {
      robotRef.current.style.transform = `translate3d(${curPosRef.current.x.toFixed(1)}px, ${curPosRef.current.y.toFixed(1)}px, 0)`;
    }
  }, [mounted]);

  const syncBubbleSide = useCallback((x: number) => {
    const vw = window.innerWidth;
    const { w } = getRobotDimensions(vw);
    const nextOnLeft = x + w / 2 > vw / 2;
    if (nextOnLeft !== bubbleOnLeftRef.current) {
      bubbleOnLeftRef.current = nextOnLeft;
      setBubbleOnLeft(nextOnLeft);
    }
  }, []);

  const launchFairyFlight = useCallback(
    (destination: Point, preferredPose?: MascotPose) => {
      const from = { ...curPosRef.current };
      const dist = Math.hypot(destination.x - from.x, destination.y - from.y);
      targetPosRef.current = destination;

      if (dist < 18) {
        if (poseRef.current !== "greet" && !flightRef.current.active) {
          scheduleReturnToGreet(800);
        }
        return;
      }

      clearSettleTimer();
      const dx = destination.x - from.x;
      const dy = destination.y - from.y;
      const isHorizontalFlight = Math.abs(dx) >= 32;
      const nextPose: MascotPose = preferredPose ?? (isHorizontalFlight ? "fly" : "forward");
      const flyLeft = isHorizontalFlight ? dx < 0 : facingLeftRef.current;
      applyPose(nextPose, flyLeft);

      const safeDist = Math.max(1, dist);
      const perpX = -dy / safeDist;
      const perpY = dx / safeDist;
      const swayDir = Math.random() > 0.5 ? 1 : -1;
      const sway = swayDir * Math.min(54, Math.max(14, dist * (0.12 + Math.random() * 0.06)));
      const lift = Math.min(92, Math.max(26, dist * (0.15 + Math.random() * 0.07)));

      flightRef.current = {
        active: true,
        from,
        cp1: {
          x: from.x + dx * 0.28 + perpX * sway,
          y: from.y + dy * 0.22 - lift + perpY * sway * 0.5,
        },
        cp2: {
          x: from.x + dx * 0.74 - perpX * sway * 0.65,
          y: from.y + dy * 0.78 - lift * 0.5 - perpY * sway * 0.35,
        },
        to: destination,
        startAt: performance.now(),
        duration: Math.max(1050, Math.min(2050, 840 + dist * 1.05 + Math.random() * 220)),
      };
    },
    [applyPose, clearSettleTimer, scheduleReturnToGreet]
  );

  // Initialize physics, curved fairy flight, pose rotation, and stardust trail canvas
  useEffect(() => {
    setMounted(true);

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const initialSection = detectActiveSection();
    activeSectionRef.current = initialSection;
    setActiveSection(initialSection);

    const { h } = getRobotDimensions(vw);
    const startPoint = clampRobotPosition(24, vh - h - 28, vw, vh);
    curPosRef.current = startPoint;
    targetPosRef.current = startPoint;
    lastScrollYRef.current = window.scrollY;
    syncBubbleSide(startPoint.x);

    if (isAutomatedAudit()) {
      setVisible(true);
      return;
    }

    const revealTimer = window.setTimeout(() => {
      setVisible(true);
    }, 950);

    const posesTimer = window.setTimeout(() => {
      setFlightPosesReady(true);
    }, 1600);

    const resizeCanvas = () => {
      const canvas = trailCanvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      const ctx = canvas.getContext("2d");
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resizeCanvas();

    let rafId = 0;
    const startedAt = performance.now();
    let lastFrameAt = startedAt;
    let canvasDirty = false;

    const handleScroll = () => {
      const y = window.scrollY;
      const dy = y - lastScrollYRef.current;
      lastScrollYRef.current = y;
      scrollTiltRef.current = Math.max(-13, Math.min(13, -dy * 0.28));

      const nextSection = detectActiveSection();
      if (nextSection !== activeSectionRef.current) {
        activeSectionRef.current = nextSection;
        setActiveSection(nextSection);
        if (
          Date.now() > manualHoldUntilRef.current &&
          !isDraggingRef.current &&
          !chatOpenRef.current
        ) {
          const wp = pickRandomSafeWaypoint(
            window.innerWidth,
            window.innerHeight,
            curPosRef.current
          );
          launchFairyFlight(wp);
        }
      }
    };

    const handleResize = () => {
      resizeCanvas();
      const curVw = window.innerWidth;
      const curVh = window.innerHeight;
      const clampedTarget = clampRobotPosition(
        targetPosRef.current.x,
        targetPosRef.current.y,
        curVw,
        curVh
      );
      flightRef.current.active = false;
      clearSettleTimer();
      applyPose("greet");
      targetPosRef.current = clampedTarget;
      curPosRef.current = clampRobotPosition(curPosRef.current.x, curPosRef.current.y, curVw, curVh);
      syncBubbleSide(clampedTarget.x);
      if (chatOpenRef.current) {
        const vp = getViewportSize();
        setPanelStyle(computeChatPanelStyle(curPosRef.current, vp.vw, vp.vh, vp.offsetTop));
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      pointerPosRef.current = { x: e.clientX, y: e.clientY };
    };

    // Randomized organic patrol strictly inside safe viewport frame
    let patrolTimerId = 0;
    const scheduleNextRandomPatrol = () => {
      const delay = 4600 + Math.random() * 3600;
      patrolTimerId = window.setTimeout(() => {
        scheduleNextRandomPatrol();
        if (
          isHoveringRef.current ||
          isDraggingRef.current ||
          chatOpenRef.current ||
          flightRef.current.active
        ) {
          return;
        }
        if (Date.now() <= manualHoldUntilRef.current) return;

        const wp = pickRandomSafeWaypoint(
          window.innerWidth,
          window.innerHeight,
          curPosRef.current
        );
        launchFairyFlight(wp);
      }, delay);
    };
    scheduleNextRandomPatrol();

    const spawnSparkle = (x: number, y: number, vxBase: number, vyBase: number, highSpeed: boolean) => {
      if (sparklesRef.current.length >= MAX_SPARKLES) {
        sparklesRef.current.shift();
      }
      const color = SPARKLE_COLORS[Math.floor(Math.random() * SPARKLE_COLORS.length)];
      sparklesRef.current.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 16,
        vx: vxBase + (Math.random() - 0.5) * 0.9,
        vy: vyBase + Math.random() * 0.55 + 0.15,
        size: highSpeed ? 2.4 + Math.random() * 3.4 : 1.8 + Math.random() * 2.4,
        alpha: highSpeed ? 0.95 : 0.7,
        decay: highSpeed ? 0.018 + Math.random() * 0.012 : 0.014 + Math.random() * 0.01,
        color,
        isStar: Math.random() > 0.35,
        rotation: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.08,
      });
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameAt) * 0.001));
      lastFrameAt = now;
      const dt60 = dt * 60;
      const damp = (rate: number) => 1 - Math.exp(-rate * dt);

      const el = robotRef.current;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const { isMobile, w, h } = getRobotDimensions(vw);

      let speed = 0;

      if (el) {
        const t = (now - startedAt) * 0.001;
        const pauseDrift = isHoveringRef.current || isDraggingRef.current || chatOpenRef.current;

        const prevX = curPosRef.current.x;
        const prevY = curPosRef.current.y;
        let nx = prevX;
        let ny = prevY;
        let targetBankTilt = 0;

        if (flightRef.current.active && !isDraggingRef.current && !chatOpenRef.current) {
          const fl = flightRef.current;
          const rawP = (now - fl.startAt) / fl.duration;
          const clampedP = Math.min(1, rawP);
          const p = easeFairyFlight(clampedP);

          const bezierPt = sampleCubicBezier(fl.from, fl.cp1, fl.cp2, fl.to, p);
          const desired = clampRobotPosition(bezierPt.x, bezierPt.y, vw, vh);

          const flightAlpha = damp(9.5);
          nx = prevX + (desired.x - prevX) * flightAlpha;
          ny = prevY + (desired.y - prevY) * flightAlpha;

          const vxFrame = (nx - prevX) / dt60;
          const vyFrame = (ny - prevY) / dt60;
          speed = Math.hypot(vxFrame, vyFrame);
          targetBankTilt = Math.max(-9, Math.min(9, vxFrame * 0.85));

          // Keep flying silhouette aligned with actual horizontal flight direction
          if (poseRef.current === "fly" && clampedP < 0.94 && Math.abs(vxFrame) > 0.6) {
            const movingLeft = vxFrame < 0;
            if (movingLeft !== facingLeftRef.current) {
              applyPose("fly", movingLeft);
            }
          }

          syncBubbleSide(nx);

          const distToDest = Math.hypot(desired.x - nx, desired.y - ny);
          if (rawP >= 1 && (distToDest < 10 || rawP >= 1.25)) {
            fl.active = false;
            if (isHoveringRef.current || chatOpenRef.current) {
              applyPose("greet");
            } else if (poseRef.current === "fly") {
              applyPose("forward");
              scheduleReturnToGreet(1150);
            } else {
              scheduleReturnToGreet(1200);
            }
          }
        } else {
          // Self-healing guard: never linger outside hover pose while idle
          if (
            !isDraggingRef.current &&
            poseRef.current !== "greet" &&
            (isHoveringRef.current || chatOpenRef.current)
          ) {
            applyPose("greet");
          } else if (
            !isDraggingRef.current &&
            poseRef.current !== "greet" &&
            settleTimerRef.current === null
          ) {
            scheduleReturnToGreet(900);
          }

          dragTiltRef.current *= Math.exp(-(isDraggingRef.current ? 7 : 11) * dt);

          if (isDraggingRef.current) {
            nx = targetPosRef.current.x;
            ny = targetPosRef.current.y;
            speed = Math.abs(dragTiltRef.current) * 0.16;
            targetBankTilt = dragTiltRef.current;
          } else {
            const ampX = pauseDrift ? 0 : isMobile ? 7 : 18;
            const ampY = pauseDrift ? 0 : isMobile ? 6 : 13;
            const driftX = Math.sin(t * 0.72) * 0.68 + Math.cos(t * 1.18 + 0.7) * 0.32;
            const driftY = Math.sin(t * 1.44 + 0.5) * 0.56 + Math.cos(t * 0.54) * 0.44;

            let leanX = 0;
            let leanY = 0;
            if (!pauseDrift && pointerPosRef.current.x >= 0) {
              const cdx = pointerPosRef.current.x - (prevX + w * 0.5);
              const cdy = pointerPosRef.current.y - (prevY + h * 0.45);
              const cdist = Math.hypot(cdx, cdy);
              if (cdist > 64 && cdist < 320) {
                leanX = (cdx / cdist) * 4.5;
                leanY = (cdy / cdist) * 3.5;
              }
            }

            const desired = clampRobotPosition(
              targetPosRef.current.x + driftX * ampX + leanX,
              targetPosRef.current.y + driftY * ampY + leanY,
              vw,
              vh
            );

            const hoverAlpha = damp(3.8);
            nx = prevX + (desired.x - prevX) * hoverAlpha;
            ny = prevY + (desired.y - prevY) * hoverAlpha;

            const vxFrame = (nx - prevX) / dt60;
            const vyFrame = (ny - prevY) / dt60;
            speed = Math.hypot(vxFrame, vyFrame);
            const ambientSway = pauseDrift
              ? 0
              : Math.sin(t * 1.1) * 2.2 + Math.cos(t * 0.63) * 1.1;
            targetBankTilt =
              Math.max(-9, Math.min(9, (desired.x - nx) * 0.08)) +
              ambientSway +
              dragTiltRef.current;
          }
        }

        curPosRef.current = { x: nx, y: ny };

        scrollTiltRef.current *= Math.exp(-6.5 * dt);
        const targetTotalTilt = targetBankTilt + scrollTiltRef.current;
        smoothTiltRef.current +=
          (targetTotalTilt - smoothTiltRef.current) * damp(isDraggingRef.current ? 14 : 7.5);

        el.style.transform = `translate3d(${nx.toFixed(1)}px, ${ny.toFixed(1)}px, 0) rotate(${smoothTiltRef.current.toFixed(2)}deg)`;

        // Cursor-tracking eye pupils for the front greeting pose
        if (
          poseRef.current === "greet" &&
          pointerPosRef.current.x >= 0 &&
          leftEyeRef.current &&
          rightEyeRef.current
        ) {
          const centerX = nx + w * 0.48;
          const centerY = ny + h * 0.31;
          const dx = pointerPosRef.current.x - centerX;
          const dy = pointerPosRef.current.y - centerY;
          const dist = Math.hypot(dx, dy) || 1;
          const maxShift = isMobile ? 1.8 : 3.0;
          const ex = (dx / dist) * Math.min(maxShift, dist * 0.015);
          const ey = (dy / dist) * Math.min(maxShift, dist * 0.015);
          const eyeTransform = `translate(${ex.toFixed(2)}px, ${ey.toFixed(2)}px) rotate(4deg)`;
          leftEyeRef.current.style.transform = eyeTransform;
          rightEyeRef.current.style.transform = eyeTransform;
        }

        // Emit luminous fairy dust trailing behind the mascot's feet and lower spine
        const isFlyingFast = speed > 0.7;
        const spawnInterval = isFlyingFast ? 32 : 200;
        if (!chatOpenRef.current && now - lastSparkleAtRef.current >= spawnInterval) {
          lastSparkleAtRef.current = now;
          const moveDx = (nx - prevX) / dt60;
          const moveDy = (ny - prevY) / dt60;
          const driftRatio = Math.max(-1, Math.min(1, moveDx * 0.25));
          const tailX = nx + w * (0.48 - driftRatio * 0.18);
          const tailY = ny + h * 0.78;
          spawnSparkle(tailX, tailY, -moveDx * 0.25, -moveDy * 0.2, isFlyingFast);
          if (isFlyingFast) {
            spawnSparkle(tailX - moveDx * 1.4, tailY - moveDy * 1.4, -moveDx * 0.15, 0.25, true);
          }
        }
      }

      // Render & update fairy stardust trail canvas
      const canvas = trailCanvasRef.current;
      const sparkles = sparklesRef.current;
      if (canvas && (sparkles.length > 0 || canvasDirty)) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, vw, vh);
          canvasDirty = sparkles.length > 0;
          for (let i = sparkles.length - 1; i >= 0; i--) {
            const p = sparkles[i];
            p.x += p.vx * dt60;
            p.y += p.vy * dt60;
            p.rotation += p.vr * dt60;
            p.alpha -= p.decay * dt60;

            if (p.alpha <= 0.02) {
              sparkles.splice(i, 1);
              continue;
            }

            ctx.fillStyle = `rgba(${p.color}, ${p.alpha.toFixed(3)})`;
            if (p.isStar) {
              drawFourPointStar(ctx, p.x, p.y, p.size * 1.35, p.rotation);
            } else {
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    const handleViewportChange = () => {
      if (chatOpenRef.current) {
        const vp = getViewportSize();
        setPanelStyle(computeChatPanelStyle(curPosRef.current, vp.vw, vp.vh, vp.offsetTop));
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleResize, { passive: true });
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    vv?.addEventListener("resize", handleViewportChange);
    vv?.addEventListener("scroll", handleViewportChange);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(posesTimer);
      window.clearTimeout(patrolTimerId);
      clearSettleTimer();
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("pointermove", handlePointerMove);
      vv?.removeEventListener("resize", handleViewportChange);
      vv?.removeEventListener("scroll", handleViewportChange);
    };
  }, [applyPose, clearSettleTimer, launchFairyFlight, scheduleReturnToGreet, syncBubbleSide]);

  const toggleChat = () => {
    setChatOpen((prev) => {
      const next = !prev;
      if (next) {
        const vp = getViewportSize();
        setPanelStyle(computeChatPanelStyle(curPosRef.current, vp.vw, vp.vh, vp.offsetTop));
      }
      return next;
    });
  };

  const handleRobotPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    isDraggingRef.current = true;
    flightRef.current.active = false;
    dragTiltRef.current = 0;
    clearSettleTimer();
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      lastPointerX: e.clientX,
      robotX: curPosRef.current.x,
      robotY: curPosRef.current.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleRobotPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    const stepDx = e.clientX - dragStartRef.current.lastPointerX;
    dragStartRef.current.lastPointerX = e.clientX;

    if (!dragStartRef.current.moved && Math.hypot(dx, dy) >= 5) {
      dragStartRef.current.moved = true;
      const initialLeft = Math.abs(dx) >= 2 ? dx < 0 : facingLeftRef.current;
      applyPose(Math.abs(dx) >= Math.abs(dy) * 0.45 ? "fly" : "forward", initialLeft);
    } else if (dragStartRef.current.moved && Math.abs(stepDx) >= 2) {
      const nextLeft = stepDx < 0;
      if (poseRef.current !== "fly" || nextLeft !== facingLeftRef.current) {
        applyPose("fly", nextLeft);
      }
    }

    if (dragStartRef.current.moved) {
      const nextPos = clampRobotPosition(
        dragStartRef.current.robotX + dx,
        dragStartRef.current.robotY + dy,
        window.innerWidth,
        window.innerHeight
      );
      dragTiltRef.current = Math.max(-14, Math.min(14, stepDx * 0.9));
      curPosRef.current = nextPos;
      targetPosRef.current = nextPos;
      if (robotRef.current) {
        robotRef.current.style.transform = `translate3d(${nextPos.x.toFixed(1)}px, ${nextPos.y.toFixed(1)}px, 0) rotate(${dragTiltRef.current.toFixed(2)}deg)`;
      }
      manualHoldUntilRef.current = Date.now() + 3_000;
      syncBubbleSide(nextPos.x);
      if (chatOpen) {
        const vp = getViewportSize();
        setPanelStyle(computeChatPanelStyle(nextPos, vp.vw, vp.vh, vp.offsetTop));
      }
    }
  };

  const handleRobotPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    dragTiltRef.current = 0;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (!dragStartRef.current.moved) {
      toggleChat();
    } else {
      manualHoldUntilRef.current = Date.now() + 3_000;
      applyPose("forward");
      scheduleReturnToGreet(1200);
    }
  };

  const handleRobotPointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    dragTiltRef.current = 0;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    applyPose("greet");
  };

  const appendAssistantTurn = (userText: string, reply: string, suggestWhatsApp = true) => {
    const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setMessages((prev) => [
      ...prev,
      { id: `u-${uid}`, role: "user", content: userText },
      { id: `a-${uid}`, role: "assistant", content: reply, suggestWhatsApp },
    ]);
  };

  const handleQuickAction = (item: QuickActionItem) => {
    appendAssistantTurn(item.prompt, item.reply, item.suggestWhatsApp ?? true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim().slice(0, MAX_USER_MESSAGE_CHARS);
    if (!trimmed || isLoading) return;

    const now = Date.now();
    if (now - lastSendAtRef.current < SEND_COOLDOWN_MS) return;
    lastSendAtRef.current = now;

    setInputValue("");

    const local = resolveLocalReply(trimmed);
    if (local.handled && local.reply) {
      appendAssistantTurn(trimmed, local.reply, local.suggestWhatsApp ?? false);
      return;
    }

    const cacheKey = trimmed.toLowerCase();
    const cached = responseCacheRef.current.get(cacheKey);
    if (cached) {
      appendAssistantTurn(trimmed, cached.reply, cached.suggestWhatsApp);
      return;
    }

    if (sessionAiRemaining <= 0) {
      appendAssistantTurn(
        trimmed,
        "Sesi chat AI kita sudah mencapai batas maksimal nih biar kuota tetap lancar. Yuk lanjut ngobrol langsung lewat konsultasi WhatsApp gratis di bawah!",
        true
      );
      return;
    }

    const userMsgId = `u-${Date.now()}`;
    const historySnapshot = messages.slice(-MAX_HISTORY_ITEMS).map((m) => ({
      role: m.role,
      content: m.content.slice(0, MAX_HISTORY_ITEM_CHARS),
    }));

    setMessages((prev) => [...prev, { id: userMsgId, role: "user", content: trimmed }]);
    setIsLoading(true);
    setSessionAiRemaining((prev) => Math.max(0, prev - 1));

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          history: historySnapshot,
          activeSection,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        suggestWhatsApp?: boolean;
      };

      const reply = data.reply?.trim() || buildFallbackReply(trimmed, activeSection);
      const suggestWhatsApp = data.suggestWhatsApp ?? true;

      responseCacheRef.current.set(cacheKey, { reply, suggestWhatsApp });
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", content: reply, suggestWhatsApp },
      ]);
    } catch {
      const fallback = buildFallbackReply(trimmed, activeSection);
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", content: fallback, suggestWhatsApp: true },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  if (!mounted) return null;

  const greetingText = SECTION_GREETINGS[activeSection] ?? SECTION_GREETINGS.home;

  return (
    <>
      <CyberFairyWingDefs />

      {/* Swirling Fairy Stardust Sparkle Trail Canvas */}
      <canvas
        ref={trailCanvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-30"
      />

      {/* Floating Flying Mascot */}
      <div
        ref={robotRef}
        onMouseEnter={() => {
          isHoveringRef.current = true;
          clearSettleTimer();
          if (!isDraggingRef.current) {
            flightRef.current.active = false;
            targetPosRef.current = { ...curPosRef.current };
            applyPose("greet");
          }
        }}
        onMouseLeave={() => {
          isHoveringRef.current = false;
        }}
        className={`fixed top-0 left-0 z-40 select-none transition-opacity duration-300 ${!visible
          ? "opacity-0 pointer-events-none"
          : chatOpen
            ? "max-sm:opacity-0 max-sm:pointer-events-none opacity-100"
            : "opacity-100"
          }`}
        style={{ willChange: "transform" }}
      >
        {/* Contextual Speech Bubble */}
        {!chatOpen && !bubbleDismissed && (
          <div
            className={`absolute bottom-[calc(100%+4px)] w-max max-w-[196px] sm:max-w-[220px] ${bubbleOnLeft ? "right-0" : "left-0"
              }`}
          >
            <div className="relative flex items-start gap-1.5 rounded-2xl border border-indigo-200/90 bg-white/95 px-3 py-2 text-[11px] font-semibold leading-snug text-slate-800 shadow-lg backdrop-blur-md dark:border-purple-400/25 dark:bg-[#131226]/95 dark:text-slate-100">
              <button
                type="button"
                onClick={toggleChat}
                className="text-left transition-colors hover:text-indigo-600 dark:hover:text-purple-300"
              >
                <span className="mr-1 font-extrabold text-indigo-600 dark:text-purple-400">
                  ForteAI:
                </span>
                {greetingText}
              </button>
              <button
                type="button"
                onClick={() => setBubbleDismissed(true)}
                aria-label="Tutup sapaan ForteAI"
                className="mt-0.5 shrink-0 rounded-full p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}

        {/* Clickable & Draggable Multi-Pose Robot Sprite */}
        <button
          type="button"
          onPointerDown={handleRobotPointerDown}
          onPointerMove={handleRobotPointerMove}
          onPointerUp={handleRobotPointerUp}
          onPointerCancel={handleRobotPointerCancel}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              toggleChat();
            }
          }}
          aria-label={chatOpen ? "Tutup chat ForteAI" : "Buka chat ForteAI Assistant"}
          aria-expanded={chatOpen}
          title="Klik untuk chat atau geser ForteAI"
          className="group relative flex h-[84px] w-[64px] cursor-grab items-center justify-center touch-none focus:outline-none active:cursor-grabbing md:h-[118px] md:w-[92px]"
        >
          {/* Ambient fairy glow aura */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1 h-4 w-12 rounded-full bg-indigo-500/35 blur-md transition-transform duration-300 group-hover:scale-110 dark:bg-sky-400/35 md:w-16"
          />

          {/* Floating body wrapper */}
          <div className="forteai-bob relative h-full w-full transition-transform duration-300 group-hover:scale-105">
            {/* Pose 1: Front Greeting Pose (live blinking + cursor-tracking cyan eyes) */}
            <div
              className={`absolute inset-0 transition-opacity duration-300 ${
                pose === "greet" ? "opacity-100" : "opacity-0 pointer-events-none"
              }`}
            >
              <CyberFairyWings pose="greet" />
              <img
                src="/images/forteai-mascot.webp"
                alt="ForteAI Assistant"
                width={182}
                height={236}
                draggable={false}
                className="pointer-events-none h-full w-full object-contain drop-shadow-[0_10px_18px_rgba(67,56,202,0.28)] dark:drop-shadow-[0_12px_22px_rgba(56,189,248,0.24)]"
              />
              <span
                ref={leftEyeRef}
                aria-hidden="true"
                style={{ left: "36.2%", top: "24.4%", width: "5.7%", height: "9.1%" }}
                className="pointer-events-none absolute flex items-center justify-center"
              >
                <span className="forteai-eye-blink h-full w-full rounded-full bg-[#67e8f9] shadow-[0_0_8px_rgba(103,232,249,0.9)]" />
              </span>
              <span
                ref={rightEyeRef}
                aria-hidden="true"
                style={{ left: "56.8%", top: "25.6%", width: "6.0%", height: "9.1%" }}
                className="pointer-events-none absolute flex items-center justify-center"
              >
                <span className="forteai-eye-blink h-full w-full rounded-full bg-[#67e8f9] shadow-[0_0_8px_rgba(103,232,249,0.9)]" />
              </span>
            </div>

            {flightPosesReady && (
              <>
                {/* Pose 2: Symmetrical Straight-Forward Open-Armed Fairy Hover Pose */}
                <div
                  className={`absolute inset-0 transition-opacity duration-300 ${
                    pose === "forward" ? "opacity-100" : "opacity-0 pointer-events-none"
                  }`}
                >
                  <CyberFairyWings pose="forward" />
                  <img
                    src="/images/forteai-mascot-forward.webp"
                    alt=""
                    aria-hidden="true"
                    width={175}
                    height={236}
                    decoding="async"
                    draggable={false}
                    className="pointer-events-none h-full w-full object-contain drop-shadow-[0_10px_18px_rgba(67,56,202,0.28)] dark:drop-shadow-[0_12px_22px_rgba(56,189,248,0.24)]"
                  />
                </div>

                {/* Pose 3: Dynamic Soaring Fairy Flight Pose (faces travel direction left or right) */}
                <div
                  className={`absolute inset-0 transition-opacity duration-300 ${
                    facingLeft ? "-scale-x-100" : ""
                  } ${pose === "fly" ? "opacity-100" : "opacity-0 pointer-events-none"}`}
                >
                  <CyberFairyWings pose="fly" />
                  <img
                    src="/images/forteai-mascot-fly.webp"
                    alt=""
                    aria-hidden="true"
                    width={196}
                    height={236}
                    decoding="async"
                    draggable={false}
                    className="pointer-events-none h-full w-full object-contain drop-shadow-[0_10px_18px_rgba(67,56,202,0.28)] dark:drop-shadow-[0_12px_22px_rgba(56,189,248,0.24)]"
                  />
                </div>
              </>
            )}
          </div>
        </button>
      </div>

      {/* Chat Panel */}
      {chatOpen && (
        <ForteAIChatPanel
          messages={messages}
          inputValue={inputValue}
          isLoading={isLoading}
          sessionAiRemaining={sessionAiRemaining}
          onInputChange={setInputValue}
          onSubmit={handleSubmit}
          onQuickAction={handleQuickAction}
          onResetChat={() => setMessages([])}
          onClose={() => setChatOpen(false)}
          panelStyle={panelStyle}
        />
      )}
    </>
  );
}
