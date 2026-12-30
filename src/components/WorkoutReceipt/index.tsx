import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import type { Activity } from '@/utils/utils';
import type { TaxonomyMode } from '@/utils/workoutTaxonomy';
import {
  BACKDROP_PRESETS,
  BLUR_RANGE,
  DIM_RANGE,
  isCustomTinted,
  normalizeBackdrop,
  PAD_RANGE,
  paintSwatch,
  TEAL_DEFAULT,
} from './backgrounds';
import { buildPeriodOptions, buildReceiptModel } from './receiptData';
import { renderReceiptToCanvas } from './renderReceipt';
import styles from './style.module.css';
import type {
  ReceiptBackdropConfig,
  ReceiptBackdropId,
  ReceiptLang,
  ReceiptMetric,
  ReceiptSpan,
} from './types';

export interface WorkoutReceiptStudioProps {
  activities: Activity[];
  taxonomyMode: TaxonomyMode;
  sportFilter: string;
  span: ReceiptSpan;
  periodKey: string;
  onSpanChange: (_span: ReceiptSpan) => void;
  onPeriodChange: (_periodKey: string) => void;
}

const STORAGE_KEY = 'workouts_receipt_bg_v1';

const SPAN_OPTIONS: Array<{ key: ReceiptSpan; label: string }> = [
  { key: 'day', label: '日' },
  { key: 'week', label: '周' },
  { key: 'month', label: '月' },
  { key: 'year', label: '年' },
  { key: 'all', label: '全部' },
];

const METRIC_OPTIONS: Array<{ key: ReceiptMetric; label: string }> = [
  { key: 'kcal', label: '消耗' },
  { key: 'hours', label: '时长' },
  { key: 'trimp', label: 'TRIMP' },
];

const LANG_OPTIONS: Array<{ key: ReceiptLang; label: string }> = [
  { key: 'zh', label: '中' },
  { key: 'en', label: 'EN' },
];

function loadSavedBackdrop(): ReceiptBackdropConfig {
  if (typeof window === 'undefined') return normalizeBackdrop(null);
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return normalizeBackdrop(null);
    return normalizeBackdrop(JSON.parse(raw));
  } catch {
    return normalizeBackdrop(null);
  }
}

function saveBackdrop(bg: ReceiptBackdropConfig): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bg));
    return true;
  } catch {
    return false;
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Read failed'));
    reader.readAsDataURL(file);
  });
}

async function compressImageFile(file: File): Promise<string> {
  const dataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(dataUrl);
  if (!img || !img.naturalWidth || !img.naturalHeight) {
    throw new Error('Invalid image');
  }
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  let result = '';
  for (const maxEdge of [960, 760, 600, 480]) {
    const scale = Math.min(1, maxEdge / Math.max(iw, ih));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(iw * scale));
    canvas.height = Math.max(1, Math.round(ih * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.82, 0.72, 0.62]) {
      result = canvas.toDataURL('image/jpeg', quality);
      if (result.length <= 90_000) return result;
    }
  }
  return result;
}

const BackdropSwatch = React.memo(
  ({
    id,
    config,
    customImg,
    label,
    selected,
    onPick,
  }: {
    id: ReceiptBackdropId;
    config: ReceiptBackdropConfig;
    customImg: HTMLImageElement | null;
    label: string;
    selected: boolean;
    onPick: (_id: ReceiptBackdropId) => void;
  }) => {
    const ref = useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
      if (ref.current) {
        paintSwatch(ref.current, id, config, customImg);
      }
    }, [id, config, customImg]);

    return (
      <button
        type="button"
        className={styles.swatch}
        aria-pressed={selected}
        aria-label={label}
        title={label}
        onClick={() => onPick(id)}
      >
        <canvas ref={ref} className={styles.swatchCanvas} aria-hidden="true" />
      </button>
    );
  }
);

