const supabase = require('../config/supabase');
const { emitUserUpdate, emitPlatformActivity } = require('../utils/socketEmitter');

const formatMentor = (m, openSlots = []) => {
  const u = m.users || {};
  return {
    id: m.id,
    userId: m.user_id,
    name: u.name || 'Mentor',
    email: u.email || '',
    rollNumber: u.roll_number || '',
    department: u.department || '',
    year: u.year || 1,
    avatar: u.avatar || '',
    bio: m.bio || '',
    subjects: m.subjects || [],
    expertise: m.expertise || [],
    rating: parseFloat(m.rating || 5.0),
    totalSessions: m.total_sessions || 0,
    openSlotsCount: openSlots.length,
    availableSlots: openSlots,
    createdAt: m.created_at
  };
};

let mentorsCache = null;
let slotsCache = null;
let mentorsCacheTime = 0;
const MENTORS_CACHE_TTL = 15000; // 15 seconds

const invalidateMentorsCache = () => {
  mentorsCache = null;
  slotsCache = null;
  mentorsCacheTime = 0;
};

const getMentors = async (filters = {}) => {
  const now = Date.now();
  let mentorsData;
  let openSlotsByMentor;

  // Use cached data if available and fresh, avoiding repetitive Supabase network round-trips
  if (mentorsCache && slotsCache && now - mentorsCacheTime < MENTORS_CACHE_TTL) {
    mentorsData = mentorsCache;
    openSlotsByMentor = slotsCache;
  } else {
    // Query mentors joined with users AND open availability slots in parallel
    const [mentorsResult, slotsResult] = await Promise.all([
      supabase
        .from('mentors')
        .select(`
          id,
          user_id,
          bio,
          subjects,
          expertise,
          rating,
          total_sessions,
          created_at,
          users:user_id (
            id,
            name,
            email,
            roll_number,
            department,
            year,
            avatar,
            status
          )
        `),
      supabase
        .from('availability')
        .select('id, mentor_id, date, start_time, end_time, status, subject')
        .eq('status', 'available')
        .order('date', { ascending: true })
        .order('start_time', { ascending: true })
    ]);

    if (mentorsResult.error) {
      throw new Error(`Failed to fetch mentors: ${mentorsResult.error.message}`);
    }

    mentorsData = mentorsResult.data || [];
    openSlotsByMentor = {};
    (slotsResult.data || []).forEach(s => {
      if (!openSlotsByMentor[s.mentor_id]) {
        openSlotsByMentor[s.mentor_id] = [];
      }
      openSlotsByMentor[s.mentor_id].push({
        id: s.id,
        mentorId: s.mentor_id,
        date: s.date,
        startTime: s.start_time,
        endTime: s.end_time,
        status: s.status,
        subject: s.subject
      });
    });

    mentorsCache = mentorsData;
    slotsCache = openSlotsByMentor;
    mentorsCacheTime = now;
  }

  let list = mentorsData
    .filter(m => m.users && m.users.status !== 'disabled')
    .map(m => formatMentor(m, openSlotsByMentor[m.id] || []));

  // Search filter (matches name, bio, or subjects)
  if (filters.search) {
    const q = filters.search.toLowerCase();
    list = list.filter(m =>
      m.name.toLowerCase().includes(q) ||
      m.bio.toLowerCase().includes(q) ||
      m.subjects.some(sub => sub.toLowerCase().includes(q))
    );
  }

  // Department filter
  if (filters.department) {
    list = list.filter(m => m.department === filters.department);
  }

  // Subject filter
  if (filters.subject) {
    const subQuery = filters.subject.toLowerCase();
    list = list.filter(m => m.subjects.some(sub => sub.toLowerCase() === subQuery));
  }

  // Minimum rating filter
  if (filters.minRating) {
    const min = parseFloat(filters.minRating);
    list = list.filter(m => m.rating >= min);
  }

  // Sorting
  if (filters.sortBy) {
    if (filters.sortBy === 'rating') {
      list.sort((a, b) => b.rating - a.rating);
    } else if (filters.sortBy === 'sessions') {
      list.sort((a, b) => b.totalSessions - a.totalSessions);
    }
  }

  return list;
};

