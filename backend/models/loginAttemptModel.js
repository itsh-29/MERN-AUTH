import mongoose from 'mongoose';

const loginAttemptSchema = mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
    },
    ipAddress: {
      type: String,
      required: true,
    },
    userAgent: {
      type: String,
      required: true,
    },
    success: {
      type: Boolean,
      required: true,
    },
    failureReason: {
      type: String,
      enum: ['invalid_password', 'user_not_found', 'account_locked', 'rate_limited'],
      required: function() {
        return !this.success;
      }
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: function() {
        return this.success;
      }
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Index for efficient querying by IP and email
loginAttemptSchema.index({ ipAddress: 1, email: 1, timestamp: -1 });
loginAttemptSchema.index({ email: 1, timestamp: -1 });

// Static method to get recent failed attempts for an IP
loginAttemptSchema.statics.getRecentFailedAttempts = function(ipAddress, minutes = 15) {
  const cutoffTime = new Date(Date.now() - minutes * 60 * 1000);
  return this.find({
    ipAddress,
    success: false,
    timestamp: { $gte: cutoffTime }
  }).sort({ timestamp: -1 });
};

// Static method to get recent failed attempts for an email
loginAttemptSchema.statics.getRecentFailedAttemptsByEmail = function(email, minutes = 15) {
  const cutoffTime = new Date(Date.now() - minutes * 60 * 1000);
  return this.find({
    email,
    success: false,
    timestamp: { $gte: cutoffTime }
  }).sort({ timestamp: -1 });
};

// Static method to get all attempts for an IP in the last 24 hours
loginAttemptSchema.statics.getDailyAttemptsByIP = function(ipAddress) {
  const cutoffTime = new Date(Date.now() - 24 * 60 * 60 * 1000);
  return this.find({
    ipAddress,
    timestamp: { $gte: cutoffTime }
  }).sort({ timestamp: -1 });
};

const LoginAttempt = mongoose.model('LoginAttempt', loginAttemptSchema);

export default LoginAttempt;
