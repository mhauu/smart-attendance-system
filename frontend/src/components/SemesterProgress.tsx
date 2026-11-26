import React from 'react';
import { Calendar, CheckCircle2 } from 'lucide-react';
import { Semester } from '../types';

interface SemesterProgressProps {
  semester: Semester | null;
  currentWeek: number;
  totalWeeks: number;
}

export const SemesterProgress: React.FC<SemesterProgressProps> = ({
  semester,
  currentWeek,
  totalWeeks,
}) => {
  const percentage = Math.min(100, Math.round((currentWeek / totalWeeks) * 1000) / 10);

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#F8E9A1] text-[#24305E] flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#374785]">
              Tiến độ Học kỳ Hiện tại
            </span>
            <h3 className="text-base font-bold text-[#24305E]">
              {semester ? semester.name : 'Học kỳ hiện hành'}
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="px-3 py-1.5 rounded-lg bg-[#F8E9A1]/50 border border-[#F8E9A1] text-[#24305E] text-xs font-bold">
            TUẦN HIỆN TẠI: {currentWeek} / {totalWeeks}
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-[#24305E] text-white text-xs font-bold flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#F8E9A1]" />
            <span>HOÀN THÀNH: {percentage}%</span>
          </div>
        </div>
      </div>

      {/* Progress Bar with 15-week milestones */}
      <div className="space-y-2">
        <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200/70">
          <div
            className="h-full bg-[#374785] rounded-full transition-all duration-700 relative"
            style={{ width: `${percentage}%` }}
          >
            <div className="absolute right-0 top-0 bottom-0 w-2 bg-[#F8E9A1]" />
          </div>
        </div>

        <div className="grid grid-cols-15 gap-1 pt-1 hidden sm:grid" style={{ gridTemplateColumns: `repeat(${totalWeeks}, minmax(0, 1fr))` }}>
          {Array.from({ length: totalWeeks }, (_, idx) => {
            const w = idx + 1;
            const isPast = w < currentWeek;
            const isCurrent = w === currentWeek;
            return (
              <div key={w} className="text-center">
                <span
                  className={`inline-block text-[10px] font-semibold px-1 rounded ${
                    isCurrent
                      ? 'bg-[#F76C6C] text-white font-bold'
                      : isPast
                      ? 'text-[#374785]'
                      : 'text-slate-400'
                  }`}
                >
                  T{w}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