const getMentorById = async (id) => {
  const { data: mentorData, error } = await supabase
    .from('mentors')
    .select(`
      id,
      user_id,
      bio,
      subjects,
      expertise,
      rating,
      total_sessions,
      created_at,
      users:user_id (
        id,
        name,
        email,
        roll_number,
        department,
        year,
        avatar,
        status
      )
    `)
    .eq('id', id)
    .maybeSingle();

  if (error || !mentorData) {
    throw new Error('Mentor profile not found.');
  }

  const mentor = formatMentor(mentorData);

  // Fetch reviews linked to this mentor (with student name)
  const { data: reviewsData } = await supabase
    .from('reviews')
    .select(`
      id,
      booking_id,
      student_id,
      mentor_id,
      rating,
      comment,
      created_at,
      student:student_id (name)
    `)
    .eq('mentor_id', id)
    .order('created_at', { ascending: false });

  // Fetch availability slots for this mentor
  const { data: slotsData } = await supabase
    .from('availability')
    .select('*')
    .eq('mentor_id', id)
    .order('date', { ascending: true });

  const formattedReviews = (reviewsData || []).map(r => ({
    id: r.id,
    bookingId: r.booking_id,
    studentId: r.student_id,
    studentName: r.student?.name || 'Junior Student',
    mentorId: r.mentor_id,
    rating: r.rating,
    comment: r.comment,
    createdAt: r.created_at
  }));

  const formattedSlots = (slotsData || []).map(s => ({
    id: s.id,
    mentorId: s.mentor_id,
    date: s.date,
    startTime: s.start_time,
    endTime: s.end_time,
    status: s.status,
    subject: s.subject,
    createdAt: s.created_at
  }));

  const openSlots = formattedSlots.filter(s => s.status === 'available');

  return {
    ...mentor,
    openSlotsCount: openSlots.length,
    availableSlots: openSlots,
    reviews: formattedReviews,
    availability: formattedSlots
  };
};

const updateMentorProfile = async (mentorId, updateData, requester = null) => {
  const { data: existingMentor, error: findErr } = await supabase
    .from('mentors')
    .select('id, user_id')
    .eq('id', mentorId)
    .maybeSingle();

  if (findErr || !existingMentor) {
    const err = new Error('Mentor profile not found.');
    err.statusCode = 404;
    throw err;
  }

  if (requester && requester.role !== 'admin' && existingMentor.user_id !== requester.id) {
    const err = new Error('Unauthorized. You can only update your own mentor profile.');
    err.statusCode = 403;
    throw err;
  }

  const mentorPayload = {};
  if (updateData.bio !== undefined) mentorPayload.bio = updateData.bio;
  if (updateData.subjects !== undefined) mentorPayload.subjects = updateData.subjects;
  if (updateData.expertise !== undefined) mentorPayload.expertise = updateData.expertise;
  mentorPayload.updated_at = new Date().toISOString();

  const { error } = await supabase
    .from('mentors')
    .update(mentorPayload)
    .eq('id', mentorId);

  if (error) {
    throw new Error(`Failed to update mentor profile: ${error.message}`);
  }

  // Also sync user-level fields (name, department, year) if provided
  const userPayload = {};
  if (updateData.name !== undefined && String(updateData.name).trim()) {
    userPayload.name = String(updateData.name).trim();
  }
  if (updateData.department !== undefined) userPayload.department = updateData.department;
  if (updateData.year !== undefined) userPayload.year = parseInt(updateData.year, 10) || 1;

  if (Object.keys(userPayload).length > 0) {
    userPayload.updated_at = new Date().toISOString();
    await supabase.from('users').update(userPayload).eq('id', existingMentor.user_id);
  }

  invalidateMentorsCache();

  const updated = await getMentorById(mentorId);
  emitUserUpdate('mentor_updated', { mentorId, mentor: updated });
  emitPlatformActivity('mentor_updated', `Mentor ${updated.name} updated their tutoring profile`, {
    mentorId,
    userId: existingMentor.user_id
  });

  return updated;
};

module.exports = {
  getMentors,
  getMentorById,
  updateMentorProfile,
  invalidateMentorsCache
};
