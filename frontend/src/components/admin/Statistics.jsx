import React from 'react';
import { Award, BookOpen, BarChart3, TrendingUp } from 'lucide-react';

const Statistics = ({ stats }) => {
  const { summary, charts } = stats;

  const getPercentage = (value, total) => {
    if (!total) return '0%';
    return `${Math.round((value / total) * 100)}%`;
  };

  return (
    <div className="space-y-6">
      
      {/* Visual Graphs Layout */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Graph 1: Students vs Mentors Ratio */}
        <div className="bg-white p-6 rounded-2xl border-2 border-slate-300 shadow-sm text-left">
          <h4 className="text-base font-bold text-[#0c1e42] font-serif mb-4 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-amber-700" />
            Users Distribution Ratio
          </h4>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs font-extrabold mb-1.5">
                <span className="text-slate-800">Students</span>
                <span className="text-slate-900">{summary.totalStudents} ({getPercentage(summary.totalStudents, summary.totalStudents + summary.totalMentors)})</span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-3">
                <div 
                  className="bg-[#0c1e42] h-3 rounded-full transition-all duration-500" 
                  style={{ width: getPercentage(summary.totalStudents, summary.totalStudents + summary.totalMentors) }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-extrabold mb-1.5">
                <span className="text-slate-800">Mentors</span>
                <span className="text-slate-900">{summary.totalMentors} ({getPercentage(summary.totalMentors, summary.totalStudents + summary.totalMentors)})</span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-3">
                <div 
                  className="bg-amber-600 h-3 rounded-full transition-all duration-500" 
                  style={{ width: getPercentage(summary.totalMentors, summary.totalStudents + summary.totalMentors) }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Graph 2: Popular Subjects Bar Gauges */}
        <div className="bg-white p-6 rounded-2xl border-2 border-slate-300 shadow-sm text-left">
          <h4 className="text-base font-bold text-[#0c1e42] font-serif mb-4 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-amber-700" />
            Top Booked Tutoring Subjects
          </h4>
          <div className="space-y-3">
            {charts.popularSubjects.length === 0 ? (
              <p className="text-xs text-slate-700 font-medium italic">No bookings recorded yet.</p>
            ) : (
              charts.popularSubjects.map((sub, idx) => {
                const colors = ['bg-[#0c1e42]', 'bg-indigo-700', 'bg-amber-600', 'bg-emerald-700', 'bg-rose-700'];
                return (
                  <div key={sub.subject}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-900 font-extrabold">{sub.subject}</span>
                      <span className="text-slate-700 font-bold">{sub.count} bookings</span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2.5">
                      <div 
                        className={`${colors[idx % colors.length]} h-2.5 rounded-full`} 
                        style={{ width: getPercentage(sub.count, summary.totalBookings) }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

      </div>

      {/* Graph 3: Timeline sessions activity line visual */}
      <div className="bg-white p-6 rounded-2xl border-2 border-slate-300 shadow-sm text-left">
        <h4 className="text-base font-bold text-[#0c1e42] font-serif mb-6 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-amber-700" />
          Sessions Activity History
        </h4>
        <div className="flex items-end justify-between h-40 gap-4 pt-4 border-b-2 border-slate-200 px-4">
          {charts.sessionsOverTime.length === 0 ? (
            <div className="w-full text-center text-xs text-slate-700 font-semibold italic pb-16">
              No historical data available.
            </div>
          ) : (
            charts.sessionsOverTime.map((pt) => (
              <div key={pt.date} className="flex-1 flex flex-col items-center group">
                <span className="text-[11px] text-[#0c1e42] font-extrabold opacity-0 group-hover:opacity-100 transition-opacity mb-1">
                  {pt.count}
                </span>
                <div 
                  className="w-full max-w-[28px] bg-gradient-to-t from-[#0c1e42] to-indigo-700 rounded-t-lg transition-all duration-300 group-hover:brightness-110"
                  style={{ height: `${Math.max(pt.count * 15, 12)}px` }}
                />
                <span className="text-[11px] text-slate-700 font-bold mt-2">{pt.date}</span>
              </div>
            ))
          )}
        </div>
      </div>

    </div>
  );
};

export default Statistics;
