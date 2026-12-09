import React from 'react';

const StatCard = ({ title, value, icon: Icon, description, trend, color = 'brand' }) => {
  const borderColors = {
    brand: 'border-slate-300 hover:border-[#0c1e42]',
    emerald: 'border-slate-300 hover:border-emerald-700',
    amber: 'border-slate-300 hover:border-amber-700',
    rose: 'border-slate-300 hover:border-rose-700'
  };

  const accentTop = {
    brand: 'bg-[#0c1e42]',
    emerald: 'bg-emerald-700',
    amber: 'bg-amber-600',
    rose: 'bg-rose-700'
  };

  const iconColors = {
    brand: 'bg-indigo-100 text-[#0c1e42] border-indigo-300',
    emerald: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    amber: 'bg-amber-100 text-amber-800 border-amber-300',
    rose: 'bg-rose-100 text-rose-800 border-rose-300'
  };

  return (
    <div className={`relative overflow-hidden bg-white p-6 rounded-2xl border-2 transition-all duration-300 shadow-sm hover:shadow-md hover:-translate-y-0.5 ${borderColors[color]}`}>
      <div className={`absolute top-0 left-0 right-0 h-1.5 ${accentTop[color]}`} />
      <div className="flex justify-between items-start">
        <div>
          <p className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">{title}</p>
          <h3 className="text-3xl font-bold text-[#0c1e42] mt-2 font-serif leading-none">{value}</h3>
        </div>
        {Icon && (
          <span className={`w-11 h-11 border rounded-xl flex items-center justify-center shadow-xs ${iconColors[color]}`}>
            <Icon className="w-5 h-5" />
          </span>
        )}
      </div>
      {(description || trend) && (
        <div className="flex items-center gap-2 mt-4 pt-3 border-t border-slate-200 text-xs">
          {trend && <span className="text-emerald-800 font-bold bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-md">{trend}</span>}
          {description && <span className="text-slate-700 font-semibold">{description}</span>}
        </div>
      )}
    </div>
  );
};

export default StatCard;
