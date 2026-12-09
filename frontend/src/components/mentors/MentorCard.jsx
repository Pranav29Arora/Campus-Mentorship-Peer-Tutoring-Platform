import React from 'react';
import { Link } from 'react-router-dom';
import RatingStars from './RatingStars';
import { Calendar, ArrowRight, Sparkles, Clock } from 'lucide-react';
import Button from '../common/Button';

const MentorCard = ({ mentor, onBook }) => {
  const openSlots = mentor.availableSlots || [];
  const openCount = typeof mentor.openSlotsCount === 'number' ? mentor.openSlotsCount : openSlots.length;
  const nextSlot = openSlots[0];

  return (
    <div className="bg-white rounded-2xl p-6 flex flex-col justify-between h-full border-2 border-slate-300 shadow-sm hover:shadow-xl hover:border-[#0c1e42] transition-all duration-300 transform hover:-translate-y-1 group">
      <div>

        {/* Header */}
        <div className="flex items-start gap-4 mb-4">
          <div className="relative flex-shrink-0">
            <img
              src={mentor.avatar}
              alt={mentor.name}
              className="w-14 h-14 rounded-2xl border-2 border-slate-300 object-cover shadow-xs group-hover:scale-105 transition-transform duration-300"
            />
            <span className="absolute -bottom-1 -right-1 bg-emerald-600 w-3.5 h-3.5 rounded-full border-2 border-white" title="Available for booking" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-serif font-bold text-lg text-[#0c1e42] truncate group-hover:text-brand-700 transition-colors">
              <Link to={`/mentor/${mentor.id}`}>{mentor.name}</Link>
            </h3>
            <p className="text-xs text-slate-700 font-semibold truncate mt-0.5">
              {mentor.department} • <span className="text-amber-800 font-extrabold">{mentor.year === 4 ? '4th Year' : `${mentor.year}rd Year`}</span>
            </p>

            {/* Rating */}
            <div className="flex items-center gap-1.5 mt-1.5">
              <RatingStars rating={mentor.rating} size={14} />
              <span className="text-xs font-extrabold text-amber-700">{mentor.rating}</span>
              <span className="text-xs text-slate-700 font-semibold">({mentor.totalSessions} sessions)</span>
            </div>

          </div>
        </div>

        {/* Bio */}
        <p className="text-sm text-slate-800 font-medium line-clamp-2 mb-4 leading-relaxed bg-slate-100 p-3 rounded-xl border border-slate-300 italic">
          "{mentor.bio}"
        </p>

        {/* Expertise tags */}
        <div className="mb-3">
          <p className="text-[11px] text-slate-700 uppercase tracking-wider font-extrabold mb-1.5 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-[#0c1e42]" />
            Top Expertise
          </p>
          <div className="flex flex-wrap gap-1.5">
            {mentor.expertise.map(exp => (
              <span
                key={exp}
                className="text-[11px] px-2.5 py-1 bg-indigo-100 border border-indigo-300 text-[#0c1e42] rounded-lg font-bold"
              >
                {exp}
              </span>
            ))}
          </div>
        </div>

        {/* Subjects tags */}
        <div className="mb-4">
          <p className="text-[11px] text-slate-700 uppercase tracking-wider font-extrabold mb-1.5">Subjects</p>
          <div className="flex flex-wrap gap-1.5">
            {mentor.subjects.map(sub => (
              <span
                key={sub}
                className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-300 text-slate-800 rounded-md font-semibold"
              >
                {sub}
              </span>
            ))}
          </div>
        </div>

        {/* Live Open Slots Pill */}
        <div className={`mb-4 px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${openCount > 0
            ? 'bg-emerald-100 border-emerald-300 text-emerald-950'
            : 'bg-slate-100 border-slate-300 text-slate-700'
          }`}>
          <span className="font-extrabold flex items-center gap-1.5">
            <Clock className={`w-3.5 h-3.5 ${openCount > 0 ? 'text-emerald-800' : 'text-slate-600'}`} />
            {openCount > 0 ? `${openCount} Open ${openCount === 1 ? 'Slot' : 'Slots'}` : 'No open slots yet'}
          </span>
          {nextSlot && (
            <span className="text-[11px] font-bold text-emerald-900 truncate">
              Next: {nextSlot.date} • {nextSlot.startTime}
            </span>
          )}
        </div>

      </div>

      {/* Actions */}
      <div className="flex gap-2.5 pt-4 border-t border-slate-200">
        <Link to={`/mentor/${mentor.id}`} className="flex-1">
          <Button variant="outline" size="sm" className="w-full text-xs font-bold" icon={ArrowRight}>
            View Profile
          </Button>
        </Link>
        <Button
          variant="primary"
          size="sm"
          onClick={() => onBook(mentor)}
          className="flex-1 text-xs font-bold"
          icon={Calendar}
        >
          Book Session
        </Button>
      </div>

    </div>
  );
};

export default MentorCard;
