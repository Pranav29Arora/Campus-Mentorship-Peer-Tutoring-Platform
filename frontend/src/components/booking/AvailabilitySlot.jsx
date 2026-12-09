import React from 'react';
import { Clock, BookOpen, Check } from 'lucide-react';

const AvailabilitySlot = ({ slot, onSelect, isSelected }) => {
  const isBooked = slot.status === 'booked';

  if (isBooked) {
    return (
      <div className="flex items-center justify-between px-4 py-3 rounded-2xl border-2 border-slate-300 bg-slate-100 opacity-75 cursor-not-allowed">
        <div className="flex items-center gap-2.5">
          <Clock className="w-4 h-4 text-slate-600" />
          <div className="text-left">
            <p className="text-xs font-bold text-slate-700">{slot.startTime} - {slot.endTime}</p>
            <p className="text-[11px] text-slate-600 font-medium truncate">{slot.subject}</p>
          </div>
        </div>
        <span className="text-[10px] px-2.5 py-0.5 rounded-md bg-slate-300 text-slate-800 font-bold uppercase">
          Booked
        </span>
      </div>
    );
  }

  return (
    <button
      onClick={() => onSelect(slot)}
      className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl border-2 transition-all duration-200 text-left cursor-pointer ${
        isSelected
          ? 'bg-indigo-100 border-[#0c1e42] shadow-sm'
          : 'bg-white border-slate-300 hover:border-[#0c1e42] hover:bg-indigo-50'
      }`}
    >
      <div className="flex items-center gap-2.5">
        <Clock className={`w-4 h-4 ${isSelected ? 'text-[#0c1e42]' : 'text-slate-700'}`} />
        <div>
          <p className={`text-xs font-extrabold ${isSelected ? 'text-[#0c1e42]' : 'text-slate-900'}`}>
            {slot.startTime} - {slot.endTime}
          </p>
          <p className="text-[11px] text-slate-700 font-semibold flex items-center gap-1 mt-0.5">
            <BookOpen className="w-3 h-3 text-[#0c1e42]" />
            {slot.subject}
          </p>
        </div>
      </div>
      {isSelected ? (
        <span className="w-5 h-5 bg-[#0c1e42] rounded-full flex items-center justify-center shadow-xs">
          <Check className="w-3 h-3 text-white" />
        </span>
      ) : (
        <span className="text-[11px] px-2.5 py-1 rounded-lg bg-[#0c1e42] text-white font-bold transition-colors">
          Select
        </span>
      )}
    </button>
  );
};

export default AvailabilitySlot;
