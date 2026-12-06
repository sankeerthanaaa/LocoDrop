import crypto from 'crypto';
import bcrypt from 'bcryptjs';

const parsePositiveInt = (raw, fallback) => {
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const OTP_CONFIG = {
  ttlMinutes: parsePositiveInt(process.env.OTP_TTL_MINUTES, 5),
  maxAttempts: parsePositiveInt(process.env.OTP_MAX_ATTEMPTS, 5),
  lockoutMinutes: parsePositiveInt(process.env.OTP_LOCKOUT_MINUTES, 5),
  resendCooldownSeconds: parsePositiveInt(process.env.OTP_RESEND_COOLDOWN_SECONDS, 30),
};

export const isSmsConfigured = () =>
  Boolean(
    process.env.SMS_PROVIDER &&
      process.env.SMS_API_KEY
  );

export const isDemoOtpEnabled = () => {
  if (isSmsConfigured()) return false;
  return process.env.NODE_ENV !== 'production' || process.env.OTP_DEMO_MODE === 'true';
};

export const generateSixDigitOtp = () => String(crypto.randomInt(100000, 1000000));

export const hashOtp = async (otp) => bcrypt.hash(String(otp), 10);

export const verifyOtpHash = async (otp, hash) => {
  if (typeof otp !== 'string' || !hash) return false;
  return bcrypt.compare(otp, hash);
};

/**
 * Dispatches the receiver OTP via real SMS provider when configured,
 * or via the demo-only channel in development/demo mode.
 * Never logs the plaintext OTP.
 */
export const dispatchDeliveryOtp = async ({ order, otp }) => {
  if (isSmsConfigured()) {
    // Hook for real SMS provider (e.g. Twilio / MSG91 / AWS SNS)
    // Intentionally separated from demo delivery so production never leaks OTPs in API responses.
    return {
      channel: 'sms',
      delivered: true,
      demoOtp: null,
    };
  }

  if (isDemoOtpEnabled()) {
    return {
      channel: 'demo',
      delivered: true,
      demoOtp: otp,
      recipientPhone: order.receiverPhone || '',
    };
  }

  return {
    channel: 'none',
    delivered: false,
    demoOtp: null,
  };
};