function attachPopoverAnchorFallback(
  pop: HTMLElement | null,
  trigger: HTMLElement | null,
  align: 'start' | 'end'
): (() => void) | undefined {
  if (!pop || !trigger) return undefined;
  const supportsAnchor =
    typeof CSS !== 'undefined' && CSS.supports('position-area: block-end');
  if (supportsAnchor) return undefined;

  const onToggle = (event: Event) => {
    const toggleEvent = event as ToggleEvent;
    if (toggleEvent.newState !== 'open') return;
    const tRect = trigger.getBoundingClientRect();
    const pRect = pop.getBoundingClientRect();
    const below = tRect.bottom + 6 + pRect.height <= window.innerHeight - 12;
    const top = below
      ? tRect.bottom + 6
      : Math.max(12, tRect.top - pRect.height - 6);
    const rawLeft = align === 'end' ? tRect.right - pRect.width : tRect.left;
    const left = Math.max(
      12,
      Math.min(rawLeft, window.innerWidth - pRect.width - 12)
    );
    pop.style.top = `${Math.round(top)}px`;
    pop.style.left = `${Math.round(left)}px`;
  };

  pop.addEventListener('toggle', onToggle);
  return () => pop.removeEventListener('toggle', onToggle);
}

const WorkoutReceiptStudio: React.FC<WorkoutReceiptStudioProps> = ({
  activities,
  taxonomyMode,
  sportFilter,
  span,
  periodKey,
  onSpanChange,
  onPeriodChange,
}) => {
  const [metric, setMetric] = useState<ReceiptMetric>('kcal');
  const [lang, setLang] = useState<ReceiptLang>('zh');
  const [bg, setBg] = useState<ReceiptBackdropConfig>(loadSavedBackdrop);
  const [loadedCustom, setLoadedCustom] = useState<{
    src: string;
    img: HTMLImageElement | null;
  } | null>(null);
  const customImg =
    bg.image && loadedCustom?.src === bg.image ? loadedCustom.img : null;
  const [fitMode, setFitMode] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [copiedFeedback, setCopiedFeedback] = useState(false);
  const [status, setStatus] = useState<{ text: string; error?: boolean }>({
    text: '',
  });

  const periodPopId = useId();
  const bgPopId = useId();
  const padInputId = useId();
  const blurInputId = useId();
  const dimInputId = useId();
  const canvasId = useId();

  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chipCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const periodTriggerRef = useRef<HTMLButtonElement | null>(null);
  const periodPopoverRef = useRef<HTMLDivElement | null>(null);
  const bgTriggerRef = useRef<HTMLButtonElement | null>(null);
  const bgPopoverRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const renderTokenRef = useRef(0);
  const statusTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const lastStatusRef = useRef('');

  const announceStatus = useCallback(
    (rawMessage: string, error = false, keep = false) => {
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
        statusTimerRef.current = null;
      }
      // Append non-breaking space when repeating identical announcements so VoiceOver reads them again
      let message = rawMessage;
      if (message && message === lastStatusRef.current) {
        message = `${message}\u00A0`;
      }
      lastStatusRef.current = rawMessage;
      setStatus({ text: message, error });
      if (rawMessage && !keep) {
        statusTimerRef.current = window.setTimeout(() => {
          setStatus({ text: '' });
          statusTimerRef.current = null;
        }, 4000);
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const updateBackdrop = useCallback(
    (patch: Partial<ReceiptBackdropConfig>) => {
      setBg((prev) => {
        const next = normalizeBackdrop({ ...prev, ...patch });
        if (!saveBackdrop(next) && patch.image) {
          announceStatus('背景图片较大，仅在当前会话生效', false);
        }
        return next;
      });
    },
    [announceStatus]
  );

  // Load custom image element asynchronously when data URL changes
  useEffect(() => {
    if (!bg.image) return undefined;
    let active = true;
    const src = bg.image;
    void loadImageElement(src).then((img) => {
      if (active) setLoadedCustom({ src, img });
    });
    return () => {
      active = false;
    };
  }, [bg.image]);

  // Paint small backdrop preview chip inside the toolbar button
  useEffect(() => {
    if (chipCanvasRef.current) {
      paintSwatch(chipCanvasRef.current, bg.bg, bg, customImg);
    }
  }, [bg, customImg]);

  // Popover positioning fallback only where CSS Anchor Positioning is unsupported
  useEffect(() => {
    const cleanPeriod = attachPopoverAnchorFallback(
      periodPopoverRef.current,
      periodTriggerRef.current,
      'start'
    );
    const cleanBg = attachPopoverAnchorFallback(
      bgPopoverRef.current,
      bgTriggerRef.current,
      'end'
    );
    return () => {
      cleanPeriod?.();
      cleanBg?.();
    };
  }, []);

  // Roving tabindex fallback only when native focusgroup is unsupported
  useEffect(() => {
    const bar = toolbarRef.current;
    if (!bar || 'focusGroup' in HTMLElement.prototype) return undefined;

    const getItems = () =>
      Array.from(bar.querySelectorAll<HTMLButtonElement>('button')).filter(
        (btn) => !btn.hidden
      );

    const init = getItems();
    init.forEach((btn, idx) => {
      btn.tabIndex = idx === 0 ? 0 : -1;
    });

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLButtonElement | null;
      if (!target || target.tagName !== 'BUTTON') return;
      getItems().forEach((btn) => {
        btn.tabIndex = btn === target ? 0 : -1;
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const items = getItems();
      if (!items.length) return;
      const current = items.indexOf(
        document.activeElement as HTMLButtonElement
      );
      if (current === -1) return;

      const rtl = getComputedStyle(bar).direction === 'rtl';
      let nextIdx: number;
      if (e.key === 'ArrowRight') {
        nextIdx = (current + (rtl ? -1 : 1) + items.length) % items.length;
      } else if (e.key === 'ArrowLeft') {
        nextIdx = (current + (rtl ? 1 : -1) + items.length) % items.length;
      } else if (e.key === 'Home') {
        nextIdx = 0;
      } else if (e.key === 'End') {
        nextIdx = items.length - 1;
      } else {
        return;
      }

      e.preventDefault();
      const target = items[nextIdx];
      items.forEach((btn) => {
        btn.tabIndex = btn === target ? 0 : -1;
      });
      target.focus();
    };

    bar.addEventListener('focusin', onFocusIn);
    bar.addEventListener('keydown', onKeyDown);
    return () => {
      bar.removeEventListener('focusin', onFocusIn);
      bar.removeEventListener('keydown', onKeyDown);
    };
  }, [span]);

  const periodOptions = useMemo(
    () =>
      buildPeriodOptions(
        activities,
        span,
        sportFilter,
        taxonomyMode,
        metric,
        lang
      ),
    [activities, span, sportFilter, taxonomyMode, metric, lang]
  );

  const effectivePeriodKey = periodOptions.some((p) => p.key === periodKey)
    ? periodKey
    : (periodOptions[0]?.key ?? '');

  const currentIdx = periodOptions.findIndex(
    (p) => p.key === effectivePeriodKey
  );
  const currentOption = currentIdx >= 0 ? periodOptions[currentIdx] : null;
  // Options are sorted newest-first: earlier is index + 1, later is index - 1
  const canGoEarlier = currentIdx >= 0 && currentIdx < periodOptions.length - 1;
  const canGoLater = currentIdx > 0;

  const receiptModel = useMemo(
    () =>
      buildReceiptModel({
        allActivities: activities,
        span,
        periodKey: effectivePeriodKey,
        sportFilter,
        taxonomyMode,
        metric,
        lang,
      }),
    [
      activities,
      span,
      effectivePeriodKey,
      sportFilter,
      taxonomyMode,
      metric,
      lang,
    ]
  );

  // Render crisp 2x-3x DPR canvas whenever model or backdrop changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const token = ++renderTokenRef.current;

    const paint = () => {
      if (token !== renderTokenRef.current || !canvasRef.current) return;
      const { width } = renderReceiptToCanvas(
        canvasRef.current,
        receiptModel,
        bg,
        bg.bg === 'custom' ? customImg : null
      );
      canvasRef.current.style.width = fitMode
        ? 'auto'
        : `min(100%, ${width}px)`;
    };

    paint();
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      let done = false;
      const timer = window.setTimeout(() => {
        done = true;
      }, 1500);
      void document.fonts.ready.then(() => {
        window.clearTimeout(timer);
        if (!done) paint();
      });
    }

    return () => {
      renderTokenRef.current += 1;
    };
  }, [receiptModel, bg, customImg, fitMode]);

  const handleUploadFile = useCallback(
    async (file: File | undefined) => {
      if (!file || !file.type.startsWith('image/')) {
        announceStatus('请选择图片文件', true);
        return;
      }
      try {
        const compressed = await compressImageFile(file);
        updateBackdrop({ bg: 'custom', image: compressed });
        announceStatus('已应用自定义背景图');
      } catch {
        announceStatus('这张图片无法读取', true);
      }
    },
    [announceStatus, updateBackdrop]
  );

  const handleFileInputChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) void handleUploadFile(file);
      e.target.value = '';
    },
    [handleUploadFile]
  );

  // Paste image anywhere while studio is mounted
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      const imgFile = files.find((f) => f.type.startsWith('image/'));
      if (imgFile) {
        void handleUploadFile(imgFile);
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [handleUploadFile]);

  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    const hasFile = Array.from(e.dataTransfer?.items ?? []).some(
      (i) => i.kind === 'file'
    );
    if (!hasFile) return;
    e.preventDefault();
    setIsDraggingFile(true);
  }, []);

  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDraggingFile(false);
    }
  }, []);

  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      setIsDraggingFile(false);
      const files = Array.from(e.dataTransfer?.files ?? []);
      const imgFile = files.find((f) => f.type.startsWith('image/'));
      if (!imgFile) return;
      e.preventDefault();
      void handleUploadFile(imgFile);
    },
    [handleUploadFile]
  );

  const handleCopyPng = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      announceStatus('当前浏览器不支持复制图片，请使用保存 PNG', true);
      return;
    }

    const blobPromise = new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new Error('Canvas export failed')),
        'image/png'
      );
    });

    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blobPromise }),
      ]);
      setCopiedFeedback(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedFeedback(false);
        copyTimerRef.current = null;
      }, 1800);
      announceStatus('已复制分享卡图片到剪贴板');
    } catch {
      try {
        const blob = await blobPromise;
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ]);
        setCopiedFeedback(true);
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
          setCopiedFeedback(false);
          copyTimerRef.current = null;
        }, 1800);
        announceStatus('已复制分享卡图片到剪贴板');
      } catch {
        announceStatus('复制失败，请使用保存 PNG', true);
      }
    }
  }, [announceStatus]);

  const handleSavePng = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) {
        announceStatus('导出 PNG 失败', true);
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = receiptModel.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      announceStatus(`已保存 ${receiptModel.fileName}`);
    }, 'image/png');
  }, [announceStatus, receiptModel.fileName]);

  const handleSelectPeriod = useCallback(
    (nextKey: string) => {
      onPeriodChange(nextKey);
      const pop = periodPopoverRef.current as
        | (HTMLDivElement & { hidePopover?: () => void })
        | null;
      if (pop && typeof pop.hidePopover === 'function') {
        try {
          pop.hidePopover();
        } catch {
          // ignore if already closed
        }
      }
    },
    [onPeriodChange]
  );

  const isPhoto = bg.bg === 'custom';
  const isNone = bg.bg === 'none';
  const isTeal = bg.bg === 'teal';
  const hasCustomTint = isCustomTinted(bg);

  return (
    <div className={styles.studio}>
      {/* Controls Toolbar */}
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label="分享卡样式与导出工具栏"
        aria-controls={canvasId}
        {...({ focusgroup: 'toolbar wrap' } as Record<string, string>)}
        className={styles.toolbar}
      >
        <div className={styles.toolbarGroup}>
          {/* Span Selector */}
          <div role="group" aria-label="统计周期" className={styles.segmented}>
            {SPAN_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                className={styles.segButton}
                aria-pressed={span === opt.key}
                onClick={() => onSpanChange(opt.key)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span
            role="separator"
            aria-orientation="vertical"
            className={styles.separator}
          />

          {/* Period Stepper & Picker */}
          <div
            role="group"
            aria-label="选择具体周期"
            className={styles.toolbarGroup}
          >
            <button
              type="button"
              className={`${styles.toolButton} ${styles.iconButton}`}
              aria-label="更早"
              title="更早"
              aria-disabled={!canGoEarlier}
              onClick={() => {
                if (!canGoEarlier) return;
                onPeriodChange(periodOptions[currentIdx + 1].key);
              }}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M10 3.5L5.5 8L10 12.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            <button
              ref={periodTriggerRef}
              type="button"
              className={`${styles.toolButton} ${styles.periodTrigger}`}
              {...({ popovertarget: periodPopId } as Record<string, string>)}
              aria-label={`当前周期：${currentOption?.label ?? '无数据'}`}
            >
              <span>{currentOption?.label ?? '无数据'}</span>
              <svg
                width="12"
                height="12"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M4 6l4 4 4-4"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            <button
              type="button"
              className={`${styles.toolButton} ${styles.iconButton}`}
              aria-label="更晚"
              title="更晚"
              aria-disabled={!canGoLater}
              onClick={() => {
                if (!canGoLater) return;
                onPeriodChange(periodOptions[currentIdx - 1].key);
              }}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M6 3.5L10.5 8L6 12.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </div>

        <div className={styles.toolbarGroup}>
          {/* Hero Metric Selector */}
          <div role="group" aria-label="主指标" className={styles.segmented}>
            {METRIC_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                className={styles.segButton}
                aria-pressed={metric === opt.key}
                onClick={() => setMetric(opt.key)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Language Switch */}
          <div
            role="group"
            aria-label="分享卡语言"
            className={styles.segmented}
          >
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                className={styles.segButton}
                aria-pressed={lang === opt.key}
                onClick={() => setLang(opt.key)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span
            role="separator"
            aria-orientation="vertical"
            className={styles.separator}
          />

          {/* Backdrop Trigger & Share Actions */}
          <button
            ref={bgTriggerRef}
            type="button"
            className={styles.toolButton}
            {...({ popovertarget: bgPopId } as Record<string, string>)}
          >
            <canvas
              ref={chipCanvasRef}
              className={styles.bgChip}
              aria-hidden="true"
            />
            <span>背景</span>
          </button>

          <button
            type="button"
            className={styles.toolButton}
            onClick={() => void handleCopyPng()}
          >
            <span>{copiedFeedback ? '已复制' : '复制图片'}</span>
          </button>

          <button
            type="button"
            className={`${styles.toolButton} ${styles.toolButtonPrimary}`}
            onClick={handleSavePng}
          >
            <span>保存 PNG</span>
          </button>
        </div>
      </div>

      {/* Period Picker Popover */}
      <div
        ref={periodPopoverRef}
        id={periodPopId}
        {...({ popover: 'auto' } as Record<string, string>)}
        className={styles.periodPopover}
      >
        <div className={styles.periodList}>
          {periodOptions.map((opt) => (
            <button
              key={opt.key}
              type="button"
              className={styles.periodItem}
              aria-pressed={opt.key === effectivePeriodKey}
              onClick={() => handleSelectPeriod(opt.key)}
            >
              <span>{opt.label}</span>
              <span className={styles.periodItemMeta}>{opt.meta}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Backdrop Picker Popover */}
      <div
        ref={bgPopoverRef}
        id={bgPopId}
        {...({ popover: 'auto' } as Record<string, string>)}
        className={styles.bgPopover}
      >
        <div className={styles.bgPopInner}>
          <div className={styles.bgGrid} role="group" aria-label="背景预设">
            {BACKDROP_PRESETS.map((preset) => (
              <BackdropSwatch
                key={preset.id}
                id={preset.id}
                config={bg}
                customImg={customImg}
                label={preset.label[lang]}
                selected={bg.bg === preset.id}
                onPick={(id) => updateBackdrop({ bg: id })}
              />
            ))}

            {bg.image && (
              <div className={styles.swatchOwn}>
                <BackdropSwatch
                  id="custom"
                  config={bg}
                  customImg={customImg}
                  label={lang === 'zh' ? '自己的图片' : 'Your picture'}
                  selected={bg.bg === 'custom'}
                  onPick={(id) => updateBackdrop({ bg: id })}
                />
                <button
                  type="button"
                  className={styles.swatchDelete}
                  aria-label="移除自定义背景图"
                  title="移除自定义背景图"
                  onClick={() => {
                    updateBackdrop({ image: '', bg: 'teal' });
                    announceStatus('已移除自定义背景图');
                  }}
                >
                  <svg
                    width="10"
                    height="10"
                    viewBox="0 0 16 16"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M4.5 4.5l7 7M11.5 4.5l-7 7"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </div>
            )}

            <button
              type="button"
              className={`${styles.swatch} ${styles.swatchAdd}`}
              aria-label="上传自定义背景图片"
              title="上传自定义背景图片（也支持拖入或粘贴）"
              onClick={() => fileInputRef.current?.click()}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M8 3v10M3 8h10"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={handleFileInputChange}
          />

          {isTeal && (
            <div className={styles.controlRow}>
              <span>颜色</span>
              <div className={styles.tintRow}>
                <input
                  type="color"
                  className={styles.colorInput}
                  aria-label="渐变起始色"
                  value={bg.from}
                  onChange={(e) => updateBackdrop({ from: e.target.value })}
                />
                <input
                  type="color"
                  className={styles.colorInput}
                  aria-label="渐变结束色"
                  value={bg.to}
                  onChange={(e) => updateBackdrop({ to: e.target.value })}
                />
                {hasCustomTint && (
                  <button
                    type="button"
                    className={styles.tintReset}
                    aria-label="恢复默认青绿渐变"
                    title="恢复默认青绿渐变"
                    onClick={() =>
                      updateBackdrop({
                        from: TEAL_DEFAULT.from,
                        to: TEAL_DEFAULT.to,
                      })
                    }
                  >
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M3.2 7.2a4.9 4.9 0 1 1 .9 3.6M3.2 3.8v3.5h3.5"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                )}
              </div>
            </div>
          )}

          {!isNone && (
            <label htmlFor={padInputId} className={styles.controlRow}>
              <span>边距</span>
              <input
                id={padInputId}
                type="range"
                className={styles.sliderInput}
                min={PAD_RANGE.min}
                max={PAD_RANGE.max}
                step={PAD_RANGE.step}
                value={bg.pad}
                onChange={(e) =>
                  updateBackdrop({ pad: Number(e.target.value) })
                }
              />
            </label>
          )}

          {isPhoto && (
            <>
              <label htmlFor={blurInputId} className={styles.controlRow}>
                <span>模糊</span>
                <input
                  id={blurInputId}
                  type="range"
                  className={styles.sliderInput}
                  min={BLUR_RANGE.min}
                  max={BLUR_RANGE.max}
                  value={bg.blur}
                  onChange={(e) =>
                    updateBackdrop({ blur: Number(e.target.value) })
                  }
                />
              </label>

              <label htmlFor={dimInputId} className={styles.controlRow}>
                <span>压暗</span>
                <input
                  id={dimInputId}
                  type="range"
                  className={styles.sliderInput}
                  min={DIM_RANGE.min}
                  max={DIM_RANGE.max}
                  value={bg.dim}
                  onChange={(e) =>
                    updateBackdrop({ dim: Number(e.target.value) })
                  }
                />
              </label>
            </>
          )}
        </div>
      </div>

      {/* Live region outside toolbar for action feedback */}
      <p
        role="status"
        className={`${styles.statusBar} ${status.error ? styles.statusError : ''}`}
      >
        {status.text}
      </p>

      {/* Canvas Stage */}
      <div
        className={`${styles.stage} ${isDraggingFile ? styles.stageDrop : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <canvas
          ref={canvasRef}
          id={canvasId}
          role="img"
          aria-label={`${receiptModel.title}：${receiptModel.total}`}
          className={`${styles.canvas} ${fitMode ? styles.canvasFit : ''}`}
          title={fitMode ? '点击放大至原尺寸阅读' : '点击适应屏幕高度'}
          onClick={() => setFitMode((v) => !v)}
        />
        <p className={styles.stageHint}>
          点击分享卡切换适应窗口 / 原尺寸 · 支持拖入或粘贴图片作为背景
        </p>
      </div>
    </div>
  );
};

export default WorkoutReceiptStudio;
