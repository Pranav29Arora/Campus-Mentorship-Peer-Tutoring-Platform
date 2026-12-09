import React, { useContext, useEffect, useState, useCallback } from 'react';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';
import AdminSidebar from '../components/admin/AdminSidebar';
import StatCard from '../components/dashboard/StatCard';
import UserTable from '../components/admin/UserTable';
import BookingTable from '../components/admin/BookingTable';
import Statistics from '../components/admin/Statistics';
import Loader from '../components/common/Loader';
import ErrorMessage from '../components/common/ErrorMessage';
import { AppContext } from '../context/AppContext';
import { Shield, Users, Calendar, Award, Star, ToggleLeft, Activity, Clock, Trash2, Lock, Video } from 'lucide-react';
import { adminService } from '../services/adminService';
import { getAppSocket } from '../services/socket';

const AdminDashboard = ({ activeTab = 'stats' }) => {
  const { bookings, cancelBooking, completeBooking, deleteBooking, fetchBookings } = useContext(AppContext);
  const [users, setUsers] = useState([]);
  const [allSlots, setAllSlots] = useState([]);
  const [activityFeed, setActivityFeed] = useState([]);
  const [liveConnected, setLiveConnected] = useState(true);
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [stats, setStats] = useState({
    summary: {
      totalStudents: 0,
      totalMentors: 0,
      totalBookings: 0,
      completedSessions: 0,
      activeUsers: 0,
      liveActiveRooms: 0,
      avgRating: 5.0
    },
    charts: {
      sessionsOverTime: [],
      popularSubjects: []
    }
  });

  const loadAdminData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [statsData, usersData, slotsData, activityData] = await Promise.all([
        adminService.getStatistics(),
        adminService.getUsers(),
        adminService.getAllAvailability(),
        adminService.getActivity()
      ]);
      if (statsData) setStats(statsData);
      if (usersData) setUsers(usersData);
      if (slotsData) setAllSlots(slotsData);
      if (Array.isArray(activityData)) setActivityFeed(activityData);
    } catch (err) {
      console.error('Failed to load admin dashboard data:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminData(false);
  }, [bookings.length, loadAdminData]);

  // Real-time Socket.io reflection of EVERY student & mentor activity across the platform
  useEffect(() => {
    const socket = getAppSocket();
    setLiveConnected(socket.connected);

    const handleConnect = () => setLiveConnected(true);
    const handleDisconnect = () => setLiveConnected(false);

    const handlePlatformRefresh = () => {
      loadAdminData(true);
      fetchBookings?.();
    };

    const handleActivityEvent = (entry) => {
      if (!entry) return;
      setActivityFeed(prev => [entry, ...prev.filter(item => item.id !== entry.id)].slice(0, 30));
      loadAdminData(true);
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('user_updated', handlePlatformRefresh);
    socket.on('booking_updated', handlePlatformRefresh);
    socket.on('availability_updated', handlePlatformRefresh);
    socket.on('review_updated', handlePlatformRefresh);
    socket.on('platform_activity', handleActivityEvent);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('user_updated', handlePlatformRefresh);
      socket.off('booking_updated', handlePlatformRefresh);
      socket.off('availability_updated', handlePlatformRefresh);
      socket.off('review_updated', handlePlatformRefresh);
      socket.off('platform_activity', handleActivityEvent);
    };
  }, [loadAdminData, fetchBookings]);

  const handleToggleUserStatus = async (userId, newStatus) => {
    setActionError('');
    try {
      await adminService.updateUserStatus(userId, newStatus);
      await loadAdminData(true);
    } catch (err) {
      setActionError(err.message || 'Failed to update user status.');
    }
  };

  const handleUpdateUser = async (userId, updateData) => {
    setActionError('');
    try {
      await adminService.updateUser(userId, updateData);
      await loadAdminData(true);
    } catch (err) {
      setActionError(err.message || 'Failed to update user details.');
      throw err;
    }
  };

  const handleDeleteUser = async (userId) => {
    setActionError('');
    try {
      await adminService.deleteUser(userId);
      await Promise.all([loadAdminData(true), fetchBookings?.()]);
    } catch (err) {
      setActionError(err.message || 'Failed to delete user.');
    }
  };

  const handleDeleteSlot = async (slotId) => {
    setActionError('');
    try {
      await adminService.deleteAvailabilitySlot(slotId);
      await Promise.all([loadAdminData(true), fetchBookings?.()]);
    } catch (err) {
      setActionError(err.message || 'Failed to delete availability slot.');
    }
  };

  const handleAdminCompleteBooking = async (bookingId) => {
    setActionError('');
    try {
      await completeBooking(bookingId);
      await loadAdminData(true);
    } catch (err) {
      setActionError(err.message || 'Failed to complete booking.');
    }
  };

  const handleAdminCancelBooking = async (bookingId) => {
    setActionError('');
    try {
      await cancelBooking(bookingId);
      await loadAdminData(true);
    } catch (err) {
      setActionError(err.message || 'Failed to cancel booking.');
    }
  };

  const handleAdminDeleteBooking = async (bookingId) => {
    setActionError('');
    try {
      await deleteBooking(bookingId);
      await loadAdminData(true);
    } catch (err) {
      setActionError(err.message || 'Failed to delete booking.');
    }
  };

  const getActivityBadge = (type = '') => {
    if (type.startsWith('booking_')) return { label: 'Booking', cls: 'bg-indigo-100 text-[#0c1e42] border-indigo-300' };
    if (type.startsWith('slot_')) return { label: 'Schedule', cls: 'bg-amber-100 text-amber-900 border-amber-300' };
    if (type.startsWith('user_') || type === 'profile_updated' || type === 'mentor_updated') {
      return { label: 'Account', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' };
    }
    if (type.startsWith('video_') || type.startsWith('call_')) {
      return { label: 'Live Room', cls: 'bg-rose-100 text-rose-900 border-rose-300' };
    }
    if (type.startsWith('review_')) return { label: 'Review', cls: 'bg-amber-100 text-amber-900 border-amber-300' };
    return { label: 'Admin', cls: 'bg-slate-200 text-slate-900 border-slate-300' };
  };

  const { summary } = stats;

  return (
    <div className="min-h-screen flex flex-col bg-[#edf1f7] dark:bg-[#0b0f19] text-slate-900 dark:text-slate-100 transition-colors duration-300">
      <Navbar />

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 text-left">
        
        {/* Classic Institutional Admin Banner */}
        <div className="academic-banner rounded-3xl p-6 sm:p-8 mb-8 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold mb-3">
              <Shield className="w-3.5 h-3.5 text-slate-950" />
              Dean & Platform Oversight Console
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold text-white font-serif flex items-center gap-2.5">
              Administration Center
            </h1>
            <p className="text-sm text-slate-100 font-medium mt-1.5 max-w-2xl">
              Live institutional visibility across registered students, senior mentors, tutoring schedules, and active classroom rooms.
            </p>
          </div>
          <div className={`self-start lg:self-center inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-extrabold shadow-xs ${
            liveConnected
              ? 'bg-emerald-400 text-slate-950 border-emerald-300'
              : 'bg-amber-400 text-slate-950 border-amber-300'
          }`}>
            <span className={`w-2.5 h-2.5 rounded-full ${liveConnected ? 'bg-slate-950 animate-pulse' : 'bg-rose-700'}`} />
            {liveConnected ? 'Live Platform Sync Active' : 'Reconnecting Stream...'}
          </div>
        </div>

        {actionError && <ErrorMessage message={actionError} onRetry={() => setActionError('')} />}

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          
          {/* Sidebar */}
          <div className="lg:col-span-1">
            <AdminSidebar activeTab={activeTab} liveConnected={liveConnected} />
          </div>

          {/* Tab Contents */}
          <div className="lg:col-span-3 space-y-8">
            {loading ? (
              <Loader message="Fetching live platform records..." />
            ) : (
              <>
                {/* 1. Statistics & Live Platform Activity Tab */}
                {activeTab === 'stats' && (
                  <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                      <StatCard
                        title="Total Students"
                        value={summary.totalStudents}
                        icon={Users}
                        color="brand"
                      />
                      <StatCard
                        title="Total Mentors"
                        value={summary.totalMentors}
                        icon={Award}
                        color="amber"
                      />
                      <StatCard
                        title="Total Sessions"
                        value={summary.totalBookings}
                        icon={Calendar}
                        color="brand"
                      />
                      <StatCard
                        title="Completed Sessions"
                        value={summary.completedSessions}
                        icon={CheckCircle2}
                        color="emerald"
                      />
                      <StatCard
                        title="Live Video Rooms"
                        value={summary.liveActiveRooms || 0}
                        icon={Video}
                        color={(summary.liveActiveRooms || 0) > 0 ? 'rose' : 'brand'}
                      />
                      <StatCard
                        title="Avg Rating"
                        value={`${summary.avgRating}★`}
                        icon={Star}
                        color="amber"
                      />
                    </div>

                    {/* Real-Time Platform Activity Feed */}
                    <div className="bg-white p-6 rounded-2xl border-2 border-slate-300 shadow-sm text-left">
                      <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-200">
                        <h4 className="text-base font-bold text-[#0c1e42] font-serif flex items-center gap-2">
                          <Activity className="w-4 h-4 text-amber-700" />
                          Live Student & Mentor Activity Stream
                        </h4>
                        <span className="text-xs font-extrabold text-emerald-800">
                          {liveConnected ? '● Streaming live updates' : 'Reconnecting...'}
                        </span>
                      </div>
                      {activityFeed.length === 0 ? (
                        <p className="text-xs text-slate-700 font-medium italic py-4">
                          Listening for live registrations, slot updates, bookings, video calls, and reviews...
                        </p>
                      ) : (
                        <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                          {activityFeed.map(item => {
                            const badge = getActivityBadge(item.type);
                            return (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-100 border border-slate-300 text-xs"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded border flex-shrink-0 ${badge.cls}`}>
                                    {badge.label}
                                  </span>
                                  <span className="font-bold text-slate-900 truncate">{item.message}</span>
                                </div>
                                <span className="text-[11px] text-slate-700 font-mono font-semibold flex-shrink-0">
                                  {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <Statistics stats={stats} />
                  </div>
                )}

                {/* 2. Users Management Tab (Students & Mentors CRUD) */}
                {activeTab === 'users' && (
                  <div className="space-y-4 animate-in fade-in duration-300">
                    <h3 className="text-2xl font-bold text-[#0c1e42] font-serif">Manage User Access</h3>
                    <UserTable
                      users={users}
                      onToggleStatus={handleToggleUserStatus}
                      onUpdateUser={handleUpdateUser}
                      onDeleteUser={handleDeleteUser}
                    />
                  </div>
                )}

                {/* 3. Bookings Management Tab */}
                {activeTab === 'bookings' && (
                  <div className="space-y-4 animate-in fade-in duration-300">
                    <h3 className="text-2xl font-bold text-[#0c1e42] font-serif">Track Scheduled Bookings</h3>
                    <BookingTable
                      bookings={bookings}
                      onCompleteBooking={handleAdminCompleteBooking}
                      onCancelBooking={handleAdminCancelBooking}
                      onDeleteBooking={handleAdminDeleteBooking}
                    />
                  </div>
                )}

                {/* 4. Mentor Availability Slots Tab */}
                {activeTab === 'slots' && (
                  <div className="space-y-4 animate-in fade-in duration-300">
                    <div className="flex items-center justify-between">
                      <h3 className="text-2xl font-bold text-[#0c1e42] font-serif">Published Mentor Slots ({allSlots.length})</h3>
                      <span className="text-xs text-slate-700 font-bold">
                        {allSlots.filter(s => s.status === 'available').length} open • {allSlots.filter(s => s.status === 'booked').length} booked
                      </span>
                    </div>

                    {allSlots.length === 0 ? (
                      <div className="bg-white p-10 rounded-2xl border-2 border-slate-300 text-center text-sm font-semibold text-slate-700">
                        No mentor availability slots published yet.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {allSlots.map(slot => {
                          const isBooked = slot.status === 'booked';
                          return (
                            <div
                              key={slot.id}
                              className={`p-4 rounded-2xl border-2 bg-white flex items-center justify-between gap-3 shadow-xs ${
                                isBooked ? 'border-emerald-400 bg-emerald-50' : 'border-slate-300'
                              }`}
                            >
                              <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-extrabold text-slate-900 truncate">{slot.mentorName}</span>
                                  <span className="text-[11px] px-2 py-0.5 rounded bg-indigo-100 text-[#0c1e42] border border-indigo-300 font-bold">
                                    {slot.subject}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-800 font-semibold flex items-center gap-1.5">
                                  <Clock className="w-3.5 h-3.5 text-[#0c1e42]" />
                                  {slot.date} • {slot.startTime} - {slot.endTime}
                                </p>
                              </div>

                              <div className="flex items-center gap-2 flex-shrink-0">
                                {isBooked ? (
                                  <span className="text-[10px] font-extrabold text-emerald-950 bg-emerald-200 px-2 py-0.5 rounded-md flex items-center gap-1 uppercase">
                                    <Lock className="w-3 h-3" /> Booked
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-extrabold text-amber-950 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-md uppercase">
                                    Open
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm(`Remove slot by ${slot.mentorName} on ${slot.date}?`)) {
                                      handleDeleteSlot(slot.id);
                                    }
                                  }}
                                  className="p-2 rounded-xl border-2 border-rose-300 text-rose-700 hover:bg-rose-50 cursor-pointer"
                                  title="Delete slot"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

        </div>

      </div>

      <Footer />
    </div>
  );
};

// SVG visual helper
const CheckCircle2 = (props) => (
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    width="24" 
    height="24" 
    viewBox="0 0 24 24" 
    fill="none" 
    stroke="currentColor" 
    strokeWidth="2" 
    strokeLinecap="round" 
    strokeLinejoin="round" 
    {...props}
  >
    <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/>
    <path d="m9 12 2 2 4-4"/>
  </svg>
);

export default AdminDashboard;
