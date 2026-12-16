import React from 'react';
import { Loader2 } from 'lucide-react';

export const InlineSpinner = () => (
  <Loader2 aria-hidden="true" className="w-4 h-4 shrink-0 animate-spin" />
);

interface LoadingSpinnerProps {
  message?: string;
  text?: string;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({ message, text }) => {
  const label = message || text || 'Loading...';

  return (
    <div className="flex flex-col items-center justify-center p-12 text-slate-500">
      <div className="w-8 h-8 border-4 border-indigo-600/20 border-t-indigo-600 rounded-full animate-spin mb-3"></div>
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
};
