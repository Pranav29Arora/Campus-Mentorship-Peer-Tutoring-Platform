import React, { useContext, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';
import Loader from '../components/common/Loader';
import ErrorMessage from '../components/common/ErrorMessage';
import RatingStars from '../components/mentors/RatingStars';
import ReviewList from '../components/reviews/ReviewList';
import BookingModal from '../components/booking/BookingModal';
import { mentorService } from '../services/mentorService';
import { AuthContext } from '../context/AuthContext';
import { getAppSocket } from '../services/socket';
import { Calendar, Star, Clock, ChevronLeft, Award, CheckCircle, ShieldCheck } from 'lucide-react';
import Button from '../components/common/Button';

const MentorDetails = () => {
  const { id } = useParams();
  const { user } = useContext(AuthContext);
  const [mentor, setMentor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [preselectedSlot, setPreselectedSlot] = useState(null);
  const [bookingError, setBookingError] = useState('');

  useEffect(() => {
    loadMentorProfile(false);

    const socket = getAppSocket();
    const handleLiveSync = () => {
      loadMentorProfile(true);
    };
    socket.on('availability_updated', handleLiveSync);
    socket.on('booking_updated', handleLiveSync);

    return () => {
      socket.off('availability_updated', handleLiveSync);
      socket.off('booking_updated', handleLiveSync);
    };
  }, [id]);

  const loadMentorProfile = async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await mentorService.getMentorById(id);
      setMentor(data);
    } catch (err) {
      if (!silent) setError(err.message || 'Failed to load mentor details.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleBookClick = (slot = null) => {
    setBookingError('');
    if (!user) {
      setBookingError('You must sign in as a student to schedule tutoring.');
      return;
    }
    if (user.role !== 'student') {
      setBookingError('Only student accounts are authorized to book tutoring.');
      return;
    }
    setPreselectedSlot(slot);
    setBookingOpen(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0b0f19] text-slate-800 dark:text-slate-100 transition-colors duration-300">
        <Navbar />
        <div className="flex-1 flex items-center justify-center">
          <Loader message="Loading mentor profile details..." />
        </div>
        <Footer />
      </div>
    );
  }

  if (error || !mentor) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0b0f19] text-slate-800 dark:text-slate-100 transition-colors duration-300">
        <Navbar />
        <div className="flex-1 flex items-center justify-center max-w-md mx-auto px-4">
          <ErrorMessage message={error} onRetry={loadMentorProfile} />
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#edf1f7] dark:bg-[#0b0f19] text-slate-900 dark:text-slate-100 transition-colors duration-300">
      <Navbar />

      <div className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 text-left">

        {/* Back Link */}
        <Link to="/mentors" className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0c1e42] hover:text-amber-700 transition-colors mb-6">
          <ChevronLeft className="w-4 h-4" />
          Back to Discover Mentors
        </Link>

        {bookingError && (
          <div className="p-4 mb-6 rounded-2xl border border-rose-200 bg-rose-50 text-sm font-medium text-rose-700">
            {bookingError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

          {/* Left / Center: Profile Bio & Reviews */}
          <div className="lg:col-span-2 space-y-6">

            {/* Main Profile Info Card */}
            <div className="bg-white p-6 sm:p-8 rounded-2xl border-2 border-slate-300 shadow-sm space-y-6">
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
                <img
                  src={mentor.avatar}
                  alt={mentor.name}
                  className="w-24 h-24 rounded-2xl border-2 border-slate-300 object-cover shadow-sm flex-shrink-0"
                />
                <div className="text-center sm:text-left space-y-1.5 min-w-0">
                  <div className="flex items-center justify-center sm:justify-start gap-2">
                    <h2 className="text-2xl sm:text-3xl font-bold text-[#0c1e42] font-serif">{mentor.name}</h2>
                    <span className="p-1 bg-emerald-100 text-emerald-800 rounded-full border border-emerald-300" title="Verified Senior">
                      <ShieldCheck className="w-4 h-4" />
                    </span>
                  </div>
                  <p className="text-sm font-extrabold text-amber-800">
                    {mentor.department} • <span className="text-slate-700 font-bold">{mentor.year}th Year Senior Mentor</span>
                  </p>

                  {/* Rating */}
                  <div className="flex items-center justify-center sm:justify-start gap-2 pt-0.5">
                    <RatingStars rating={mentor.rating} size={16} />
                    <span className="text-sm font-extrabold text-amber-700">{mentor.rating}</span>
                    <span className="text-xs text-slate-700 font-semibold">• {mentor.totalSessions} tutoring sessions</span>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider mb-2 font-sans">Academic Biography</h4>
                <p className="text-sm text-slate-800 font-medium leading-relaxed bg-slate-100 p-4 rounded-xl border border-slate-300 italic">
                  "{mentor.bio}"
                </p>
              </div>

              {/* Tags Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-200">
                <div>
                  <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider mb-2">Subject Competencies</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {mentor.subjects.map(sub => (
                      <span key={sub} className="text-xs px-3 py-1 bg-slate-100 border border-slate-200 text-slate-700 rounded-lg font-semibold">
                        {sub}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider mb-2">Key Expertise</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {mentor.expertise.map(exp => (
                      <span key={exp} className="text-xs px-3 py-1 bg-brand-50 border border-brand-200 text-brand-700 rounded-lg font-semibold">
                        {exp}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

            </div>

            {/* Peer Reviews section */}
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-slate-900 font-sans flex items-center gap-2">
                <Award className="w-5 h-5 text-brand-600" />
                Student Reviews ({mentor.reviews?.length || 0})
              </h3>
              <ReviewList reviews={mentor.reviews} />
            </div>

          </div>

          {/* Right Column: Interactive Availability Scheduling widgets */}
          <div className="lg:col-span-1">
            <div className="bg-white p-6 rounded-2xl border-2 border-slate-300 shadow-sm space-y-6 sticky top-24">
              <div className="pb-4 border-b border-slate-200">
                <h3 className="font-serif font-bold text-[#0c1e42] text-lg">Schedule Tutoring</h3>
                <p className="text-xs text-slate-700 font-medium mt-1">Book an available slot directly below.</p>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 font-semibold">Total sessions completed:</span>
                  <span className="font-extrabold text-slate-900">{mentor.totalSessions}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 font-semibold">Avg. Student Rating:</span>
                  <span className="font-extrabold text-slate-900 flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                    {mentor.rating} / 5.0
                  </span>
                </div>
              </div>

              {/* Live Available Slots Preview */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <p className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                  Open Slots ({(mentor.availability || []).filter(s => s.status === 'available').length})
                </p>
                {(mentor.availability || []).filter(s => s.status === 'available').length === 0 ? (
                  <p className="text-xs text-slate-700 italic py-2">
                    No open slots published right now.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {(mentor.availability || [])
                      .filter(s => s.status === 'available')
                      .slice(0, 6)
                      .map(slot => (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => handleBookClick(slot)}
                          className="w-full p-2.5 rounded-xl border-2 border-slate-300 hover:border-[#0c1e42] hover:bg-indigo-50 text-left transition-all flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div>
                            <p className="text-xs font-extrabold text-slate-900">{slot.date}</p>
                            <p className="text-[11px] text-slate-700 font-semibold flex items-center gap-1 mt-0.5">
                              <Clock className="w-3 h-3 text-[#0c1e42]" />
                              {slot.startTime} - {slot.endTime}
                            </p>
                            <p className="text-[11px] text-[#0c1e42] font-bold mt-0.5">{slot.subject}</p>
                          </div>
                          <span className="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-bold">
                            Book
                          </span>
                        </button>
                      ))}
                  </div>
                )}
              </div>

              <Button
                variant="primary"
                onClick={() => handleBookClick(null)}
                className="w-full py-3 shadow-md shadow-brand-500/25 font-bold"
                icon={Calendar}
              >
                Schedule Session
              </Button>

              <div className="rounded-2xl border border-slate-200 p-3.5 bg-slate-50 text-[11px] text-slate-500 leading-normal flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                Double booking check will automatically run against your active calendar on checkout.
              </div>

            </div>
          </div>

        </div>

      </div>

      {/* Booking Dialog Modal */}
      {mentor && (
        <BookingModal
          mentor={mentor}
          isOpen={bookingOpen}
          initialSlot={preselectedSlot}
          onClose={() => {
            setBookingOpen(false);
            setPreselectedSlot(null);
            loadMentorProfile(true);
          }}
        />
      )}

      <Footer />
    </div>
  );
};

export default MentorDetails;
