import React from 'react';
import { Link } from 'react-router-dom';
import { Video, Calendar, Clock, User, BookOpen } from 'lucide-react';
import Button from '../common/Button';

const UpcomingSession = ({ booking, role }) => {
  const videoLink = `/${role}/video/${booking.id}`;
  const isOpenSlot = !!booking.isOpenSlot;
  const isLiveNow = booking.meetingStatus === 'connected' || booking.meetingStatus === 'connecting';

  return (
    <div className={`bg-white p-6 rounded-2xl border-2 relative overflow-hidden shadow-sm hover:shadow-md transition-all duration-300 ${isOpenSlot ? 'border-amber-300' : 'border-slate-300'
      }`}>
      {/* Classic academic left stripe */}
      <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${isOpenSlot ? 'bg-amber-600' : 'bg-[#0c1e42]'}`} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10 pl-1">

        {/* Info Area */}
        <div className="space-y-2.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] px-2.5 py-0.5 rounded-md bg-indigo-100 text-[#0c1e42] border border-indigo-300 font-extrabold uppercase tracking-wider">
              {booking.subject}
            </span>
            <span className={`text-[11px] px-2.5 py-0.5 rounded-md font-extrabold uppercase tracking-wider ${isOpenSlot
                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
              }`}>
              {isOpenSlot ? 'Open Slot' : 'Booked Session'}
            </span>
            {!isOpenSlot && isLiveNow && (
              <span className="text-[11px] px-2.5 py-0.5 rounded-md bg-rose-100 text-rose-900 border border-rose-300 font-extrabold uppercase tracking-wider animate-pulse">
                ● Live Room Active
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-sm text-slate-800">
              <User className="w-4 h-4 text-[#0c1e42]" />
              <p className="truncate">
                {role === 'student' ? 'Mentor: ' : 'Student: '}
                <strong className="text-slate-900 font-bold">
                  {role === 'student' ? booking.mentorName : booking.studentName || 'Junior Student'}
                </strong>
              </p>
            </div>

            <div className="flex items-center gap-4 text-xs text-slate-700 font-semibold flex-wrap">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#0c1e42]" />
                {booking.date}
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#0c1e42]" />
                {booking.startTime} - {booking.endTime}
              </span>
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="flex items-center gap-2 sm:self-center">
          {isOpenSlot ? (
            <Link to="/mentor/availability">
              <Button variant="outline" size="sm" icon={Calendar} className="font-bold">
                Manage Slot
              </Button>
            </Link>
          ) : (
            <Link to={videoLink}>
              <Button variant="primary" size="sm" icon={Video} className="shadow-md shadow-brand-500/25 font-bold">
                Join Live Class
              </Button>
            </Link>
          )}
        </div>

      </div>
    </div>
  );
};

export default UpcomingSession;
