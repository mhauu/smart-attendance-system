import React from 'react';

interface MetricTrend {
  value: number;
  isPositive: boolean;
}

interface MetricCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: React.ReactNode;
  color?: 'brand' | 'emerald' | 'amber' | 'rose' | 'blue';
  trend?: MetricTrend | string;
  trendValue?: string;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  color = 'brand',
  trend,
  trendValue,
}) => {
  const colorMap = {
    brand: 'bg-indigo-50 text-indigo-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
    blue: 'bg-sky-50 text-sky-600',
  };

  const trendText =
    typeof trend === 'string'
      ? trendValue || trend
      : trend
        ? `${trend.isPositive ? '+' : ''}${trend.value}`
        : trendValue;

  const trendPositive = typeof trend === 'object' ? trend.isPositive : trend !== 'down';

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm hover:shadow transition-shadow">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500 mb-1">{title}</p>
          <h3 className="text-2xl font-bold text-slate-800 tracking-tight">{value}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-1">{subtitle}</p>}
          {trendText && (
            <p className={`text-xs font-medium mt-1 ${trendPositive ? 'text-emerald-600' : 'text-rose-600'}`}>
              {trendText}
            </p>
          )}
        </div>
        {icon && <div className={`p-3 rounded-xl ${colorMap[color]}`}>{icon}</div>}
      </div>
    </div>
  );
};
