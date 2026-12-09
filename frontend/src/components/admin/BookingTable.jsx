import React, { useState } from 'react';
import { Calendar, Clock, CheckCircle, XCircle, Trash2, Search } from 'lucide-react';

const BookingTable = ({ bookings = [], onCompleteBooking, onCancelBooking, onDeleteBooking }) => {
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'upcoming' | 'completed' | 'cancelled'
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = bookings.filter(b => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      (b.studentName || '').toLowerCase().includes(q) ||
      (b.mentorName || '').toLowerCase().includes(q) ||
      (b.subject || '').toLowerCase().includes(q) ||
      (b.date || '').includes(q);
    if (!matchesSearch) return false;
    if (statusFilter !== 'all') return b.status === statusFilter;
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center gap-3 flex-wrap">
        <div className="relative w-72">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search student, mentor, subject..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border-2 border-slate-300 bg-white focus:outline-none focus:border-[#0c1e42] text-xs text-slate-900 font-semibold placeholder-slate-500 shadow-xs"
          />
          <Search className="absolute left-3.5 top-3 w-3.5 h-3.5 text-slate-600" />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {['all', 'upcoming', 'completed', 'cancelled'].map(st => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold capitalize border-2 transition-all cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#0c1e42] text-white border-[#0c1e42] shadow-xs'
                  : 'bg-white text-slate-800 border-slate-300 hover:border-[#0c1e42]'
              }`}
            >
              {st} ({st === 'all' ? bookings.length : bookings.filter(b => b.status === st).length})
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border-2 border-slate-300 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 border-b-2 border-slate-300 text-slate-800 text-xs font-extrabold uppercase tracking-wider">
                <th className="px-5 py-4">Student</th>
                <th className="px-4 py-4">Mentor</th>
                <th className="px-4 py-4">Subject</th>
                <th className="px-4 py-4">Schedule</th>
                <th className="px-4 py-4">Status</th>
                <th className="px-5 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-xs text-slate-700 font-semibold italic">
                    No bookings match the selected filters.
                  </td>
                </tr>
              ) : filtered.map((booking) => {
                const isCompleted = booking.status === 'completed';
                const isCancelled = booking.status === 'cancelled';
                const isUpcoming = booking.status === 'upcoming';
                const isLive = booking.meetingStatus === 'connected' || booking.meetingStatus === 'connecting';

                return (
                  <tr key={booking.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-5 py-4 font-bold text-slate-900">{booking.studentName || 'Junior Student'}</td>
                    <td className="px-4 py-4 font-semibold text-slate-700">{booking.mentorName}</td>
                    <td className="px-4 py-4">
                      <span className="text-xs px-2.5 py-0.5 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 font-bold uppercase tracking-wider">
                        {booking.subject}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-xs font-medium text-slate-500">
                      <div className="flex flex-col gap-0.5">
                        <span className="flex items-center gap-1.5 text-slate-700 font-semibold">
                          <Calendar className="w-3.5 h-3.5 text-brand-600" />
                          {booking.date}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-brand-600" />
                          {booking.startTime} - {booking.endTime}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-col gap-1 items-start">
                        <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1.5 w-max uppercase ${
                          isCompleted 
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : isCancelled
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-brand-50 text-brand-700 border border-brand-200'
                        }`}>
                          {isCompleted && <CheckCircle className="w-3 h-3 text-emerald-600" />}
                          {isCancelled && <XCircle className="w-3 h-3 text-rose-600" />}
                          {isUpcoming && <Clock className="w-3 h-3 text-brand-600" />}
                          <span>{booking.status}</span>
                        </span>
                        {isUpcoming && isLive && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-bold uppercase animate-pulse">
                            ● Live Room
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        {isUpcoming && onCompleteBooking && (
                          <button
                            type="button"
                            onClick={() => onCompleteBooking(booking.id)}
                            className="px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold cursor-pointer"
                            title="Mark session completed"
                          >
                            Complete
                          </button>
                        )}
                        {isUpcoming && onCancelBooking && (
                          <button
                            type="button"
                            onClick={() => onCancelBooking(booking.id)}
                            className="px-2.5 py-1.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 text-xs font-bold cursor-pointer"
                            title="Cancel session and free slot"
                          >
                            Cancel
                          </button>
                        )}
                        {onDeleteBooking && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm('Delete this booking record?')) {
                                onDeleteBooking(booking.id);
                              }
                            }}
                            className="p-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Delete booking"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default BookingTable;
