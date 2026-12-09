import React, { useContext, useEffect, useState } from 'react';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';
import Loader from '../components/common/Loader';
import ErrorMessage from '../components/common/ErrorMessage';
import Button from '../components/common/Button';
import { AuthContext } from '../context/AuthContext';
import { AppContext } from '../context/AppContext';
import { getAppSocket } from '../services/socket';
import { SUBJECTS } from '../components/mentors/MentorFilters';
import { Calendar, Clock, Trash2, CheckCircle2, Lock, PlusCircle, Sparkles } from 'lucide-react';

const parseTimeToMinutes = (timeStr) => {
  const match = String(timeStr || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const period = match[3].toUpperCase();
  if (period === 'AM' && hours === 12) hours = 0;
  if (period === 'PM' && hours !== 12) hours += 12;
  return hours * 60 + minutes;
};

const Availability = () => {
  const { user } = useContext(AuthContext);
  const { availability, fetchAvailability, addAvailabilitySlot, deleteAvailabilitySlot, loading, error, clearError } = useContext(AppContext);

  const times = [
    '09:00 AM', '10:00 AM', '11:00 AM', '12:00 PM', '01:00 PM',
    '02:00 PM', '03:00 PM', '04:00 PM', '05:00 PM', '06:00 PM',
    '07:00 PM', '08:00 PM', '09:00 PM', '10:00 PM'
  ];

  const todayStr = new Date().toISOString().split('T')[0];
  const [date, setDate] = useState(todayStr);
  const [startTime, setStartTime] = useState('10:00 AM');
  const [endTime, setEndTime] = useState('11:00 AM');
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (user && (user.mentorId || user.id)) {
      const targetId = user.mentorId || user.id;
      fetchAvailability(targetId);

      const socket = getAppSocket();
      const handleLiveSync = () => {
        fetchAvailability(targetId);
      };
      socket.on('availability_updated', handleLiveSync);
      socket.on('booking_updated', handleLiveSync);

      return () => {
        socket.off('availability_updated', handleLiveSync);
        socket.off('booking_updated', handleLiveSync);
      };
    }
  }, [user]);

  const handleStartTimeChange = (newStart) => {
    setStartTime(newStart);
    const startMin = parseTimeToMinutes(newStart);
    const endMin = parseTimeToMinutes(endTime);
    if (startMin !== null && (endMin === null || endMin <= startMin)) {
      const nextValid = times.find(t => parseTimeToMinutes(t) > startMin);
      if (nextValid) setEndTime(nextValid);
    }
  };

  const handleAddSlot = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!date || !startTime || !endTime || !subject) {
      setFormError('Please fill in all form details.');
      return;
    }

    const startMin = parseTimeToMinutes(startTime);
    const endMin = parseTimeToMinutes(endTime);
    if (startMin === null || endMin === null || endMin <= startMin) {
      setFormError('End time must be after start time.');
      return;
    }

    setFormLoading(true);
    try {
      await addAvailabilitySlot({
        date,
        startTime,
        endTime,
        subject
      });
    } catch (err) {
      setFormError(err.response?.data?.message || err.message || 'Failed to create availability slot.');
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeleteSlot = async (slotId, isBooked) => {
    const confirmMsg = isBooked
      ? 'This slot is currently BOOKED by a student. Deleting it will also remove the session. Are you sure you want to delete it?'
      : 'Are you sure you want to delete this availability slot?';
    if (!window.confirm(confirmMsg)) return;

    try {
      await deleteAvailabilitySlot(slotId);
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to delete slot.');
    }
  };

  const startMinSelected = parseTimeToMinutes(startTime) ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#edf1f7] dark:bg-[#0b0f19] text-slate-900 dark:text-slate-100 transition-colors duration-300">
      <Navbar />

      <div className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 text-left">

        {/* Header */}
        <div className="academic-banner rounded-3xl p-6 sm:p-7 mb-8 text-white">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold mb-2">
            <Sparkles className="w-3.5 h-3.5 text-slate-950" />
            Mentor Office-Hours Scheduler
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-white font-serif flex items-center gap-3">
            Manage Availability Slots
          </h1>
          <p className="text-sm text-slate-100 font-medium mt-1">
            Publish structured academic office hours and subject slots. Students can reserve open times immediately.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

          {/* Form to Add Slots */}
          <div className="lg:col-span-1">
            <div className="bg-white p-6 rounded-2xl border-2 border-slate-300 shadow-sm space-y-5">
              <h3 className="text-lg font-bold text-[#0c1e42] font-serif flex items-center gap-2">
                <PlusCircle className="w-4.5 h-4.5 text-amber-700" />
                Add New Slot
              </h3>

              {formError && <ErrorMessage message={formError} />}

              <form onSubmit={handleAddSlot} className="space-y-4">
                <div>
                  <label htmlFor="availability-date" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Date</label>
                  <input
                    id="availability-date"
                    name="date"
                    type="date"
                    required
                    min={todayStr}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 text-sm text-slate-800"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="availability-startTime" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Start Time</label>
                    <select
                      id="availability-startTime"
                      name="startTime"
                      value={startTime}
                      onChange={(e) => handleStartTimeChange(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-brand-500 text-xs font-bold text-slate-800 cursor-pointer"
                    >
                      {times.slice(0, -1).map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="availability-endTime" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">End Time</label>
                    <select
                      id="availability-endTime"
                      name="endTime"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-brand-500 text-xs font-bold text-slate-800 cursor-pointer"
                    >
                      {times.map(t => (
                        <option key={t} value={t} disabled={(parseTimeToMinutes(t) ?? 0) <= startMinSelected}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="availability-subject" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Subject Topic</label>
                  <select
                    id="availability-subject"
                    name="subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-brand-500 text-sm font-semibold text-slate-800 cursor-pointer"
                  >
                    {SUBJECTS.map(sub => <option key={sub} value={sub}>{sub}</option>)}
                  </select>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  loading={formLoading}
                  className="w-full mt-2 font-bold shadow-md shadow-brand-500/25"
                >
                  Publish Slot
                </Button>

              </form>
            </div>
          </div>

          {/* List of Current Slots */}
          <div className="lg:col-span-2 space-y-4">
            <h3 className="text-xl font-bold text-[#0c1e42] font-serif">Active Calendar Slots</h3>

            {loading ? (
              <Loader message="Fetching calendar slots..." />
            ) : availability.length === 0 ? (
              <div className="bg-white p-8 text-center rounded-2xl border-2 border-slate-300 text-slate-700 text-sm shadow-sm font-semibold">
                No availability slots published yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {availability.map(slot => {
                  const isBooked = slot.status === 'booked';
                  return (
                    <div
                      key={slot.id}
                      className={`p-4 rounded-2xl border-2 flex items-center justify-between gap-4 transition-all duration-200 ${isBooked
                          ? 'border-emerald-400 bg-emerald-50 shadow-xs'
                          : 'border-slate-300 bg-white shadow-xs hover:border-[#0c1e42]'
                        }`}
                    >
                      <div className="flex items-start gap-2.5 text-left">
                        <Clock className={`w-4 h-4 mt-0.5 ${isBooked ? 'text-emerald-800' : 'text-[#0c1e42]'}`} />
                        <div>
                          <p className="text-xs font-extrabold text-slate-900">{slot.startTime} - {slot.endTime}</p>
                          <p className="text-xs text-slate-700 font-semibold mt-0.5">{slot.date} • {slot.subject}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {isBooked && (
                          <span className="text-[10px] font-extrabold text-emerald-950 bg-emerald-200 px-2 py-0.5 rounded-md flex items-center gap-1 uppercase">
                            <Lock className="w-3 h-3" />
                            Booked
                          </span>
                        )}
                        <button
                          type="button"
                          aria-label={isBooked ? 'Delete booked slot and session' : 'Delete slot'}
                          onClick={() => handleDeleteSlot(slot.id, isBooked)}
                          className="p-2 rounded-xl border border-slate-300 text-slate-700 hover:text-rose-700 hover:bg-rose-50 hover:border-rose-300 transition-all cursor-pointer"
                          title={isBooked ? "Delete booked slot & session" : "Delete slot"}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>

      </div>

      <Footer />
    </div>
  );
};

export default Availability;
