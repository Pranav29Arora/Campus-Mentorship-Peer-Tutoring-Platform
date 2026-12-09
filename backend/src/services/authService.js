const supabase = require('../config/supabase');
const dbStore = require('./dbStore');
const jwtUtil = require('../utils/jwt');
const pwdUtil = require('../utils/password');
const { invalidateMentorsCache } = require('./mentorService');
const { emitUserUpdate, emitPlatformActivity } = require('../utils/socketEmitter');

const DEMO_PASSWORDS = {
  'student@campusconnect.com': 'student123',
  'mentor@campusconnect.com': 'mentor123',
  'admin@campusconnect.com': 'admin123'
};

const DEMO_PROFILES = {
  'student@campusconnect.com': {
    id: 'student_demo',
    name: 'Arjun Mehta',
    roll_number: '22BCSE101',
    role: 'student',
    department: 'Computer Science',
    year: 2,
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150'
  },
  'mentor@campusconnect.com': {
    id: 'mentor_demo',
    name: 'Rahul Sharma',
    roll_number: '20BCSE014',
    role: 'mentor',
    department: 'Computer Science',
    year: 4,
    avatar: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150',
    mentorProfile: {
      id: 'mentor001',
      bio: 'Helping junior students master Data Structures, C++, and Web Development through hands-on practice.',
      subjects: ['JavaScript', 'React', 'Data Structures', 'C++'],
      expertise: ['Frontend Development', 'Algorithms', 'Interview Preparation'],
      rating: 4.80,
      total_sessions: 124
    }
  },
  'admin@campusconnect.com': {
    id: 'admin_demo',
    name: 'Prof. S. R. Iyer',
    roll_number: 'ADMIN-FAC-01',
    role: 'admin',
    department: 'Administration',
    year: 0,
    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150'
  }
};

/**
 * Self-heals missing official demo accounts in Supabase when signing in via
 * the Login page's one-click demo buttons, so demo logins never 401 on a fresh/cleared DB.
 */
const ensureDemoUserInSupabase = async (cleanEmail, rawPassword) => {
  const demoTemplate = DEMO_PROFILES[cleanEmail];
  if (!demoTemplate || DEMO_PASSWORDS[cleanEmail] !== rawPassword) {
    return null;
  }

  const passwordHash = await pwdUtil.hashPassword(rawPassword);

  // Pick a non-colliding roll_number if the default demo roll number is already used
  let rollNumber = demoTemplate.roll_number;
  const { data: rollTaken } = await supabase
    .from('users')
    .select('id')
    .ilike('roll_number', rollNumber)
    .maybeSingle();

  if (rollTaken) {
    rollNumber = `${demoTemplate.roll_number}_${Date.now().toString().slice(-4)}`;
  }

  const { data: existingId } = await supabase
    .from('users')
    .select('id')
    .eq('id', demoTemplate.id)
    .maybeSingle();

  const userId = existingId ? `${demoTemplate.id}_${Date.now()}` : demoTemplate.id;

  const newUserRow = {
    id: userId,
    name: demoTemplate.name,
    email: cleanEmail,
    roll_number: rollNumber,
    password_hash: passwordHash,
    role: demoTemplate.role,
    department: demoTemplate.department,
    year: demoTemplate.year,
    avatar: demoTemplate.avatar,
    status: 'active'
  };

  const { error: insertErr } = await supabase.from('users').insert([newUserRow]);
  if (insertErr) {
    console.warn(`[AuthService] Could not auto-provision demo user ${cleanEmail}:`, insertErr.message);
    return null;
  }

  if (demoTemplate.role === 'mentor' && demoTemplate.mentorProfile) {
    const mp = demoTemplate.mentorProfile;
    const { data: existingMentorId } = await supabase
      .from('mentors')
      .select('id')
      .eq('id', mp.id)
      .maybeSingle();

    const mentorId = existingMentorId ? `mentor_${Date.now()}` : mp.id;
    const { error: mentorErr } = await supabase.from('mentors').insert([{
      id: mentorId,
      user_id: userId,
      bio: mp.bio,
      subjects: mp.subjects,
      expertise: mp.expertise,
      rating: mp.rating,
      total_sessions: mp.total_sessions
    }]);

    if (!mentorErr) {
      // Provision one upcoming open slot so demo students can immediately test booking
      const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
      await supabase.from('availability').insert([{
        id: `slot_demo_${Date.now()}`,
        mentor_id: mentorId,
        date: tomorrow,
        start_time: '10:00 AM',
        end_time: '11:00 AM',
        status: 'available',
        subject: 'Data Structures'
      }]);
      invalidateMentorsCache();
    }
  }

  emitUserUpdate('registered', { user: mapUserToResponse(newUserRow, null) });
  return newUserRow;
};

