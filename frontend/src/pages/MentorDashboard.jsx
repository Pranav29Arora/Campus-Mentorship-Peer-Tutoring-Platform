import React, { useContext, useEffect, useState } from 'react';
import { AppContext } from '../context/AppContext';
import { AuthContext } from '../context/AuthContext';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';
import StatCard from '../components/dashboard/StatCard';
import UpcomingSession from '../components/dashboard/UpcomingSession';
import RecentActivity from '../components/dashboard/RecentActivity';
import ReviewCard from '../components/reviews/ReviewCard';
import Button from '../components/common/Button';
import { Calendar, Clock, Users, Star, Award, PlusCircle, UserCheck, BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { mentorService } from '../services/mentorService';

const parseTimeToMinutes = (timeStr) => {
  const s = String(timeStr || '').trim();
  const ampm = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (ampm) {
    let h = parseInt(ampm[1], 10);
    const m = parseInt(ampm[2], 10);
    const p = ampm[3].toUpperCase();
    if (p === 'AM' && h === 12) h = 0;
    if (p === 'PM' && h !== 12) h += 12;
    return h * 60 + m;
  }
  const mil = s.match(/^(\d{1,2}):(\d{2})$/);
  if (mil) return parseInt(mil[1], 10) * 60 + parseInt(mil[2], 10);
  return 0;
};

const MentorDashboard = () => {
  const { user } = useContext(AuthContext);
  const { bookings, availability, fetchAvailability } = useContext(AppContext);
  const [mentorProfile, setMentorProfile] = useState(null);
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    if (user && user.mentorId) {
      // Load mentor's profile stats & reviews from service
      mentorService.getMentorById(user.mentorId)
        .then(profile => {
          setMentorProfile(profile);
          if (profile.reviews) {
            setReviews(profile.reviews);
          }
        })
        .catch(err => console.error('Failed to load mentor stats:', err));

      // Fetch availability slots
      fetchAvailability(user.mentorId);
    }
  }, [user?.id, user?.mentorId, bookings.length]);

  // Compute Mentor statistics
  const mentorBookings = bookings.filter(b => b.mentorId === user?.mentorId);
  const completedBookings = mentorBookings.filter(b => b.status === 'completed');

  // Convert unbooked availability slots into pseudo-bookings
  const unbookedPseudoBookings = (availability || [])
    .filter(slot => slot.status === 'available')
    .map(slot => ({
      id: slot.id,
      mentorId: slot.mentorId,
      studentId: '',
      studentName: 'Open Slot (Awaiting Student)',
      subject: slot.subject,
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      status: 'upcoming',
      isOpenSlot: true
    }));

  // Combine real booked sessions and unbooked slots
  const allScheduled = [...mentorBookings.filter(b => b.status === 'upcoming'), ...unbookedPseudoBookings];

  // Sort chronologically by date and startTime
  const compareSchedule = (a, b) => {
    const dateDiff = new Date(a.date) - new Date(b.date);
    if (dateDiff !== 0) return dateDiff;
    return parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime);
  };

  allScheduled.sort(compareSchedule);

  const upcomingBooked = mentorBookings
    .filter(b => b.status === 'upcoming')
    .sort(compareSchedule);

  const upcomingBookings = upcomingBooked;

  // Unique students connected
  const totalStudents = new Set(mentorBookings.map(b => b.studentId).filter(Boolean)).size;

  // Filter today's sessions
  const todayStr = new Date().toISOString().split('T')[0];
  const todaySessions = allScheduled.filter(b => b.date === todayStr);

  return (
    <div className="min-h-screen flex flex-col bg-[#edf1f7] dark:bg-[#0b0f19] text-slate-900 dark:text-slate-100 transition-colors duration-300">
      <Navbar />

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 text-left">

        {/* Classic Academic Mentor Header Banner */}
        <div className="academic-banner rounded-3xl p-6 sm:p-8 mb-8 text-white flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold mb-3">
              <Award className="w-3.5 h-3.5 text-slate-950" />
              Faculty & Senior Mentor Portal • {user?.department || 'Campus'}
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold text-white font-serif tracking-tight">Mentor Dashboard</h1>
            <p className="text-sm text-slate-100 font-medium mt-1.5 max-w-2xl">
              Academic mentoring console for <strong className="text-amber-300 font-bold">{user?.name}</strong>. Host live 1-on-1 classes, publish office hours, and guide junior students.
            </p>
          </div>

          <div className="flex gap-2.5 flex-wrap">
            <Link
              to="/mentor/availability"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs shadow-sm transition-all"
            >
              <PlusCircle className="w-4 h-4" />
              Add Availability
            </Link>
            <Link
              to="/mentor/profile"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/35 font-bold text-xs transition-all"
            >
              <UserCheck className="w-4 h-4" />
              Edit Profile
            </Link>
          </div>
        </div>

        {/* 1. Statistics Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <StatCard
            title="Upcoming Bookings"
            value={upcomingBookings.length}
            icon={Calendar}
            color="brand"
          />
          <StatCard
            title="Sessions Completed"
            value={completedBookings.length}
            icon={Award}
            color="emerald"
          />
          <StatCard
            title="Total Students"
            value={totalStudents}
            icon={Users}
            color="amber"
          />
          <StatCard
            title="Average Rating"
            value={mentorProfile ? `${mentorProfile.rating}★` : '5.0★'}
            icon={Star}
            color="emerald"
            description={`${reviews.length} total reviews`}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

          {/* Left Panel: Schedules */}
          <div className="lg:col-span-2 space-y-8">

            {/* Today's appointments */}
            <div className="space-y-4">
              <h3 className="text-xl font-bold text-[#0c1e42] font-serif flex items-center gap-2">
                <Clock className="w-5 h-5 text-amber-700" />
                Today's Sessions
              </h3>
              {todaySessions.length === 0 ? (
                <div className="bg-white p-6 text-center rounded-2xl border-2 border-slate-300 text-slate-700 text-sm shadow-sm font-semibold">
                  No sessions scheduled for today ({todayStr}).
                </div>
              ) : (
                <div className="space-y-4">
                  {todaySessions.map(b => (
                    <UpcomingSession key={b.id} booking={b} role="mentor" />
                  ))}
                </div>
              )}
            </div>

            {/* Booked Student Sessions vs Open Office-Hour Slots */}
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-xl font-bold text-[#0c1e42] font-serif flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-amber-700" />
                  Booked Student Sessions ({upcomingBooked.length})
                </h3>
                <Link to="/mentor/bookings" className="text-xs font-extrabold text-[#0c1e42] hover:text-amber-700 underline">
                  Manage bookings →
                </Link>
              </div>
              {upcomingBooked.length === 0 ? (
                <div className="bg-white p-8 text-center rounded-2xl border-2 border-slate-300 text-slate-700 text-sm shadow-sm font-semibold">
                  No student bookings confirmed yet.
                </div>
              ) : (
                <div className="space-y-4">
                  {upcomingBooked.map(b => (
                    <UpcomingSession key={b.id} booking={b} role="mentor" />
                  ))}
                </div>
              )}
            </div>

            {/* Open Published Slots */}
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-xl font-bold text-[#0c1e42] font-serif flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-amber-700" />
                  Published Open Office-Hour Slots ({unbookedPseudoBookings.length})
                </h3>
                <Link to="/mentor/availability" className="text-xs font-extrabold text-[#0c1e42] hover:text-amber-700 underline">
                  Publish / edit slots →
                </Link>
              </div>
              {unbookedPseudoBookings.length === 0 ? (
                <div className="bg-white p-6 text-center rounded-2xl border-2 border-slate-300 text-slate-700 text-sm shadow-sm font-semibold">
                  All published slots are booked or none published yet.
                </div>
              ) : (
                <div className="space-y-4">
                  {unbookedPseudoBookings.map(b => (
                    <UpcomingSession key={b.id} booking={b} role="mentor" />
                  ))}
                </div>
              )}
            </div>

            {/* Recent reviews list */}
            <div className="space-y-4">
              <h3 className="text-xl font-bold text-[#0c1e42] font-serif flex items-center gap-2">
                <Star className="w-5 h-5 text-amber-600" />
                Recent Student Reviews
              </h3>
              {reviews.length === 0 ? (
                <p className="text-xs text-slate-700 font-medium italic pl-1">No student reviews received yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {reviews.slice(0, 4).map(r => (
                    <ReviewCard key={r.id} review={r} />
                  ))}
                </div>
              )}
            </div>

          </div>

          {/* Right Panel: Timeline logs */}
          <div className="lg:col-span-1">
            <RecentActivity bookings={mentorBookings} role="mentor" />
          </div>

        </div>

      </div>

      <Footer />
    </div>
  );
};

export default MentorDashboard;
