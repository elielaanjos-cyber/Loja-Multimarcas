import { Atom, CupSoda, Dumbbell, FlaskConical, Package, Pill, Zap, type LucideIcon } from "lucide-react";

const icons: Record<string, LucideIcon> = {
  dumbbell: Dumbbell,
  atom: Atom,
  zap: Zap,
  pill: Pill,
  flask: FlaskConical,
  bottle: CupSoda,
  package: Package,
};


export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  const Icon = icons[name] ?? Package;
  return <Icon className={className} aria-hidden="true" />;
}
