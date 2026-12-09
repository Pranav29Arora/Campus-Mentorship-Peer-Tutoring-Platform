import React, { useContext, useState } from 'react';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';
import Loader from '../components/common/Loader';
import ErrorMessage from '../components/common/ErrorMessage';
import UpcomingSession from '../components/dashboard/UpcomingSession';
import Button from '../components/common/Button';
import Modal from '../components/common/Modal';
import ReviewForm from '../components/reviews/ReviewForm';
import { AuthContext } from '../context/AuthContext';
import { AppContext } from '../context/AppContext';
import { Calendar, Clock, Video, CheckCircle2, XCircle, Award, Sparkles, Trash2, Star } from 'lucide-react';
import { Link } from 'react-router-dom';

const Bookings = () => {
  const { user } = useContext(AuthContext);
  const { bookings, cancelBooking, completeBooking, deleteBooking, submitReview, loading, error } = useContext(AppContext);
  const [activeTab, setActiveTab] = useState('upcoming');
  const [reviewBooking, setReviewBooking] = useState(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewSuccess, setReviewSuccess] = useState(false);
  const [reviewError, setReviewError] = useState('');

  const isBookingReviewed = (b) => {
    if (b.isReviewed) return true;
    if (import.meta.env.VITE_USE_MOCK_DATA === 'true') {
      try {
        const reviews = JSON.parse(localStorage.getItem('cc_reviews') || '[]');
        return reviews.some(r => r.bookingId === b.id);
      } catch {
        return false;
      }
    }
    return false;
  };

  const handleOpenReview = (booking) => {
    setReviewSuccess(false);
    setReviewError('');
    setReviewBooking(booking);
  };

  const handleReviewSubmit = async (rating, comment) => {
    if (!reviewBooking) return;
    setReviewLoading(true);
    setReviewError('');
    try {
      await submitReview(reviewBooking.id, rating, comment);
      setReviewSuccess(true);
      setTimeout(() => {
        setReviewBooking(null);
        setReviewSuccess(false);
      }, 1400);
    } catch (err) {
      setReviewError(err.message || 'Failed to submit review.');
    } finally {
      setReviewLoading(false);
    }
  };

  const filteredBookings = bookings.filter(b => {
    if (activeTab === 'upcoming') {
      return b.status === 'upcoming';
    }
    return b.status === 'completed' || b.status === 'cancelled';
  });

  const handleCancel = async (bookingId) => {
    if (window.confirm('Are you sure you want to cancel this tutoring session?')) {
      try {
        await cancelBooking(bookingId);
      } catch (err) {
        alert(err.message || 'Cancellation failed.');
      }
    }
  };

  const handleComplete = async (bookingId) => {
    try {
      await completeBooking(bookingId);
    } catch (err) {
      alert(err.message || 'Update failed.');
    }
  };

  const handleDeleteBooking = async (bookingId) => {
    if (window.confirm('Are you sure you want to delete this session?')) {
      try {
        await deleteBooking(bookingId);
      } catch (err) {
        alert(err.message || 'Failed to delete session.');
      }
    }
  };

  const tabClass = (tab) => 
    `flex-1 text-center py-3.5 text-sm font-extrabold transition-all duration-200 border-b-2 cursor-pointer ${
      activeTab === tab
        ? 'border-[#0c1e42] text-white bg-[#0c1e42]'
        : 'border-transparent text-slate-700 hover:text-[#0c1e42] bg-slate-100'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#edf1f7] dark:bg-[#0b0f19] text-slate-900 dark:text-slate-100 transition-colors duration-300">
      <Navbar />

      <div className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 text-left">
        
        {/* Header */}
        <div className="academic-banner rounded-3xl p-6 sm:p-7 mb-8 text-white">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold mb-2">
            <Sparkles className="w-3.5 h-3.5 text-slate-950" />
            Academic Schedule & History
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-white font-serif flex items-center gap-3">
            Your Bookings Calendar
          </h1>
          <p className="text-sm text-slate-100 font-medium mt-1">
            Track scheduled 1-to-1 video mentoring sessions, enter active study rooms, and review completed session records.
          </p>
        </div>

        {error && <ErrorMessage message={error} />}

        {/* Tabs */}
        <div className="flex w-full mb-6 rounded-2xl overflow-hidden border-2 border-slate-300 shadow-xs">
          <button onClick={() => setActiveTab('upcoming')} className={tabClass('upcoming')}>
            Upcoming Sessions ({bookings.filter(b => b.status === 'upcoming').length})
          </button>
          <button onClick={() => setActiveTab('history')} className={tabClass('history')}>
            Session History ({bookings.filter(b => b.status !== 'upcoming').length})
          </button>
        </div>

        {/* Listings */}
        {loading ? (
          <Loader message="Fetching bookings data..." />
        ) : filteredBookings.length === 0 ? (
          <div className="bg-white p-12 text-center rounded-3xl border border-slate-200 text-slate-500 shadow-sm">
            <Calendar className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium mb-4">No appointments found under this tab.</p>
            {user?.role === 'student' && activeTab === 'upcoming' && (
              <Link to="/mentors">
                <Button variant="primary" size="sm" className="font-bold">Find a Mentor</Button>
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredBookings.map((b) => {
              const isUpcoming = b.status === 'upcoming';
              const isCompleted = b.status === 'completed';
              const isCancelled = b.status === 'cancelled';
              const role = user?.role;

              return (
                <div 
                  key={b.id} 
                  className={`bg-white p-6 rounded-2xl border-2 transition-all duration-200 shadow-sm ${
                    isUpcoming 
                      ? 'border-slate-300 border-l-4 border-l-[#0c1e42] hover:shadow-md' 
                      : 'border-slate-300'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    
                    {/* Details Info */}
                    <div className="space-y-2 text-left">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] px-2.5 py-0.5 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 font-bold uppercase tracking-wider">
                          {b.subject}
                        </span>
                        
                        {/* Status Badges */}
                        <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider flex items-center gap-1 ${
                          isCompleted 
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                            : isCancelled
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                        }`}>
                          {isCompleted && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                          {isCancelled && <XCircle className="w-3 h-3 text-rose-600" />}
                          {isUpcoming && <Clock className="w-3 h-3 text-indigo-600" />}
                          {b.status}
                        </span>
                      </div>

                      <div className="space-y-1 text-slate-600">
                        <p className="text-sm">
                          {role === 'student' ? 'Mentor: ' : 'Student: '}
                          <strong className="text-slate-900 font-bold">
                            {role === 'student' ? b.mentorName : b.studentName || 'Junior Student'}
                          </strong>
                        </p>
                        <div className="flex items-center gap-4 text-xs text-slate-700 font-semibold flex-wrap pt-0.5">
                          <span className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-brand-600" />
                            {b.date}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-brand-600" />
                            {b.startTime} - {b.endTime}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-2 self-stretch sm:self-center flex-wrap sm:flex-nowrap">
                      {isUpcoming && (
                        <>
                          <Link to={`/${role}/video/${b.id}`} className="flex-1 sm:flex-initial">
                            <Button variant="primary" size="sm" icon={Video} className="w-full font-bold shadow-md shadow-brand-500/25">
                              Join Call
                            </Button>
                          </Link>
                          
                          {role === 'student' ? (
                            <Button 
                              variant="outline" 
                              size="sm" 
                              onClick={() => handleCancel(b.id)}
                              className="font-semibold text-rose-600 border-rose-200 hover:bg-rose-50"
                            >
                              Cancel
                            </Button>
                          ) : (
                            <>
                              <Button 
                                variant="outline" 
                                size="sm" 
                                onClick={() => handleComplete(b.id)}
                                icon={CheckCircle2}
                                className="font-semibold text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                              >
                                Mark Completed
                              </Button>
                              <Button 
                                variant="outline" 
                                size="sm" 
                                onClick={() => handleCancel(b.id)}
                                className="font-semibold text-rose-600 border-rose-200 hover:bg-rose-50"
                              >
                                Cancel
                              </Button>
                            </>
                          )}
                        </>
                      )}
                      
                      {isCompleted && role === 'student' && (
                        isBookingReviewed(b) ? (
                          <span className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg font-bold px-2.5 py-1 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Reviewed
                          </span>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            icon={Star}
                            onClick={() => handleOpenReview(b)}
                            className="font-semibold text-amber-700 border-amber-300 hover:bg-amber-50"
                          >
                            Leave Review
                          </Button>
                        )
                      )}

                      <button
                        type="button"
                        aria-label="Delete session"
                        onClick={() => handleDeleteBooking(b.id)}
                        className="p-2 rounded-xl border border-slate-300 text-slate-700 hover:text-rose-700 hover:bg-rose-50 hover:border-rose-300 transition-all cursor-pointer"
                        title="Delete session"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                  </div>
                </div>
              );
            })}
          </div>
        )}

      </div>

      {reviewBooking && (
        <Modal
          isOpen={!!reviewBooking}
          onClose={() => setReviewBooking(null)}
          title={`Submit Feedback for ${reviewBooking.mentorName}`}
        >
          {reviewSuccess ? (
            <div className="text-center py-6 text-emerald-600 font-bold text-sm animate-pulse">
              Review submitted successfully! Thank you.
            </div>
          ) : (
            <ReviewForm
              mentorName={reviewBooking.mentorName}
              loading={reviewLoading}
              error={reviewError}
              onSubmit={handleReviewSubmit}
            />
          )}
        </Modal>
      )}

      <Footer />
    </div>
  );
};

export default Bookings;