const isSupabaseNetworkError = (error) => {
  const msg = String(error?.message || error || '').toLowerCase();
  return (
    msg.includes('fetch failed') ||
    msg.includes('enotfound') ||
    msg.includes('econnrefused') ||
    msg.includes('etimedout') ||
    msg.includes('network')
  );
};

const createAuthError = (message, statusCode = 400) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const mapUserToResponse = (user, mentorId = null) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  rollNumber: user.roll_number || user.rollNumber,
  role: user.role,
  department: user.department,
  year: user.year,
  avatar: user.avatar,
  mentorId
});

const verifyUserPassword = async (cleanEmail, password, passwordHash) => {
  if (DEMO_PASSWORDS[cleanEmail] && DEMO_PASSWORDS[cleanEmail] === password) {
    return true;
  }
  if (!passwordHash) return false;
  return pwdUtil.comparePassword(password, passwordHash);
};

const loginWithStore = async (cleanEmail, password) => {
  const user = dbStore.users.find(u => (u.email || '').trim().toLowerCase() === cleanEmail);
  if (!user) {
    throw createAuthError('Invalid email address or password.', 401);
  }
  if (user.status === 'disabled') {
    throw createAuthError('Your account has been suspended by the administrator.', 403);
  }

  const isMatch = await verifyUserPassword(cleanEmail, password, user.passwordHash);
  if (!isMatch) {
    throw createAuthError('Invalid email address or password.', 401);
  }

  let mentorId = null;
  if (user.role === 'mentor') {
    const mentorData = dbStore.mentors.find(m => m.userId === user.id);
    if (mentorData) mentorId = mentorData.id;
  }

  const token = jwtUtil.generateToken({ id: user.id, email: user.email, role: user.role });
  return {
    token,
    user: mapUserToResponse(user, mentorId)
  };
};

