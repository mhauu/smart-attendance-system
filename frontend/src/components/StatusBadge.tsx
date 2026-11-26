import React from 'react';

interface StatusBadgeProps {
  status: string;
  size?: 'sm' | 'md';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'md' }) => {
  const sizeClasses = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs font-semibold';

  const getStyle = () => {
    switch (status) {
      case 'PRESENT':
      case 'STUDYING':
      case 'COMPLETED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'LATE':
      case 'YELLOW':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'ORANGE':
        return 'bg-orange-50 text-orange-700 border-orange-200';
      case 'EXCUSED_ABSENCE':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'UNEXCUSED_ABSENCE':
      case 'RED':
      case 'PROHIBITED_EXAM':
      case 'DROP_RISK':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'SCHEDULED':
      case 'DROPPED':
      default:
        return 'bg-slate-100 text-slate-600 border-slate-200';
    }
  };

  const getLabel = () => {
    switch (status) {
      case 'PRESENT': return 'Có mặt';
      case 'LATE': return 'Đi trễ';
      case 'EXCUSED_ABSENCE': return 'Vắng có phép';
      case 'UNEXCUSED_ABSENCE': return 'Vắng không phép';
      case 'YELLOW': return 'Nhắc nhở';
      case 'ORANGE': return 'Nguy cơ cao';
      case 'RED': return 'Cấm thi';
      case 'DROP_RISK': return 'Nguy cơ bỏ học';
      case 'STUDYING': return 'Đang học';
      case 'PROHIBITED_EXAM': return 'Bị cấm thi';
      case 'DROPPED': return 'Đã rút môn';
      case 'COMPLETED': return 'Đã điểm danh';
      case 'SCHEDULED': return 'Chưa học';
      default: return status;
    }
  };

  return (
    <span className={`inline-flex items-center rounded-full border ${getStyle()} ${sizeClasses}`}>
      <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-current opacity-80" />
      {getLabel()}
    </span>
  );
};
