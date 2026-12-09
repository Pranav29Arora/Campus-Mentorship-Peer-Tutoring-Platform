let ioInstance = null;
const recentActivity = [];
const MAX_ACTIVITY_ITEMS = 40;

const initSocketEmitter = (io) => {
  ioInstance = io;
  console.log('[SocketEmitter] Socket.io emitter initialized.');
};

const emitPlatformActivity = (type, message, data = {}) => {
  const entry = {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type,
    message,
    ...data,
    timestamp: Date.now()
  };

  recentActivity.unshift(entry);
  if (recentActivity.length > MAX_ACTIVITY_ITEMS) {
    recentActivity.length = MAX_ACTIVITY_ITEMS;
  }

  if (ioInstance) {
    ioInstance.emit('platform_activity', entry);
  }
  return entry;
};

const getRecentPlatformActivity = () => [...recentActivity];

const emitBookingUpdate = (action, data = {}) => {
  if (ioInstance) {
    console.log(`[Socket] Broadcasting booking update (action: ${action})`);
    ioInstance.emit('booking_updated', {
      action,
      ...data,
      timestamp: Date.now()
    });
  }
};

const emitAvailabilityUpdate = (action, data = {}) => {
  if (ioInstance) {
    console.log(`[Socket] Broadcasting availability update (action: ${action})`);
    ioInstance.emit('availability_updated', {
      action,
      ...data,
      timestamp: Date.now()
    });
  }
};

const emitUserUpdate = (action, data = {}) => {
  if (ioInstance) {
    console.log(`[Socket] Broadcasting user update (action: ${action})`);
    ioInstance.emit('user_updated', {
      action,
      ...data,
      timestamp: Date.now()
    });
  }
};

const emitReviewUpdate = (action, data = {}) => {
  if (ioInstance) {
    console.log(`[Socket] Broadcasting review update (action: ${action})`);
    ioInstance.emit('review_updated', {
      action,
      ...data,
      timestamp: Date.now()
    });
  }
};

module.exports = {
  initSocketEmitter,
  emitPlatformActivity,
  getRecentPlatformActivity,
  emitBookingUpdate,
  emitAvailabilityUpdate,
  emitUserUpdate,
  emitReviewUpdate
};