const registerWithStore = async (userData, cleanEmail, cleanRoll, passwordHash) => {
  const emailExists = dbStore.users.some(u => (u.email || '').trim().toLowerCase() === cleanEmail);
  if (emailExists) {
    throw createAuthError('An account with this email address already exists.', 409);
  }

  const rollExists = dbStore.users.some(u => (u.rollNumber || '').trim().toUpperCase() === cleanRoll);
  if (rollExists) {
    throw createAuthError('An account with this University Roll Number already exists.', 409);
  }

  const suffix = Math.random().toString(36).slice(2, 7);
  const newUserId = `user_${Date.now()}_${suffix}`;
  const cleanName = userData.name.trim();
  const newUser = {
    id: newUserId,
    name: cleanName,
    email: cleanEmail,
    rollNumber: cleanRoll,
    passwordHash,
    role: userData.role,
    department: userData.department || 'General',
    year: parseInt(userData.year, 10) || 1,
    avatar: userData.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanName)}`,
    status: 'active',
    createdAt: new Date().toISOString()
  };

  dbStore.users.push(newUser);

  let mentorId = null;
  if (userData.role === 'mentor') {
    mentorId = `mentor_${Date.now()}_${suffix}`;
    dbStore.mentors.push({
      id: mentorId,
      userId: newUserId,
      name: cleanName,
      email: cleanEmail,
      rollNumber: cleanRoll,
      department: newUser.department,
      year: newUser.year,
      avatar: newUser.avatar,
      bio: userData.bio || 'Experienced student ready to help peers.',
      subjects: userData.subjects || [],
      expertise: userData.expertise || [],
      rating: 5.0,
      totalSessions: 0
    });
  }

  const token = jwtUtil.generateToken({ id: newUserId, email: cleanEmail, role: userData.role });
  return {
    token,
    user: mapUserToResponse(newUser, mentorId)
  };
};

const login = async ({ email, password }) => {
  const cleanEmail = (email || '').trim().toLowerCase();

  // Query user from Supabase PostgreSQL
  const { data: users, error } = await supabase
    .from('users')
    .select('*')
    .ilike('email', cleanEmail);

  if (error) {
    if (isSupabaseNetworkError(error)) {
      console.warn('[AuthService] Supabase unreachable, falling back to in-memory store for login.');
      return loginWithStore(cleanEmail, password);
    }
    throw createAuthError(`Database error: ${error.message}`, 500);
  }

  let user = users && users[0];
  if (!user) {
    user = await ensureDemoUserInSupabase(cleanEmail, password);
  }
  if (!user) {
    throw createAuthError('Invalid email address or password.', 401);
  }

  if (user.status === 'disabled') {
    throw createAuthError('Your account has been suspended by the administrator.', 403);
  }

  const isMatch = await verifyUserPassword(cleanEmail, password, user.password_hash);
  if (!isMatch) {
    throw createAuthError('Invalid email address or password.', 401);
  }

  // Update last sign in time in Supabase auth.users
  try {
    await supabase.rpc('record_user_login', { user_email: user.email });
  } catch (err) {
    console.warn('Failed to record login timestamp:', err.message);
  }

  // Get linked mentor record if applicable
  let mentorId = null;
  if (user.role === 'mentor') {
    const { data: mentorData } = await supabase
      .from('mentors')
      .select('id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (mentorData) {
      mentorId = mentorData.id;
    } else {
      const mp = DEMO_PROFILES[cleanEmail]?.mentorProfile;
      const newMentorId = `mentor_${Date.now()}`;
      const { error: repairErr } = await supabase.from('mentors').insert([{
        id: newMentorId,
        user_id: user.id,
        bio: mp?.bio || 'Experienced student ready to help peers.',
        subjects: mp?.subjects || [],
        expertise: mp?.expertise || ['Tutoring', 'Academic Mentoring'],
        rating: mp?.rating ?? 5.0,
        total_sessions: mp?.total_sessions ?? 0
      }]);
      if (!repairErr) {
        mentorId = newMentorId;
        invalidateMentorsCache();
      }
    }
  }

  const token = jwtUtil.generateToken({ id: user.id, email: user.email, role: user.role });

  return {
    token,
    user: mapUserToResponse(user, mentorId)
  };
};

const register = async (userData) => {
  if (!userData.rollNumber || !userData.rollNumber.trim()) {
    throw createAuthError('University Roll Number is mandatory to register.', 400);
  }

  const cleanEmail = userData.email.trim().toLowerCase();
  const cleanRoll = userData.rollNumber.trim().toUpperCase();
  const cleanName = userData.name.trim();
  const passwordHash = await pwdUtil.hashPassword(userData.password);

  // Check existing email
  const { data: existingEmail, error: emailCheckErr } = await supabase
    .from('users')
    .select('id')
    .ilike('email', cleanEmail)
    .maybeSingle();

  if (emailCheckErr) {
    if (isSupabaseNetworkError(emailCheckErr)) {
      console.warn('[AuthService] Supabase unreachable, falling back to in-memory store for registration.');
      return registerWithStore(userData, cleanEmail, cleanRoll, passwordHash);
    }
    throw createAuthError(`Database error: ${emailCheckErr.message}`, 500);
  }

  if (existingEmail) {
    throw createAuthError('An account with this email address already exists.', 409);
  }

  // Check existing roll number
  const { data: existingRoll, error: rollCheckErr } = await supabase
    .from('users')
    .select('id')
    .ilike('roll_number', cleanRoll)
    .maybeSingle();

  if (rollCheckErr) {
    throw createAuthError(`Database error: ${rollCheckErr.message}`, 500);
  }

  if (existingRoll) {
    throw createAuthError('An account with this University Roll Number already exists.', 409);
  }

  const suffix = Math.random().toString(36).slice(2, 7);
  const newUserId = `user_${Date.now()}_${suffix}`;

  const newUserRow = {
    id: newUserId,
    name: cleanName,
    email: cleanEmail,
    roll_number: cleanRoll,
    password_hash: passwordHash,
    role: userData.role,
    department: userData.department || 'General',
    year: parseInt(userData.year, 10) || 1,
    avatar: userData.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanName)}`,
    status: 'active'
  };

  const { error: insertError } = await supabase
    .from('users')
    .insert([newUserRow]);

  if (insertError) {
    if (isSupabaseNetworkError(insertError)) {
      return registerWithStore(userData, cleanEmail, cleanRoll, passwordHash);
    }
    throw createAuthError(`Failed to create account: ${insertError.message}`, 400);
  }

  let mentorId = null;
  // If registered as mentor, insert mentor profile (roll back user on failure)
  if (userData.role === 'mentor') {
    mentorId = `mentor_${Date.now()}_${suffix}`;
    const newMentorRow = {
      id: mentorId,
      user_id: newUserId,
      bio: userData.bio || 'Experienced student ready to help peers.',
      subjects: userData.subjects || [],
      expertise: userData.expertise || [],
      rating: 5.00,
      total_sessions: 0
    };

    const { error: mentorInsertErr } = await supabase
      .from('mentors')
      .insert([newMentorRow]);

    if (mentorInsertErr) {
      await supabase.from('users').delete().eq('id', newUserId);
      throw createAuthError(`Failed to create mentor profile: ${mentorInsertErr.message}`, 400);
    }

    invalidateMentorsCache();
  }

  const token = jwtUtil.generateToken({ id: newUserId, email: cleanEmail, role: userData.role });
  const mappedUser = mapUserToResponse(newUserRow, mentorId);

  emitUserUpdate('registered', { user: mappedUser });
  emitPlatformActivity(
    'user_registered',
    `${cleanName} registered as a ${userData.role}`,
    { userId: newUserId, role: userData.role }
  );

  return {
    token,
    user: mappedUser
  };
};

