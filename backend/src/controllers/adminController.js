const supabase = require('../config/supabase');
const { invalidateMentorsCache } = require('../services/mentorService');
const {
  getRecentPlatformActivity,
  emitUserUpdate,
  emitAvailabilityUpdate,
  emitBookingUpdate,
  emitPlatformActivity
} = require('../utils/socketEmitter');

const getStatistics = async (req, res, next) => {
  try {
    const { data: users, error: userErr } = await supabase
      .from('users')
      .select('id, role, status');

    if (userErr) throw userErr;

    const totalStudents = users.filter(u => u.role === 'student').length;
    const activeUsers = users.filter(u => u.status === 'active').length;

    const { count: totalMentors, error: mentorErr } = await supabase
      .from('mentors')
      .select('*', { count: 'exact', head: true });

    if (mentorErr) throw mentorErr;

    const { data: bookings, error: bookingErr } = await supabase
      .from('bookings')
      .select('id, status, meeting_status, date, subject');

    if (bookingErr) throw bookingErr;

    const totalBookings = bookings.length;
    const completedSessions = bookings.filter(b => b.status === 'completed').length;
    const liveActiveRooms = bookings.filter(b => b.meeting_status === 'connected' || b.meeting_status === 'connecting').length;

    const { data: reviews, error: reviewErr } = await supabase
      .from('reviews')
      .select('rating');

    if (reviewErr) throw reviewErr;

    let avgRating = 5.0;
    if (reviews && reviews.length > 0) {
      const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
      avgRating = parseFloat((sum / reviews.length).toFixed(2));
    }

    const bookingsByDate = {};
    bookings.forEach(b => {
      bookingsByDate[b.date] = (bookingsByDate[b.date] || 0) + 1;
    });

    const sessionsOverTime = Object.keys(bookingsByDate).map(date => ({
      date,
      count: bookingsByDate[date]
    })).sort((a, b) => new Date(a.date) - new Date(b.date));

    const subjectCounts = {};
    bookings.forEach(b => {
      const sub = b.subject || 'General Mentorship';
      subjectCounts[sub] = (subjectCounts[sub] || 0) + 1;
    });

    const popularSubjects = Object.keys(subjectCounts).map(subject => ({
      subject,
      count: subjectCounts[subject]
    })).sort((a, b) => b.count - a.count).slice(0, 5);

    res.status(200).json({
      success: true,
      data: {
        summary: {
          totalStudents,
          totalMentors: totalMentors || 0,
          totalBookings,
          completedSessions,
          activeUsers,
          liveActiveRooms,
          avgRating
        },
        charts: {
          sessionsOverTime,
          popularSubjects
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to aggregate statistics.',
      error: error.message
    });
  }
};

const getActivity = async (req, res) => {
  res.status(200).json({
    success: true,
    data: getRecentPlatformActivity()
  });
};

const getUsers = async (req, res, next) => {
  try {
    const [{ data: users, error }, { data: mentors }] = await Promise.all([
      supabase
        .from('users')
        .select('id, name, email, roll_number, role, department, year, avatar, status, created_at')
        .order('created_at', { ascending: false }),
      supabase
        .from('mentors')
        .select('id, user_id, bio, subjects, expertise, rating, total_sessions')
    ]);

    if (error) throw error;

    const mentorByUserId = {};
    (mentors || []).forEach(m => {
      mentorByUserId[m.user_id] = m;
    });

    const formatted = (users || []).map(u => {
      const m = mentorByUserId[u.id];
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        rollNumber: u.roll_number,
        role: u.role,
        department: u.department,
        year: u.year,
        avatar: u.avatar,
        status: u.status,
        createdAt: u.created_at,
        mentorId: m?.id || null,
        bio: m?.bio || '',
        subjects: m?.subjects || [],
        rating: m ? parseFloat(m.rating || 5.0) : null,
        totalSessions: m?.total_sessions || 0
      };
    });

    res.status(200).json({
      success: true,
      data: formatted
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to fetch users.',
      error: error.message
    });
  }
};

const updateUserStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body; // 'active' | 'disabled'

    if (!status || !['active', 'disabled'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be either 'active' or 'disabled'."
      });
    }

    const { data: user, error: findErr } = await supabase
      .from('users')
      .select('id, name, role')
      .eq('id', id)
      .maybeSingle();

    if (findErr || !user) {
      return res.status(404).json({
        success: false,
        message: 'User account not found.'
      });
    }

    if (user.role === 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Administrator accounts cannot be disabled.'
      });
    }

    const { error: updateErr } = await supabase
      .from('users')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id);

    if (updateErr) throw updateErr;

    invalidateMentorsCache();
    emitUserUpdate('status_changed', { userId: id, status });
    emitPlatformActivity(
      'admin_user_status',
      `Admin ${status === 'disabled' ? 'suspended' : 'reactivated'} ${user.role} ${user.name}`,
      { userId: id, status }
    );

    res.status(200).json({
      success: true,
      message: `User status changed to ${status}.`,
      data: { id, status }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message || 'Failed to update user status.'
    });
  }
};

