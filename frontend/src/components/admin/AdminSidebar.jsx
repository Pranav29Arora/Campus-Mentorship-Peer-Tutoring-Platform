import React from 'react';
import { Link } from 'react-router-dom';
import { Shield, Users, Calendar, BarChart3, Clock, Radio } from 'lucide-react';

const AdminSidebar = ({ activeTab, liveConnected = true }) => {
  const baseItemClass = "flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all duration-200";
  const activeClass = `${baseItemClass} bg-[#0c1e42] text-white border border-[#0c1e42] shadow-sm`;
  const inactiveClass = `${baseItemClass} text-slate-800 hover:text-[#0c1e42] hover:bg-slate-100`;

  return (
    <div className="bg-white p-5 rounded-2xl border-2 border-slate-300 shadow-sm h-full flex flex-col gap-6 text-left">
      <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#0c1e42] text-amber-300 flex items-center justify-center border border-amber-400/40">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-serif font-bold text-[#0c1e42] text-base leading-none">Admin Panel</h3>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">Oversight</span>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
            liveConnected
              ? 'bg-emerald-100 text-emerald-950 border border-emerald-400'
              : 'bg-amber-100 text-amber-950 border border-amber-400'
          }`}
          title="Real-time WebSocket sync status"
        >
          <Radio className="w-3 h-3 animate-pulse" />
          Live
        </span>
      </div>

      <nav className="flex flex-col gap-2">
        <Link 
          to="/admin/dashboard" 
          className={activeTab === 'stats' ? activeClass : inactiveClass}
        >
          <BarChart3 className="w-4.5 h-4.5" />
          Platform Overview
        </Link>
        
        <Link 
          to="/admin/users" 
          className={activeTab === 'users' ? activeClass : inactiveClass}
        >
          <Users className="w-4.5 h-4.5" />
          Manage Students & Mentors
        </Link>

        <Link 
          to="/admin/bookings" 
          className={activeTab === 'bookings' ? activeClass : inactiveClass}
        >
          <Calendar className="w-4.5 h-4.5" />
          Manage Bookings
        </Link>

        <Link 
          to="/admin/slots" 
          className={activeTab === 'slots' ? activeClass : inactiveClass}
        >
          <Clock className="w-4.5 h-4.5" />
          Mentor Slots
        </Link>
      </nav>
    </div>
  );
};

export default AdminSidebar;
