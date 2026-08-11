"use client";

import { ChangeEvent, PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

type Align = "left" | "center" | "right";
type CropMode = "fill" | "contain" | "focus";
type PosterState = {
  eventName: string;
  playerName: string;
  playerNumber: string;
  speed: number;
  rank: string;
  align: Align;
  cropMode: CropMode;
  scale: number;
  offsetX: number;
  offsetY: number;
};
type ScoreRecord = {
  name: string;
  playerNumber?: string;
  speed: number;
  updatedAt: number;
};

const POSTER_W = 1080;
const POSTER_H = 1920;
const NAVY = "#17324a";
const LIME = "#9dcc2a";
const WHITE = "#ffffff";
const CYAN = "#3db4e5";
const SCORE_STORAGE_KEY = "serve-record-poster-scores-v1";
const DEFAULT_LOGOS = ["./logos/1.png?v=1", "./logos/2.png?v=1", "./logos/3.png?v=1", "./logos/4.png?v=1", "./logos/5.png?v=1"];

const defaultState: PosterState = {
  eventName: "最快发球手挑战赛",
  playerName: "李明",
  playerNumber: "",
  speed: 172,
  rank: "",
  align: "left",
  cropMode: "fill",
  scale: 1,
  offsetX: 0,
  offsetY: 0,
};

function speedMeta(value: number) {
  const levels = [
    { min: 200, label: "极限发球手" },
    { min: 180, label: "冠军挑战者" },
    { min: 160, label: "高手级" },
    { min: 140, label: "进阶玩家" },
    { min: 120, label: "网球达人" },
    { min: 0, label: "首次挑战" },
  ];
  const level = levels.find((item) => value >= item.min) ?? levels.at(-1)!;
  return { level: level.label };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  scale = 1,
  offsetX = 0,
  offsetY = 0,
  contain = false,
) {
  const ratio = contain ? Math.min(w / image.naturalWidth, h / image.naturalHeight) : Math.max(w / image.naturalWidth, h / image.naturalHeight);
  const drawW = image.naturalWidth * ratio * scale;
  const drawH = image.naturalHeight * ratio * scale;
  ctx.drawImage(image, x + (w - drawW) / 2 + offsetX, y + (h - drawH) / 2 + offsetY, drawW, drawH);
}

function fillTextFitted(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, initialSize: number, weight = 800) {
  let size = initialSize;
  do {
    ctx.font = `${weight} ${size}px "PingFang SC", "Microsoft YaHei", Arial, sans-serif`;
    size -= 2;
  } while (ctx.measureText(text).width > maxWidth && size > 30);
  ctx.fillText(text, x, y);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

export default function PosterStudio() {
  const [state, setState] = useState<PosterState>(defaultState);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const logoUrls = DEFAULT_LOGOS;
  const [activeTab, setActiveTab] = useState<"content" | "photo" | "brand">("content");
  const [isExporting, setIsExporting] = useState(false);
  const [isRankingExporting, setIsRankingExporting] = useState(false);
  const [scores, setScores] = useState<ScoreRecord[]>([]);
  const [scoreNotice, setScoreNotice] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderStateRef = useRef<PosterState | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const logoImagesRef = useRef<(HTMLImageElement | null)[]>([null, null, null, null, null]);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ distance: number; scale: number } | null>(null);
  const dragRef = useRef<{ x: number; y: number; offsetX: number; offsetY: number } | null>(null);
  const meta = useMemo(() => speedMeta(state.speed), [state.speed]);

  const update = <K extends keyof PosterState>(key: K, value: PosterState[K]) => {
    setState((prev) => ({
      ...prev,
      [key]: value,
      ...((key === "playerName" || key === "playerNumber" || key === "speed") ? { rank: "" } : {}),
    }));
    if (key === "playerName" || key === "playerNumber" || key === "speed") setScoreNotice("");
  };

  useEffect(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem(SCORE_STORAGE_KEY) ?? "[]");
      if (!Array.isArray(stored)) return;
      const validScores = stored
        .filter((item): item is ScoreRecord => (
          typeof item?.name === "string"
          && (item.playerNumber === undefined || typeof item.playerNumber === "string")
          && typeof item?.speed === "number"
          && Number.isFinite(item.speed)
          && typeof item?.updatedAt === "number"
        ))
        .sort((a, b) => b.speed - a.speed || a.updatedAt - b.updatedAt);
      setScores(validScores);
    } catch {
      window.localStorage.removeItem(SCORE_STORAGE_KEY);
    }
  }, []);

  const saveScoreAndRank = () => {
    const name = state.playerName.trim();
    const playerNumber = state.playerNumber.trim();
    const enteredSpeed = Math.round(state.speed || 0);
    if (!name || enteredSpeed <= 0) {
      setScoreNotice("请先填写参赛成员和有效发球速度");
      return null;
    }

    const existing = scores.find((record) => (
      playerNumber
        ? record.playerNumber === playerNumber
        : !record.playerNumber && record.name === name
    ));
    const bestSpeed = Math.max(existing?.speed ?? 0, enteredSpeed);
    const nextRecord: ScoreRecord = { name, playerNumber, speed: bestSpeed, updatedAt: Date.now() };
    const nextScores = [
      ...scores.filter((record) => (
        playerNumber
          ? record.playerNumber !== playerNumber
          : Boolean(record.playerNumber) || record.name !== name
      )),
      nextRecord,
    ]
      .sort((a, b) => b.speed - a.speed || a.updatedAt - b.updatedAt);
    const rank = 1 + nextScores.filter((record) => record.speed > bestSpeed).length;
    const rankedState = { ...state, playerName: name, playerNumber, speed: bestSpeed, rank: String(rank) };

    window.localStorage.setItem(SCORE_STORAGE_KEY, JSON.stringify(nextScores));
    setScores(nextScores);
    setState(rankedState);
    setScoreNotice(
      existing && enteredSpeed < existing.speed
        ? `已保留 ${playerNumber ? `${playerNumber}号 ` : ""}${name} 的最高纪录 ${bestSpeed} km/h，当前第 ${rank} 名`
        : `成绩已保存，当前第 ${rank} 名`,
    );
    return rankedState;
  };

  const deleteScore = (target: ScoreRecord) => {
    const label = `${target.playerNumber ? `${target.playerNumber}号 ` : ""}${target.name}`;
    if (!window.confirm(`确定删除 ${label} 的成绩吗？`)) return;
    const nextScores = scores.filter((record) => (
      target.playerNumber
        ? record.playerNumber !== target.playerNumber
        : Boolean(record.playerNumber) || record.name !== target.name
    ));
    window.localStorage.setItem(SCORE_STORAGE_KEY, JSON.stringify(nextScores));
    setScores(nextScores);
    setState((prev) => {
      const currentRecord = nextScores.find((record) => (
        prev.playerNumber
          ? record.playerNumber === prev.playerNumber
          : !record.playerNumber && record.name === prev.playerName.trim()
      ));
      const currentRank = currentRecord
        ? 1 + nextScores.filter((record) => record.speed > currentRecord.speed).length
        : null;
      return { ...prev, rank: currentRank ? String(currentRank) : "" };
    });
    setScoreNotice(`已删除 ${label} 的成绩，请重新填写正确数据`);
  };

  const clearEventData = () => {
    if (!window.confirm("活动结束后将清空全部成绩、当前表单和照片，且无法恢复。确定继续吗？")) return;
    window.localStorage.removeItem(SCORE_STORAGE_KEY);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    imageRef.current = null;
    setPhotoUrl(null);
    setScores([]);
    setState((prev) => ({
      ...prev,
      playerName: "",
      playerNumber: "",
      speed: 0,
      rank: "",
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    }));
    setActiveTab("content");
    setScoreNotice("本次活动数据已全部清空");
  };

  const exportLeaderboard = () => {
    if (scores.length === 0) {
      setScoreNotice("当前还没有已保存的成绩，暂时无法生成总榜");
      return;
    }

    setIsRankingExporting(true);
    const boardWidth = 1080;
    const rowHeight = 88;
    const listTop = 520;
    const boardHeight = Math.max(1920, listTop + scores.length * rowHeight + 190);
    const board = document.createElement("canvas");
    board.width = boardWidth;
    board.height = boardHeight;
    const ctx = board.getContext("2d");
    if (!ctx) {
      setIsRankingExporting(false);
      return;
    }

    const background = ctx.createLinearGradient(0, 0, boardWidth, boardHeight);
    background.addColorStop(0, "#f7fbfd");
    background.addColorStop(0.56, "#eaf3f8");
    background.addColorStop(1, "#dceaf2");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, boardWidth, boardHeight);

    const logoField = ctx.createLinearGradient(0, 0, boardWidth, 0);
    logoField.addColorStop(0, "#078bc8");
    logoField.addColorStop(0.5, "#20b8eb");
    logoField.addColorStop(1, "#0783c1");
    ctx.fillStyle = logoField;
    ctx.fillRect(0, 0, boardWidth, 172);

    const logoY = 42;
    const gap = 15;
    const slotW = 182;
    const logoStartX = (boardWidth - slotW * 5 - gap * 4) / 2;
    logoImagesRef.current.forEach((logo, index) => {
      if (!logo) return;
      const x = logoStartX + index * (slotW + gap);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 8, logoY, slotW - 16, 92);
      ctx.clip();
      drawCover(ctx, logo, x + 8, logoY, slotW - 16, 92, 1, 0, 0, true);
      ctx.restore();
    });

    ctx.fillStyle = LIME;
    ctx.fillRect(62, 226, 12, 122);
    ctx.fillStyle = "rgba(23,50,74,.58)";
    ctx.textAlign = "left";
    ctx.font = "800 25px \"PingFang SC\", sans-serif";
    ctx.fillText(state.eventName || "最快发球手挑战赛", 104, 262);
    ctx.fillStyle = NAVY;
    ctx.font = "950 68px \"PingFang SC\", sans-serif";
    ctx.fillText("发球速度总榜", 102, 337);

    const generatedDate = new Date().toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric" });
    ctx.fillStyle = "rgba(23,50,74,.55)";
    ctx.font = "700 22px \"PingFang SC\", sans-serif";
    ctx.fillText(`共 ${scores.length} 位选手  ·  按个人最高发球速度排名`, 104, 390);
    ctx.textAlign = "right";
    ctx.fillText(generatedDate, 1018, 390);

    roundRect(ctx, 60, 430, 960, 58, 14);
    ctx.fillStyle = NAVY;
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.72)";
    ctx.font = "800 19px \"PingFang SC\", sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("排名", 92, 468);
    ctx.fillText("选手编号", 230, 468);
    ctx.fillText("参赛成员", 430, 468);
    ctx.textAlign = "right";
    ctx.fillText("最高速度", 978, 468);

    scores.forEach((record, index) => {
      const rank = 1 + scores.filter((item) => item.speed > record.speed).length;
      const y = listTop + index * rowHeight;
      roundRect(ctx, 60, y, 960, 72, 14);
      ctx.fillStyle = index % 2 === 0 ? "rgba(255,255,255,.92)" : "rgba(242,249,252,.94)";
      ctx.fill();

      roundRect(ctx, 82, y + 13, 92, 46, 11);
      ctx.fillStyle = rank === 1 ? LIME : rank <= 3 ? "rgba(61,180,229,.18)" : "rgba(23,50,74,.07)";
      ctx.fill();
      ctx.fillStyle = rank === 1 ? NAVY : rank <= 3 ? "#1597cf" : "rgba(23,50,74,.58)";
      ctx.textAlign = "center";
      ctx.font = "900 21px \"PingFang SC\", sans-serif";
      ctx.fillText(`第 ${rank} 名`, 128, y + 44);

      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(23,50,74,.5)";
      ctx.font = "800 22px Arial, sans-serif";
      ctx.fillText(record.playerNumber || "—", 230, y + 45);
      ctx.fillStyle = NAVY;
      fillTextFitted(ctx, record.name, 430, y + 48, 300, 31, 900);
      ctx.textAlign = "right";
      ctx.fillStyle = rank === 1 ? LIME : CYAN;
      ctx.font = "950 36px Arial, sans-serif";
      ctx.fillText(String(record.speed), 910, y + 50);
      ctx.fillStyle = "rgba(23,50,74,.48)";
      ctx.font = "800 17px Arial, sans-serif";
      ctx.fillText("km/h", 978, y + 49);
    });

    ctx.fillStyle = "rgba(23,50,74,.14)";
    ctx.fillRect(60, boardHeight - 126, 960, 2);
    ctx.fillStyle = "rgba(23,50,74,.52)";
    ctx.textAlign = "left";
    ctx.font = "700 21px \"PingFang SC\", sans-serif";
    ctx.fillText("本榜单依据每位选手的现场最高成绩自动生成", 60, boardHeight - 76);
    ctx.textAlign = "right";
    ctx.fillStyle = CYAN;
    ctx.font = "900 21px Arial, sans-serif";
    ctx.fillText("SERVE  /  RANKING  /  RECORD", 1020, boardHeight - 76);

    board.toBlob((blob) => {
      if (!blob) {
        setScoreNotice("总榜生成失败，请稍后重试");
        setIsRankingExporting(false);
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${state.eventName || "最快发球手挑战赛"}-发球速度总榜.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      setScoreNotice(`活动总榜已生成，共 ${scores.length} 位选手`);
      setIsRankingExporting(false);
    }, "image/png", 1);
  };

  useEffect(() => {
    if (!photoUrl) {
      imageRef.current = null;
      return;
    }
    loadImage(photoUrl).then((image) => {
      imageRef.current = image;
      setState((prev) => ({ ...prev }));
    });
  }, [photoUrl]);

  useEffect(() => {
    Promise.all(logoUrls.map((url) => (url ? loadImage(url).catch(() => null) : Promise.resolve(null)))).then((images) => {
      logoImagesRef.current = images;
      setState((prev) => ({ ...prev }));
    });
  }, [logoUrls]);

  const renderPoster = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const visualState = renderStateRef.current ?? state;
    const visualMeta = speedMeta(visualState.speed);
    ctx.clearRect(0, 0, POSTER_W, POSTER_H);

    const bg = ctx.createLinearGradient(0, 0, POSTER_W, POSTER_H);
    bg.addColorStop(0, "#f7fbfd");
    bg.addColorStop(0.55, "#eaf2f7");
    bg.addColorStop(1, "#dceaf2");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, POSTER_W, POSTER_H);

    // A single saturated logo field keeps white marks legible and fades into the page.
    const logoField = ctx.createLinearGradient(0, 0, POSTER_W, 0);
    logoField.addColorStop(0, "#078bc8");
    logoField.addColorStop(0.5, "#20b8eb");
    logoField.addColorStop(1, "#0783c1");
    ctx.fillStyle = logoField;
    ctx.fillRect(0, 0, POSTER_W, 172);

    const photo = imageRef.current;
    ctx.strokeStyle = "rgba(23,50,74,.13)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(120, 1800);
    ctx.lineTo(960, 1800);
    ctx.lineTo(800, 500);
    ctx.lineTo(280, 500);
    ctx.closePath();
    ctx.stroke();
    for (let i = 0; i < 11; i += 1) {
      ctx.fillStyle = `rgba(61,180,229,${0.035 + i * 0.004})`;
      ctx.fillRect(0, 420 + i * 90, POSTER_W, 1);
    }

    const glow = ctx.createRadialGradient(720, 790, 30, 720, 790, 560);
    glow.addColorStop(0, "rgba(61,180,229,.14)");
    glow.addColorStop(0.55, "rgba(157,204,42,.07)");
    glow.addColorStop(1, "rgba(61,180,229,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 260, POSTER_W, 1200);

    // Five fixed logo slots.
    const logoY = 56;
    const gap = 15;
    const slotW = 182;
    const logoStartX = (POSTER_W - slotW * 5 - gap * 4) / 2;
    logoImagesRef.current.forEach((logo, index) => {
      const x = logoStartX + index * (slotW + gap);
      if (logo) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x + 8, logoY, slotW - 16, 92);
        ctx.clip();
        drawCover(ctx, logo, x + 8, logoY, slotW - 16, 92, 1, 0, 0, true);
        ctx.restore();
      } else {
        ctx.fillStyle = "rgba(255,255,255,.82)";
        ctx.font = "700 24px Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`LOGO ${index + 1}`, x + slotW / 2, logoY + 57);
      }
    });

    // Event title strip.
    ctx.textAlign = "left";
    ctx.fillStyle = LIME;
    ctx.fillRect(62, 196, 12, 104);
    ctx.fillStyle = NAVY;
    fillTextFitted(ctx, visualState.eventName, 104, 266, 900, 64, 900);
    ctx.fillStyle = "rgba(23,50,74,.55)";
    ctx.font = "700 25px Arial, sans-serif";
    ctx.letterSpacing = "5px";
    ctx.fillText("SERVE SPEED  ·  PERSONAL RECORD", 106, 315);
    ctx.letterSpacing = "0px";

    // Speed-line motif.
    ctx.save();
    ctx.strokeStyle = CYAN;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.6;
    for (let i = 0; i < 7; i += 1) {
      const y = 355 + i * 18;
      ctx.beginPath();
      ctx.moveTo(690 + i * 25, y);
      ctx.lineTo(1030, y - 62);
      ctx.stroke();
    }
    ctx.restore();

    const photoFrame = visualState.align === "left"
      ? { x: 0, y: 370, w: 720, h: 1120 }
      : visualState.align === "right"
        ? { x: 360, y: 370, w: 720, h: 1120 }
        : { x: 105, y: 390, w: 870, h: 990 };

    if (photo) {
      ctx.save();
      ctx.beginPath();
      if (visualState.align === "left") {
        ctx.moveTo(photoFrame.x, photoFrame.y);
        ctx.lineTo(photoFrame.x + photoFrame.w, photoFrame.y + 42);
        ctx.lineTo(photoFrame.x + photoFrame.w - 150, photoFrame.y + photoFrame.h);
        ctx.lineTo(photoFrame.x, photoFrame.y + photoFrame.h);
      } else if (visualState.align === "right") {
        ctx.moveTo(photoFrame.x + 140, photoFrame.y);
        ctx.lineTo(photoFrame.x + photoFrame.w, photoFrame.y);
        ctx.lineTo(photoFrame.x + photoFrame.w, photoFrame.y + photoFrame.h);
        ctx.lineTo(photoFrame.x, photoFrame.y + photoFrame.h);
      } else {
        roundRect(ctx, photoFrame.x, photoFrame.y, photoFrame.w, photoFrame.h, 44);
      }
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = "#d8e6ee";
      ctx.fillRect(photoFrame.x, photoFrame.y, photoFrame.w, photoFrame.h);
      const cropScale = visualState.scale * (visualState.cropMode === "focus" ? 1.18 : 1);
      drawCover(
        ctx,
        photo,
        photoFrame.x,
        photoFrame.y,
        photoFrame.w,
        photoFrame.h,
        cropScale,
        visualState.offsetX,
        visualState.offsetY,
        visualState.cropMode === "contain",
      );
      const photoShade = ctx.createLinearGradient(photoFrame.x, photoFrame.y, photoFrame.x + photoFrame.w, photoFrame.y + photoFrame.h);
      photoShade.addColorStop(0, "rgba(255,255,255,.01)");
      photoShade.addColorStop(1, "rgba(23,50,74,.12)");
      ctx.fillStyle = photoShade;
      ctx.fillRect(photoFrame.x, photoFrame.y, photoFrame.w, photoFrame.h);
      ctx.restore();
    } else {
      ctx.save();
      ctx.setLineDash([14, 14]);
      ctx.strokeStyle = "rgba(61,180,229,.65)";
      ctx.lineWidth = 4;
      roundRect(ctx, 98, 410, 884, 800, 38);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(23,50,74,.86)";
      ctx.font = "800 44px \"PingFang SC\", sans-serif";
      ctx.fillText("上传打卡照片", POSTER_W / 2, 790);
      ctx.fillStyle = "rgba(23,50,74,.52)";
      ctx.font = "500 28px \"PingFang SC\", sans-serif";
      ctx.fillText("横图、竖图、多人背景都可以", POSTER_W / 2, 848);
      ctx.restore();
    }

    // Player name tag.
    const nameY = visualState.align === "center" ? 1320 : 1180;
    ctx.save();
    ctx.shadowColor = "rgba(61,92,116,.22)";
    ctx.shadowBlur = 24;
    roundRect(ctx, 62, nameY, 490, 116, 18);
    ctx.fillStyle = LIME;
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = NAVY;
    ctx.textAlign = "left";
    fillTextFitted(ctx, visualState.playerName || "参赛成员", 94, nameY + 78, visualState.playerNumber ? 292 : 420, 58, 900);
    if (visualState.playerNumber) {
      ctx.fillStyle = "rgba(23,50,74,.68)";
      ctx.textAlign = "right";
      ctx.font = "900 27px Arial, sans-serif";
      ctx.fillText(`NO. ${visualState.playerNumber}`, 520, nameY + 72);
    }

    // Speed board: sits opposite the player, or lower when centered.
    const panel = visualState.align === "left"
      ? { x: 535, y: 730, w: 500, h: 455 }
      : visualState.align === "right"
        ? { x: 45, y: 730, w: 500, h: 455 }
        : { x: 420, y: 1040, w: 615, h: 420 };
    ctx.save();
    ctx.shadowColor = "rgba(55,91,116,.24)";
    ctx.shadowBlur = 42;
    roundRect(ctx, panel.x, panel.y, panel.w, panel.h, 34);
    ctx.fillStyle = "rgba(255,255,255,.96)";
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(61,180,229,.9)";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = "rgba(23,50,74,.72)";
    ctx.font = "800 28px \"PingFang SC\", sans-serif";
    ctx.letterSpacing = "4px";
    ctx.textAlign = "left";
    ctx.fillText("我的发球最新纪录", panel.x + 36, panel.y + 66);
    ctx.letterSpacing = "0px";
    ctx.textAlign = "center";
    ctx.fillStyle = LIME;
    ctx.font = `950 ${visualState.align === "center" ? 226 : 210}px Arial, sans-serif`;
    ctx.fillText(String(Math.round(visualState.speed || 0)), panel.x + panel.w / 2, panel.y + 282);
    ctx.fillStyle = CYAN;
    ctx.font = "900 74px Arial, sans-serif";
    ctx.fillText("km/h", panel.x + panel.w / 2, panel.y + 380);

    // Bottom result dashboard.
    const dashboardY = 1512;
    ctx.fillStyle = "rgba(247,251,253,.96)";
    ctx.fillRect(0, dashboardY, POSTER_W, POSTER_H - dashboardY);
    ctx.fillStyle = CYAN;
    ctx.fillRect(0, dashboardY, 760, 8);
    ctx.fillStyle = LIME;
    ctx.fillRect(760, dashboardY, 320, 8);
    const stats = [
      { label: "现场排名", value: visualState.rank ? `第 ${visualState.rank} 名` : "待更新" },
      { label: "速度等级", value: visualMeta.level },
    ];
    stats.forEach((stat, index) => {
      const x = 100 + index * 510;
      if (index > 0) {
        ctx.fillStyle = "rgba(23,50,74,.16)";
        ctx.fillRect(540, dashboardY + 78, 2, 188);
      }
      ctx.fillStyle = "rgba(23,50,74,.55)";
      ctx.font = "700 25px \"PingFang SC\", sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(stat.label, x, dashboardY + 104);
      ctx.fillStyle = index === 1 ? LIME : NAVY;
      fillTextFitted(ctx, stat.value, x, dashboardY + 174, 370, 52, 900);
    });
    ctx.fillStyle = "rgba(23,50,74,.14)";
    ctx.fillRect(60, 1778, 960, 2);
    ctx.fillStyle = "rgba(23,50,74,.5)";
    ctx.font = "600 25px \"PingFang SC\", sans-serif";
    ctx.fillText("我的发球最新纪录", 60, 1843);
    ctx.textAlign = "right";
    ctx.fillStyle = CYAN;
    ctx.font = "900 25px Arial, sans-serif";
    ctx.fillText("SERVE  /  RECORD  /  SHARE", 1020, 1843);
  }, [state]);

  useEffect(() => {
    renderPoster();
  }, [renderPoster, photoUrl, logoUrls]);

  const handlePhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(URL.createObjectURL(file));
    setState((prev) => ({ ...prev, scale: 1, offsetX: 0, offsetY: 0 }));
    setActiveTab("photo");
  };

  const exportPoster = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rankedState = saveScoreAndRank();
    if (!rankedState) return;
    renderStateRef.current = rankedState;
    setIsExporting(true);
    renderPoster();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    canvas.toBlob((blob) => {
      if (!blob) {
        renderStateRef.current = null;
        setIsExporting(false);
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${rankedState.playerNumber ? `${rankedState.playerNumber}-` : ""}${rankedState.playerName || "参赛成员"}-${Math.round(rankedState.speed)}kmh-战绩海报.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      renderStateRef.current = null;
      setIsExporting(false);
    }, "image/png", 1);
  };

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!photoUrl) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointersRef.current.size === 1) {
      dragRef.current = { x: event.clientX, y: event.clientY, offsetX: state.offsetX, offsetY: state.offsetY };
    } else if (pointersRef.current.size === 2) {
      const points = [...pointersRef.current.values()];
      pinchRef.current = { distance: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y), scale: state.scale };
    }
  };

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointersRef.current.size === 2 && pinchRef.current) {
      const points = [...pointersRef.current.values()];
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      update("scale", Math.min(2.4, Math.max(0.72, pinchRef.current.scale * (distance / pinchRef.current.distance))));
      return;
    }
    if (pointersRef.current.size === 1 && dragRef.current) {
      const drag = dragRef.current;
      const rect = event.currentTarget.getBoundingClientRect();
      const ratio = POSTER_W / rect.width;
      setState((prev) => ({
        ...prev,
        offsetX: drag.offsetX + (event.clientX - drag.x) * ratio,
        offsetY: drag.offsetY + (event.clientY - drag.y) * ratio,
      }));
    }
  };

  const endPointer = (event: PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (pointersRef.current.size === 0) dragRef.current = null;
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <span className="eyebrow">SERVE RECORD STUDIO</span>
          <h1>发球战绩海报生成器</h1>
        </div>
        <span className="version-chip">V1</span>
      </header>

      <section className="workspace">
        <div className="preview-column">
          <div className="preview-heading">
            <div>
              <span className="section-kicker">实时预览</span>
              <strong>1080 × 1920</strong>
            </div>
            <span className="live-dot"><i /> 已同步</span>
          </div>
          <div className="poster-stage">
            <canvas
              ref={canvasRef}
              width={POSTER_W}
              height={POSTER_H}
              aria-label="战绩海报实时预览，可拖动照片调整位置"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endPointer}
              onPointerCancel={endPointer}
            />
            {photoUrl && <span className="gesture-tip">单指拖动 · 双指缩放</span>}
          </div>
          <button className="desktop-export primary-button" onClick={exportPoster} disabled={isExporting}>
            {isExporting ? "正在生成…" : "生成并保存 PNG"}
          </button>
        </div>

        <div className="editor-column">
          <nav className="tabs" aria-label="海报编辑选项">
            {([
              ["content", "战绩信息"],
              ["photo", "照片构图"],
              ["brand", "活动 Logo"],
            ] as const).map(([id, label]) => (
              <button key={id} className={activeTab === id ? "active" : ""} onClick={() => setActiveTab(id)}>{label}</button>
            ))}
          </nav>

          {activeTab === "content" && (
            <section className="control-card">
              <div className="card-title"><span>01</span><div><h2>填写活动数据</h2><p>海报会随输入即时更新</p></div></div>
              <label className="field"><span>活动名称</span><input value={state.eventName} maxLength={20} onChange={(e) => update("eventName", e.target.value)} /></label>
              <div className="field-row member-row">
                <label className="field"><span>参赛成员</span><input value={state.playerName} maxLength={12} onChange={(e) => update("playerName", e.target.value)} /></label>
                <label className="field"><span>选手编号</span><input inputMode="numeric" placeholder="例如 018" value={state.playerNumber} maxLength={8} onChange={(e) => update("playerNumber", e.target.value.replace(/[^0-9A-Za-z-]/g, ""))} /></label>
              </div>
              <div className="field-row">
                <label className="field speed-field"><span>发球速度</span><div className="unit-input"><input type="number" inputMode="numeric" min="0" max="260" value={state.speed} onChange={(e) => update("speed", Math.min(260, Math.max(0, Number(e.target.value))))} /><b>km/h</b></div></label>
                <label className="field"><span>当前排名 <em>自动计算</em></span><input type="text" readOnly placeholder="保存后生成" value={state.rank ? `第 ${state.rank} 名` : ""} /></label>
              </div>
              <button className="rank-button" type="button" onClick={saveScoreAndRank}>保存成绩并计算排名</button>
              {scoreNotice && <p className="score-notice" role="status">{scoreNotice}</p>}
              <div className="auto-result">
                <div><span>自动判定等级</span><strong>{meta.level}</strong></div>
              </div>
              <details className="leaderboard">
                <summary>本机成绩榜 · 已记录 {scores.length} 人</summary>
                <div className="leaderboard-body">
                  {scores.length === 0 ? (
                    <p>保存第一条成绩后，排名会在这里自动生成。</p>
                  ) : (
                    <ol>
                      {scores.map((record) => {
                        const rank = 1 + scores.filter((item) => item.speed > record.speed).length;
                        return (
                          <li key={`${record.playerNumber || "name"}-${record.name}`}>
                            <b>第 {rank} 名</b><span>{record.playerNumber ? `${record.playerNumber} · ` : ""}{record.name}</span><strong>{record.speed} <small>km/h</small></strong>
                            <button className="delete-score" type="button" onClick={() => deleteScore(record)} aria-label={`删除 ${record.name} 的成绩`}>删除</button>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                  {scores.length > 0 && <p className="leaderboard-tip">如成绩输入有误，请删除该条后重新录入。</p>}
                  <button className="ranking-export-button" type="button" onClick={exportLeaderboard} disabled={isRankingExporting || scores.length === 0}>
                    {isRankingExporting ? "正在生成总榜…" : "生成活动总榜 PNG"}
                  </button>
                  <button className="clear-scores" type="button" onClick={clearEventData}>活动结束，清空全部数据</button>
                </div>
              </details>
              <label className={`upload-card ${photoUrl ? "has-file" : ""}`}>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhoto} />
                <span className="upload-icon">＋</span>
                <div><strong>{photoUrl ? "更换打卡照片" : "上传打卡照片"}</strong><small>支持竖图、横图与复杂现场背景</small></div>
              </label>
            </section>
          )}

          {activeTab === "photo" && (
            <section className="control-card">
              <div className="card-title"><span>02</span><div><h2>调整人物构图</h2><p>照片不规整也能自动形成双层画面</p></div></div>
              {!photoUrl && <label className="empty-upload"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhoto} /><b>先上传一张打卡照片</b><span>照片只在当前浏览器内处理</span></label>}
              <div className={!photoUrl ? "controls-disabled" : ""}>
                <fieldset className="segmented-field"><legend>照片处理</legend><div className="segmented">
                  {([ ["fill", "自动填充"], ["contain", "完整保留"], ["focus", "人物突出"] ] as const).map(([id, label]) => <button key={id} className={state.cropMode === id ? "active" : ""} onClick={() => update("cropMode", id)} disabled={!photoUrl}>{label}</button>)}
                </div></fieldset>
                <fieldset className="segmented-field"><legend>人物位置</legend><div className="segmented">
                  {([ ["left", "靠左"], ["center", "居中"], ["right", "靠右"] ] as const).map(([id, label]) => <button key={id} className={state.align === id ? "active" : ""} onClick={() => update("align", id)} disabled={!photoUrl}>{label}</button>)}
                </div></fieldset>
                <label className="range-field"><span><b>照片缩放</b><output>{Math.round(state.scale * 100)}%</output></span><input type="range" min="0.72" max="2.4" step="0.01" value={state.scale} onChange={(e) => update("scale", Number(e.target.value))} disabled={!photoUrl} /></label>
                <button className="secondary-button" onClick={() => setState((prev) => ({ ...prev, scale: 1, offsetX: 0, offsetY: 0 }))} disabled={!photoUrl}>恢复默认构图</button>
              </div>
            </section>
          )}

          {activeTab === "brand" && (
            <section className="control-card">
              <div className="card-title"><span>03</span><div><h2>配置五个活动 Logo</h2><p>顺序与海报顶部从左到右一致</p></div></div>
              <div className="logo-grid">
                {logoUrls.map((url, index) => (
                  <div className="logo-upload fixed-logo" key={index}>
                    <img src={url} alt={`固定 Logo ${index + 1}`} />
                    <b>{index + 1}</b>
                  </div>
                ))}
              </div>
              <p className="privacy-note">五个 Logo 已固定，按 1、2、3、4、5 从左到右排列。照片仍只在本机生成，不会上传服务器。</p>
            </section>
          )}
        </div>
      </section>

      <footer className="mobile-action">
        <button className="primary-button" onClick={exportPoster} disabled={isExporting}>{isExporting ? "正在生成…" : "生成并保存 PNG"}</button>
      </footer>
    </main>
  );
}
