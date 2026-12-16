import {
  Activity,
  Compass,
  Layers,
  PackageCheck,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { FeatureCard } from '@/components/common/FeatureCard';
import { FEATURE_ITEMS, type FeatureItem } from '@/constants/landingContent';

const FEATURE_ICON_MAP: Record<FeatureItem['iconName'], typeof Layers> = {
  Layers,
  Sparkles,
  Compass,
  ShieldCheck,
  Activity,
  PackageCheck,
};

export function FeaturesSection() {
  return (
    <section id="features" className="border-b border-slate-200/80 bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
            Platform Capabilities
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Designed for reliable, repeatable AI execution
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            Every workflow combines reusable templates, context-aware planning, and transparent
            permission controls.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURE_ITEMS.map((feature) => {
            const Icon = FEATURE_ICON_MAP[feature.iconName];
            return (
              <FeatureCard
                key={feature.title}
                title={feature.title}
                description={feature.description}
                badge={feature.badge}
                icon={<Icon className="h-5 w-5" aria-hidden="true" />}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}
