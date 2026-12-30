export type ReceiptSpan = 'day' | 'week' | 'month' | 'year' | 'all';
export type ReceiptMetric = 'kcal' | 'hours' | 'trimp';
export type ReceiptLang = 'zh' | 'en';

export type ReceiptBackdropId =
  | 'none'
  | 'teal'
  | 'gingham'
  | 'grid'
  | 'kraft'
  | 'cyan'
  | 'dots'
  | 'deck'
  | 'linen'
  | 'seigaiha'
  | 'xuan'
  | 'zigzag'
  | 'terracotta'
  | 'lilac'
  | 'velvet'
  | 'polka'
  | 'custom';

export interface ReceiptBackdropConfig {
  bg: ReceiptBackdropId;
  pad: number;
  blur: number;
  dim: number;
  image: string;
  from: string;
  to: string;
}

export interface ReceiptPeriodOption {
  key: string;
  label: string;
  meta: string;
  count: number;
}

export interface ReceiptRow {
  label: string;
  value: string;
}

export interface ReceiptSubItem {
  label: string;
  value: string;
}

export interface ReceiptSportGroup {
  sportKey: string;
  name: string;
  value: string;
  items: ReceiptSubItem[];
  more: string;
}

export interface ReceiptModel {
  title: string;
  tagline: string;
  head: ReceiptRow[];
  totalLabel: string;
  total: string;
  totalNote: string;
  stats: ReceiptRow[];
  breakdownHead: [string, string];
  groups: ReceiptSportGroup[];
  moreGroups: string;
  totals: ReceiptRow[];
  note: string;
  empty: string;
  footer: Array<[string, string, string]>;
  credit: string;
  fileName: string;
}
