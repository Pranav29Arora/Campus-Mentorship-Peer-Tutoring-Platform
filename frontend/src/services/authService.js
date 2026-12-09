import apiClient from './apiClient';
import { storage } from '../utils/storage';

const USE_MOCK = import.meta.env.VITE_USE_MOCK_DATA === 'true';

export const authService = {
  login: async (email, password) => {
    const cleanEmail = (email || '').trim().toLowerCase();

    if (USE_MOCK) {
      // Simulate API lag
      await new Promise(resolve => setTimeout(resolve, 500));

      const users = storage.getUsers();
      const user = users.find(u => (u.email || '').trim().toLowerCase() === cleanEmail);

      if (!user) {
        throw new Error('Invalid email or password.');
      }

      if (user.status === 'disabled') {
        throw new Error('Your account has been suspended by the administrator.');
      }

      // Check passwords: user's registered password, demo accounts, or mock fallback
      const isValid = (user.password && user.password === password) ||
                      (cleanEmail === 'student@campusconnect.com' && password === 'student123') ||
                      (cleanEmail === 'mentor@campusconnect.com' && password === 'mentor123') ||
                      (cleanEmail === 'admin@campusconnect.com' && password === 'admin123') ||
                      (!user.password && password === 'password123');

      if (!isValid) {
        throw new Error('Invalid email or password.');
      }

      // Find linked mentorId if the role is mentor
      let mentorId = null;
      if (user.role === 'mentor') {
        const mentors = storage.getMentors();
        const mentorProfile = mentors.find(m => m.userId === user.id);
        if (mentorProfile) mentorId = mentorProfile.id;
      }

      const token = `mock-token-${user.role}`;
      const { password: _removed, ...safeUser } = user;
      const authData = { ...safeUser, mentorId };

      storage.setCurrentUser(authData);
      storage.setToken(token);

      return { user: authData, token };
    } else {
      // Call Express REST endpoint
      const response = await apiClient.post('/auth/login', { email: cleanEmail, password });
      if (response.data && response.data.success) {
        const { user, token } = response.data.data;
        storage.setCurrentUser(user);
        storage.setToken(token);
        return { user, token };
      }
      throw new Error(response.data?.message || 'Login failed.');
    }
  },

  register: async (userData) => {
    const cleanEmail = (userData.email || '').trim().toLowerCase();
    const cleanName = (userData.name || '').trim();
    const cleanRoll = (userData.rollNumber || '').trim().toUpperCase();

    if (!cleanRoll) {
      throw new Error('University Roll Number is mandatory to register.');
    }

    if (USE_MOCK) {
      await new Promise(resolve => setTimeout(resolve, 500));
      const users = storage.getUsers();

      const exists = users.some(u => (u.email || '').trim().toLowerCase() === cleanEmail);
      if (exists) {
        throw new Error('An account with this email address already exists.');
      }

      const rollExists = users.some(u => u.rollNumber && u.rollNumber.trim().toLowerCase() === cleanRoll.toLowerCase());
      if (rollExists) {
        throw new Error('An account with this University Roll Number already exists.');
      }

      const newUserId = `user_${Date.now()}`;
      const newUser = {
        id: newUserId,
        name: cleanName,
        email: cleanEmail,
        rollNumber: cleanRoll,
        password: userData.password,
        role: userData.role,
        department: userData.department,
        year: parseInt(userData.year) || 1,
        avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanName)}`,
        status: 'active',
        createdAt: new Date().toISOString()
      };

      // Add to users
      users.push(newUser);
      storage.setUsers(users);

      let mentorId = null;
      // If mentor, provision mentor profile
      if (userData.role === 'mentor') {
        const mentors = storage.getMentors();
        mentorId = `mentor_${Date.now()}`;
        const newMentor = {
          id: mentorId,
          userId: newUserId,
          name: newUser.name,
          email: newUser.email,
          rollNumber: newUser.rollNumber,
          department: newUser.department,
          year: newUser.year,
          avatar: newUser.avatar,
          bio: userData.bio || 'Experienced student ready to help peers.',
          subjects: userData.subjects || [],
          expertise: userData.expertise || [],
          rating: 5.0,
          totalSessions: 0
        };
        mentors.push(newMentor);
        storage.setMentors(mentors);
      }

      const token = `mock-token-${newUser.role}`;
      const { password: _removed, ...safeUser } = newUser;
      const authData = { ...safeUser, mentorId };

      storage.setCurrentUser(authData);
      storage.setToken(token);

      return { user: authData, token };
    } else {
      const response = await apiClient.post('/auth/register', {
        ...userData,
        name: cleanName,
        email: cleanEmail,
        rollNumber: cleanRoll
      });
      if (response.data && response.data.success) {
        const { user, token } = response.data.data;
        storage.setCurrentUser(user);
        storage.setToken(token);
        return { user, token };
      }
      throw new Error(response.data?.message || 'Registration failed.');
    }
  },

  logout: async () => {
    storage.clearAuth();
    return true;
  },

  updateProfile: async (updateData) => {
    if (USE_MOCK) {
      const current = storage.getCurrentUser();
      if (!current) throw new Error('Not authenticated.');
      const users = storage.getUsers();
      const idx = users.findIndex(u => u.id === current.id);
      if (idx !== -1) {
        users[idx] = { ...users[idx], ...updateData };
        storage.setUsers(users);
      }
      const updated = { ...current, ...updateData };
      storage.setCurrentUser(updated);
      return updated;
    } else {
      const response = await apiClient.put('/auth/profile', updateData);
      if (response.data && response.data.success) {
        const updated = response.data.data;
        storage.setCurrentUser(updated);
        return updated;
      }
      throw new Error(response.data?.message || 'Failed to update profile.');
    }
  },

  getCurrentUser: () => {
    return storage.getCurrentUser();
  }
};