const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, rollNumber, department, year, role, bio, subjects } = req.body;

    const { data: existing, error: findErr } = await supabase
      .from('users')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (findErr || !existing) {
      return res.status(404).json({ success: false, message: 'User account not found.' });
    }

    if (existing.role === 'admin' && role && role !== 'admin') {
      return res.status(400).json({ success: false, message: 'Cannot downgrade an administrator account.' });
    }

    const userPayload = { updated_at: new Date().toISOString() };
    if (name !== undefined && String(name).trim()) userPayload.name = String(name).trim();
    if (rollNumber !== undefined && String(rollNumber).trim()) {
      userPayload.roll_number = String(rollNumber).trim().toUpperCase();
    }
    if (department !== undefined) userPayload.department = department;
    if (year !== undefined) userPayload.year = parseInt(year, 10) || 1;
    if (role !== undefined && existing.role !== 'admin' && ['student', 'mentor'].includes(role)) {
      userPayload.role = role;
    }

    const { data: updatedUser, error: updErr } = await supabase
      .from('users')
      .update(userPayload)
      .eq('id', id)
      .select('id, name, email, roll_number, role, department, year, avatar, status, created_at, updated_at')
      .single();

    if (updErr) {
      throw new Error(`Failed to update user: ${updErr.message}`);
    }

    // Sync or provision mentor profile if user is (or became) a mentor; clean up if demoted to student
    const effectiveRole = updatedUser.role;
    if (effectiveRole === 'mentor') {
      const { data: existingMentor } = await supabase
        .from('mentors')
        .select('id')
        .eq('user_id', id)
        .maybeSingle();

      if (existingMentor) {
        const mentorUpdates = { updated_at: new Date().toISOString() };
        if (bio !== undefined) mentorUpdates.bio = bio;
        if (Array.isArray(subjects)) mentorUpdates.subjects = subjects;
        await supabase.from('mentors').update(mentorUpdates).eq('id', existingMentor.id);
      } else {
        const suffix = Math.random().toString(36).slice(2, 6);
        await supabase.from('mentors').insert([{
          id: `mentor_${Date.now()}_${suffix}`,
          user_id: id,
          bio: bio || 'Senior student mentor ready to help peers.',
          subjects: Array.isArray(subjects) ? subjects : [],
          expertise: ['Tutoring', 'Academic Mentoring'],
          rating: 5.0,
          total_sessions: 0
        }]);
      }
    } else if (existing.role === 'mentor') {
      await supabase.from('mentors').delete().eq('user_id', id);
    }

    invalidateMentorsCache();
    emitUserUpdate('admin_updated', { userId: id });
    emitPlatformActivity('admin_user_updated', `Admin updated profile for ${updatedUser.name} (${updatedUser.role})`, {
      userId: id
    });

    res.status(200).json({
      success: true,
      message: 'User updated successfully.',
      data: updatedUser
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message || 'Failed to update user.'
    });
  }
};