const updateProfile = async (userId, updateData) => {
  const payload = {};
  if (updateData.name !== undefined && String(updateData.name).trim()) {
    payload.name = String(updateData.name).trim();
  }
  if (updateData.department !== undefined) payload.department = updateData.department;
  if (updateData.year !== undefined) payload.year = parseInt(updateData.year, 10) || 1;
  payload.updated_at = new Date().toISOString();

  const { data: updatedUser, error } = await supabase
    .from('users')
    .update(payload)
    .eq('id', userId)
    .select('*')
    .maybeSingle();

  if (error) {
    if (isSupabaseNetworkError(error)) {
      const idx = dbStore.users.findIndex(u => u.id === userId);
      if (idx === -1) throw createAuthError('User not found.', 404);
      dbStore.users[idx] = { ...dbStore.users[idx], ...payload };
      const mentor = dbStore.mentors.find(m => m.userId === userId);
      return mapUserToResponse(dbStore.users[idx], mentor?.id || null);
    }
    throw createAuthError(`Failed to update profile: ${error.message}`, 400);
  }

  if (!updatedUser) {
    throw createAuthError('User not found.', 404);
  }

  let mentorId = null;
  if (updatedUser.role === 'mentor') {
    const { data: mentor } = await supabase
      .from('mentors')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();
    mentorId = mentor?.id || null;
    invalidateMentorsCache();
  }

  const mapped = mapUserToResponse(updatedUser, mentorId);
  emitUserUpdate('profile_updated', { user: mapped });
  emitPlatformActivity('profile_updated', `${mapped.name} updated their ${mapped.role} profile`, {
    userId: mapped.id,
    role: mapped.role
  });

  return mapped;
};

module.exports = {
  login,
  register,
  updateProfile
};
