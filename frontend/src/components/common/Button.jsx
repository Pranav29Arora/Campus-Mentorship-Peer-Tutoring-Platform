import React from 'react';
import { Loader2 } from 'lucide-react';

const Button = ({
  children,
  onClick,
  type = 'button',
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  className = '',
  icon: Icon
}) => {
  const baseStyle = "inline-flex items-center justify-center font-semibold rounded-xl transition-all duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 cursor-pointer";
  
  const variants = {
    primary: "bg-gradient-to-r from-[#0c1e42] to-[#1e3a8a] hover:from-[#07142e] hover:to-[#172554] text-white shadow-md shadow-slate-900/20 hover:shadow-lg hover:-translate-y-0.5 border border-[#0c1e42]",
    secondary: "bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 shadow-sm",
    danger: "bg-rose-700 hover:bg-rose-800 text-white shadow-md shadow-rose-700/20 hover:-translate-y-0.5",
    outline: "border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0c1e42] dark:hover:border-brand-500 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 hover:text-[#0c1e42] dark:hover:text-white shadow-sm",
    glass: "glass-panel text-slate-900 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 hover:border-[#1e3a8a] dark:hover:border-brand-500 shadow-sm hover:shadow-md hover:-translate-y-0.5",
    ghost: "text-slate-700 dark:text-slate-300 hover:text-[#0c1e42] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
  };

  const sizes = {
    sm: "px-3.5 py-1.5 text-xs gap-1.5",
    md: "px-5 py-2.5 text-sm gap-2",
    lg: "px-7 py-3.5 text-base gap-2.5 font-bold"
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`${baseStyle} ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin text-white" />
      ) : (
        Icon && <Icon className="w-4 h-4" />
      )}
      {children}
    </button>
  );
};

export default Button;
