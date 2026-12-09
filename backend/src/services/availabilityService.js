const supabase = require('../config/supabase');
const { emitAvailabilityUpdate, emitBookingUpdate, emitPlatformActivity } = require('../utils/socketEmitter');
const { invalidateMentorsCache } = require('./mentorService');

const formatSlot = (s) => ({
  id: s.id,
  mentorId: s.mentor_id,
  date: s.date,
  startTime: s.start_time,
  endTime: s.end_time,
  status: s.status,
  subject: s.subject,
  createdAt: s.created_at || new Date().toISOString()
});

const getAvailableSlots = async (mentorId) => {
  let targetMentorId = mentorId;
  const { data: mentor } = await supabase
    .from('mentors')
    .select('id')
    .or(`id.eq.${mentorId},user_id.eq.${mentorId}`)
    .maybeSingle();

  if (mentor) {
    targetMentorId = mentor.id;
  }

  const { data, error } = await supabase
    .from('availability')
    .select('*')
    .eq('mentor_id', targetMentorId)
    .order('date', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch availability slots: ${error.message}`);
  }

  return (data || [])
    .map(formatSlot)
    .sort((a, b) => {
      const dateCmp = String(a.date).localeCompare(String(b.date));
      if (dateCmp !== 0) return dateCmp;
      const aMin = parseTimeToMinutes(a.startTime) ?? 0;
      const bMin = parseTimeToMinutes(b.startTime) ?? 0;
      return aMin - bMin;
    });
};

const parseTimeToMinutes = (timeStr) => {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const trimmed = timeStr.trim();

  // Handle "hh:mm AM/PM"
  const ampmMatch = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (ampmMatch) {
    let hours = parseInt(ampmMatch[1], 10);
    const minutes = parseInt(ampmMatch[2], 10);
    const period = ampmMatch[3].toUpperCase();
    if (hours < 1 || hours > 12 || minutes < 0 || minutes > 59) return null;
    if (period === 'AM' && hours === 12) hours = 0;
    if (period === 'PM' && hours !== 12) hours += 12;
    return hours * 60 + minutes;
  }

  // Handle 24-hour "HH:MM"
  const milMatch = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (milMatch) {
    const hours = parseInt(milMatch[1], 10);
    const minutes = parseInt(milMatch[2], 10);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
    return hours * 60 + minutes;
  }

  return null;
};

const createSlot = async (mentorId, slotData) => {
  const { date, startTime, endTime, subject } = slotData;

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date).trim())) {
    throw new Error('Please provide a valid date in YYYY-MM-DD format.');
  }

  const todayStr = new Date().toISOString().split('T')[0];
  if (date < todayStr) {
    throw new Error('Availability date cannot be in the past.');
  }

  const newStartMin = parseTimeToMinutes(startTime);
  const newEndMin = parseTimeToMinutes(endTime);
  if (newStartMin === null || newEndMin === null) {
    throw new Error('Please provide valid start and end times.');
  }
  if (newEndMin <= newStartMin) {
    throw new Error('End time must be after start time.');
  }

  // Overlap validation across all existing slots on the same mentor & date
  const { data: sameDaySlots } = await supabase
    .from('availability')
    .select('id, start_time, end_time')
    .eq('mentor_id', mentorId)
    .eq('date', date);

  const hasOverlap = (sameDaySlots || []).some(existing => {
    const exStart = parseTimeToMinutes(existing.start_time);
    const exEnd = parseTimeToMinutes(existing.end_time);
    if (exStart === null || exEnd === null) {
      return existing.start_time === startTime;
    }
    return exStart < newEndMin && exEnd > newStartMin;
  });

  if (hasOverlap) {
    throw new Error('This time range overlaps with an existing availability slot on the selected date.');
  }

  const suffix = Math.random().toString(36).slice(2, 6);
  const newSlot = {
    id: `slot_${Date.now()}_${suffix}`,
    mentor_id: mentorId,
    date,
    start_time: startTime,
    end_time: endTime,
    status: 'available',
    subject: subject || 'General Mentorship'
  };

  const { error } = await supabase
    .from('availability')
    .insert([newSlot]);

  if (error) {
    throw new Error(`Failed to create availability slot: ${error.message}`);
  }

  invalidateMentorsCache();
  const formatted = formatSlot(newSlot);
  emitAvailabilityUpdate('slot_created', { mentorId, slot: formatted });
  emitPlatformActivity('slot_created', `New ${formatted.subject} slot published for ${formatted.date} (${formatted.startTime})`, {
    mentorId,
    slotId: formatted.id
  });
  return formatted;
};

const deleteSlot = async (mentorId, slotId) => {
  // Check slot exists
  const { data: slot, error: fetchErr } = await supabase
    .from('availability')
    .select('*')
    .eq('id', slotId)
    .maybeSingle();

  if (fetchErr || !slot) {
    throw new Error('Availability slot not found.');
  }

  // Resolve target mentor ID (supports mentor profile ID and user_id)
  let targetMentorId = mentorId;
  const { data: mentor } = await supabase
    .from('mentors')
    .select('id, user_id')
    .or(`id.eq.${mentorId},user_id.eq.${mentorId}`)
    .maybeSingle();

  if (mentor) {
    targetMentorId = mentor.id;
  }

  if (slot.mentor_id !== targetMentorId) {
    throw new Error('Unauthorized. You do not own this slot.');
  }

  // If slot was booked, also remove any associated booking record
  if (slot.status === 'booked') {
    await supabase
      .from('bookings')
      .delete()
      .eq('mentor_id', targetMentorId)
      .eq('date', slot.date)
      .eq('start_time', slot.start_time);

    emitBookingUpdate('slot_deleted', { mentorId: targetMentorId, date: slot.date, startTime: slot.start_time });
  }

  const { error: deleteErr } = await supabase
    .from('availability')
    .delete()
    .eq('id', slotId);

  if (deleteErr) {
    throw new Error(`Failed to delete slot: ${deleteErr.message}`);
  }

  invalidateMentorsCache();
  emitAvailabilityUpdate('slot_deleted', { mentorId: targetMentorId, slotId });
  emitPlatformActivity('slot_deleted', `Availability slot on ${slot.date} (${slot.start_time}) was removed`, {
    mentorId: targetMentorId,
    slotId
  });

  return { success: true, message: 'Slot deleted successfully.' };
};

module.exports = {
  getAvailableSlots,
  createSlot,
  deleteSlot
};