const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user.id === id) {
      return res.status(400).json({ success: false, message: 'You cannot delete your own account.' });
    }

    const { data: target, error: findErr } = await supabase
      .from('users')
      .select('id, name, role')
      .eq('id', id)
      .maybeSingle();

    if (findErr || !target) {
      return res.status(404).json({ success: false, message: 'User account not found.' });
    }

    if (target.role === 'admin') {
      return res.status(400).json({ success: false, message: 'Administrator accounts cannot be deleted.' });
    }

    // Free any booked slots if this student had upcoming sessions
    const { data: studentBookings } = await supabase
      .from('bookings')
      .select('id, mentor_id, date, start_time, status')
      .eq('student_id', id)
      .eq('status', 'upcoming');

    for (const b of (studentBookings || [])) {
      await supabase
        .from('availability')
        .update({ status: 'available' })
        .eq('mentor_id', b.mentor_id)
        .eq('date', b.date)
        .eq('start_time', b.start_time);
    }

    const { data: deletedRows, error: delErr } = await supabase
      .from('users')
      .delete()
      .eq('id', id)
      .select('id');

    if (delErr) {
      throw new Error(`Failed to delete user: ${delErr.message}`);
    }

    // Fallback if RLS on public.users blocks hard DELETE: mark disabled so account cannot log in
    let softDisabled = false;
    if (!deletedRows || deletedRows.length === 0) {
      await supabase
        .from('users')
        .update({ status: 'disabled', updated_at: new Date().toISOString() })
        .eq('id', id);
      softDisabled = true;
    }

    invalidateMentorsCache();
    emitUserUpdate('deleted', { userId: id });
    emitBookingUpdate('user_deleted', { userId: id });
    emitAvailabilityUpdate('user_deleted', { userId: id });
    emitPlatformActivity(
      'admin_user_deleted',
      `Admin ${softDisabled ? 'suspended' : 'deleted'} ${target.role} ${target.name}`,
      { userId: id }
    );

    res.status(200).json({
      success: true,
      message: softDisabled
        ? `${target.name} was suspended (disable RLS in Supabase to allow hard row deletion).`
        : `${target.name} removed successfully.`
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message || 'Failed to delete user.'
    });
  }
};

const getAllAvailability = async (req, res) => {
  try {
    const { data: slots, error } = await supabase
      .from('availability')
      .select(`
        id,
        mentor_id,
        date,
        start_time,
        end_time,
        status,
        subject,
        created_at,
        mentor:mentor_id (
          id,
          user_id,
          users:user_id (
            name,
            email,
            department
          )
        )
      `)
      .order('date', { ascending: true })
      .order('start_time', { ascending: true });

    if (error) throw error;

    const formatted = (slots || []).map(s => ({
      id: s.id,
      mentorId: s.mentor_id,
      mentorName: s.mentor?.users?.name || 'Mentor',
      mentorDepartment: s.mentor?.users?.department || '',
      date: s.date,
      startTime: s.start_time,
      endTime: s.end_time,
      status: s.status,
      subject: s.subject,
      createdAt: s.created_at
    }));

    res.status(200).json({
      success: true,
      data: formatted
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to fetch availability slots.',
      error: error.message
    });
  }
};

const deleteAvailabilitySlot = async (req, res) => {
  try {
    const { id } = req.params;
    const { data: slot, error: findErr } = await supabase
      .from('availability')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (findErr || !slot) {
      return res.status(404).json({ success: false, message: 'Availability slot not found.' });
    }

    if (slot.status === 'booked') {
      await supabase
        .from('bookings')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('mentor_id', slot.mentor_id)
        .eq('date', slot.date)
        .eq('start_time', slot.start_time)
        .eq('status', 'upcoming');
      emitBookingUpdate('slot_deleted', { mentorId: slot.mentor_id, date: slot.date, startTime: slot.start_time });
    }

    const { error: delErr } = await supabase.from('availability').delete().eq('id', id);
    if (delErr) throw delErr;

    invalidateMentorsCache();
    emitAvailabilityUpdate('slot_deleted', { mentorId: slot.mentor_id, slotId: id });
    emitPlatformActivity('admin_slot_deleted', `Admin removed availability slot (${slot.date} ${slot.start_time})`, {
      slotId: id,
      mentorId: slot.mentor_id
    });

    res.status(200).json({
      success: true,
      message: 'Availability slot removed by admin.'
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message || 'Failed to delete availability slot.'
    });
  }
};

module.exports = {
  getStatistics,
  getActivity,
  getUsers,
  updateUserStatus,
  updateUser,
  deleteUser,
  getAllAvailability,
  deleteAvailabilitySlot
};
