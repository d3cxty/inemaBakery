import {
  Banknote, BookOpen, Boxes, CalendarDays, ChartNoAxesColumn, Check, ChevronLeft, ChevronRight,
  CookingPot, Download, Droplet, Egg, Ellipsis, Flame, HandCoins, LayoutDashboard, LayoutGrid,
  ListFilter, Lock, Minus, Package, PackagePlus, Pencil, Plus, Scale, Search, Settings, X,
  ShoppingBasket, Smartphone, Tag, Trash2, TriangleAlert, TrendingUp, Upload, Wheat
} from "lucide-react";
import type { LucideProps } from "lucide-react";

const icons = {
  home: LayoutDashboard, sales: ShoppingBasket, bake: Flame, stock: Boxes, more: Ellipsis,
  recipes: BookOpen, reports: ChartNoAxesColumn, prices: Tag, settings: Settings,
  ingredient: Wheat, product: CookingPot, add: Plus, remove: Minus, minus: Minus, edit: Pencil,
  delete: Trash2, restock: PackagePlus, adjust: Scale, low: TriangleAlert, warning: TriangleAlert,
  ok: Check, cash: Banknote, momo: Smartphone, credit: HandCoins, search: Search, filter: ListFilter,
  import: Upload, export: Download, date: CalendarDays, prev: ChevronLeft, next: ChevronRight,
  profit: TrendingUp, lock: Lock, kg: Scale, sack: Package, packet: Package, litre: Droplet,
  piece: Egg, tray: LayoutGrid, close: X
} as const;

export type IconName = keyof typeof icons;

export function Icon({ name, ...props }: LucideProps & { name: IconName }) {
  const Component = icons[name];
  return <Component aria-hidden="true" strokeWidth={1.75} {...props} />;
}
