import { formatDateTime, formatPrice, statusLabel } from '../../utils/formatters';

const EVENT_TITLES = {
  order_posted: 'Order Created',
  order_escalated: 'Ghost Order Escalation',
  order_auto_cancelled: 'Auto-Cancelled (Timeout)',
  order_accepted: 'Agent Accepted',
  order_picked_up: 'Parcel Picked Up',
  otp_generated: 'Delivery OTP Generated',
  otp_verified: 'Receiver OTP Verified',
  order_cancelled: 'Order Cancelled',
  admin_override: 'Admin Status Override',
};

const getEventColor = (entry) => {
  if (entry.eventType === 'order_auto_cancelled' || entry.status === 'cancelled') return 'var(--red)';
  if (entry.eventType === 'order_escalated') return 'var(--amber)';
  if (entry.eventType === 'otp_verified' || entry.status === 'delivered') return 'var(--green)';
  if (entry.eventType === 'otp_generated') return 'var(--brand)';
  return 'var(--brand)';
};

const OrderTimeline = ({ statusHistory = [] }) => {
  if (!Array.isArray(statusHistory) || statusHistory.length === 0) {
    return (
      <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
        No timeline events recorded yet.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {statusHistory.map((entry, idx) => {
        const dotColor = getEventColor(entry);
        const title =
          EVENT_TITLES[entry.eventType] ||
          statusLabel[entry.status] ||
          entry.status;
        const meta = entry.meta || {};
        const hasEscalationMeta = entry.eventType === 'order_escalated' && meta.stage;

        return (
          <div
            key={`${entry.timestamp || idx}-${entry.eventType || entry.status}-${idx}`}
            style={{
              display: 'flex',
              gap: 10,
              alignItems: 'flex-start',
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              padding: '9px 11px',
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: dotColor,
                marginTop: 5,
                flexShrink: 0,
              }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: dotColor }}>
                  {title}
                  {hasEscalationMeta ? ` (Stage ${meta.stage})` : ''}
                </span>
                <span style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>
                  {formatDateTime(entry.timestamp)}
                </span>
              </div>

              {entry.note && (
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3, lineHeight: 1.4 }}>
                  {entry.note}
                </div>
              )}

              {hasEscalationMeta && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 5, fontSize: 10, color: 'var(--text-tertiary)' }}>
                  {meta.previousFee != null && meta.updatedFee != null && (
                    <span>
                      Fee: <strong style={{ color: 'var(--brand)' }}>{formatPrice(meta.previousFee)} → {formatPrice(meta.updatedFee)}</strong>
                    </span>
                  )}
                  {meta.eligibleAgentsCount != null && (
                    <span>Eligible agents: <strong style={{ color: 'var(--text-primary)' }}>{meta.eligibleAgentsCount}</strong></span>
                  )}
                  <span>
                    Rebroadcast: <strong style={{ color: meta.rebroadcastSuccess ? 'var(--green)' : 'var(--amber)' }}>
                      {meta.rebroadcastSuccess ? 'Sent' : 'No agents online'}
                    </strong>
                  </span>
                </div>
              )}

              {entry.eventType === 'order_auto_cancelled' && meta.cancellationReason && (
                <div style={{ fontSize: 10, color: 'var(--red)', marginTop: 4 }}>
                  Reason: {meta.cancellationReason}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default OrderTimeline;
