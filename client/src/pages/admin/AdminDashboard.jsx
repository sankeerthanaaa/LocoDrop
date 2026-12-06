import { useState, useEffect, useCallback } from 'react'
import { getAllOrders } from '../../api/orders'
import StatusBadge from '../../components/common/StatusBadge'
import OrderTimeline from '../../components/common/OrderTimeline'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import NotificationBell from '../../components/common/NotificationBell'
import useSocketEvent from '../../hooks/useSocket'
import { useSocket } from '../../context/SocketContext'
import { formatPrice, formatTime, formatDateTime, getInitials } from '../../utils/formatters'
import { useNavigate } from 'react-router-dom'

const FILTERS = ['All', 'posted', 'accepted', 'picked_up', 'delivered', 'cancelled']

// Icons
const IconDownload = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
    <polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
  </svg>
)
const IconPackage = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/>
  </svg>
)
const IconCheckCircle = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
  </svg>
)
const IconActivity = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
  </svg>
)
const IconClock = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
  </svg>
)

export default function AdminDashboard() {
  const [orders,  setOrders]  = useState([])
  const [loading, setLoading] = useState(true)
  const [filter,  setFilter]  = useState('All')
  const [selectedOrder, setSelectedOrder] = useState(null)
  const navigate = useNavigate()
  const socket = useSocket()

  useEffect(() => {
    getAllOrders().then(r => { setOrders(r.data); setLoading(false) }).catch(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (socket) socket.emit('join:admin')
  }, [socket])

  const syncSelected = useCallback((orderId, patchFn) => {
    setOrders(prev => prev.map(o => o._id === orderId ? patchFn(o) : o))
    setSelectedOrder(prev => prev && prev._id === orderId ? patchFn(prev) : prev)
  }, [])

  useSocketEvent('new:order', useCallback(order => {
    setOrders(prev => prev.some(o => o._id === order._id) ? prev : [order, ...prev])
  }, []))

  useSocketEvent('order:accepted', useCallback(data => {
    syncSelected(data.orderId, o => ({
      ...o,
      status: 'accepted',
      agent: { _id: data.agentId, name: data.agentName },
      statusHistory: data.statusHistory || o.statusHistory,
    }))
  }, [syncSelected]))

  useSocketEvent('order:status', useCallback(data => {
    syncSelected(data.orderId, o => ({
      ...o,
      status: data.status,
      deliveredAt: data.deliveredAt || o.deliveredAt,
      otpStatus: data.otpStatus || o.otpStatus,
      statusHistory: data.statusHistory || o.statusHistory,
    }))
  }, [syncSelected]))

  useSocketEvent('order:price_updated', useCallback(data => {
    syncSelected(data.orderId, o => ({
      ...o,
      price: data.price,
      escalation: data.escalation || o.escalation,
      statusHistory: data.statusHistory || o.statusHistory,
    }))
  }, [syncSelected]))

  useSocketEvent('order:escalated', useCallback(data => {
    syncSelected(data.orderId, o => ({
      ...o,
      price: data.updatedFee ?? o.price,
      escalation: data.escalation || o.escalation,
      statusHistory: data.statusHistory || o.statusHistory,
    }))
  }, [syncSelected]))

  useSocketEvent('order:cancelled', useCallback(data => {
    syncSelected(data.orderId, o => ({
      ...o,
      status: 'cancelled',
      cancellationReason: data.cancellationReason || o.cancellationReason,
      cancelledAt: data.cancelledAt || o.cancelledAt,
      escalation: data.escalation || o.escalation,
      statusHistory: data.statusHistory || o.statusHistory,
    }))
  }, [syncSelected]))

  const stats = {
    total:     orders.length,
    delivered: orders.filter(o => o.status === 'delivered').length,
    active:    orders.filter(o => ['accepted','picked_up'].includes(o.status)).length,
    posted:    orders.filter(o => o.status === 'posted').length,
  }

  const filtered = filter === 'All' ? orders : orders.filter(o => o.status === filter)

  return (
    <>
      <div className="topbar">
        <div className="topbar-title">Admin Dashboard</div>
        <div className="topbar-actions">
          <NotificationBell />
        </div>
      </div>

      <div className="page-scroll">
        {/* Stats */}
        <div className="stats-grid">
          {[
            { label: 'Total Orders',  val: stats.total,     Icon: IconPackage,     bg: 'var(--accent-light)',  color: 'var(--brand)',  change: '+12% this week' },
            { label: 'Delivered',     val: stats.delivered, Icon: IconCheckCircle, bg: 'var(--green-light)',   color: 'var(--green)',  change: '+8% this week' },
            { label: 'Active Now',    val: stats.active,    Icon: IconActivity,    bg: 'var(--amber-light)',   color: 'var(--amber)',  change: 'Live count' },
            { label: 'Pending',       val: stats.posted,    Icon: IconClock,       bg: 'var(--purple-light)',  color: 'var(--purple)', change: 'Awaiting agent' },
          ].map(s => (
            <div key={s.label} className="stat-card">
              <div className="stat-icon" style={{ background: s.bg, color: s.color }}>
                <s.Icon />
              </div>
              <div className="stat-val" style={{ color: s.color }}>{s.val}</div>
              <div className="stat-label">{s.label}</div>
              <div className="stat-change stat-up">{s.change}</div>
            </div>
          ))}
        </div>

        <div style={{ marginTop: 24 }}>
          <div className="section-header">
            <div className="section-title">All Orders</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {FILTERS.map(f => (
                <div key={f} className={`filter-chip ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>
                  {f === 'All' ? 'All' : f.replace('_', ' ')}
                </div>
              ))}
            </div>
          </div>

          <div className="table-wrap">
            {loading ? <LoadingSpinner /> : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Order ID</th>
                    <th>Sender</th>
                    <th>Agent</th>
                    <th>Pickup</th>
                    <th>Status</th>
                    <th>Amount</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(order => (
                    <tr key={order._id} style={{ cursor: 'pointer' }} onClick={() => setSelectedOrder(order)}>
                      <td className="td-id">#{order._id?.slice(-6).toUpperCase()}</td>
                      <td>
                        <div className="td-agent-wrap">
                          <div className="td-av" style={{ background: 'var(--accent-light)', color: 'var(--brand)' }}>
                            {getInitials(order.sender?.name || 'SN')}
                          </div>
                          <span className="td-name">{order.sender?.name || '—'}</span>
                        </div>
                      </td>
                      <td>
                        {order.agent ? (
                          <div className="td-agent-wrap">
                            <div className="td-av" style={{ background: 'var(--green-light)', color: 'var(--green-dark)' }}>
                              {getInitials(order.agent?.name || 'AG')}
                            </div>
                            <span className="td-name">{order.agent?.name}</span>
                          </div>
                        ) : <span style={{ color: 'var(--text-tertiary)', fontSize: 11 }}>Unassigned</span>}
                      </td>
                      <td style={{ maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {order.pickupAddress}
                      </td>
                      <td><StatusBadge status={order.status} /></td>
                      <td style={{ fontWeight: 700, color: 'var(--green)', fontFamily: 'Orbitron, sans-serif', fontSize: 11 }}>{formatPrice(order.price)}</td>
                      <td style={{ color: 'var(--text-secondary)', fontSize: 11 }}>{formatTime(order.createdAt)}</td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: 28 }}>No orders found</td></tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Admin Order Detail & Timeline Modal */}
      {selectedOrder && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(25, 27, 29, 0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}
          onClick={() => setSelectedOrder(null)}
        >
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-lg)',
              padding: 22,
              width: 480,
              maxWidth: '100%',
              maxHeight: '85vh',
              overflowY: 'auto',
              boxShadow: 'var(--shadow-lg)',
              position: 'relative',
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <div style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 12, fontWeight: 700, color: 'var(--brand)' }}>
                  Order #{selectedOrder._id?.slice(-6).toUpperCase()}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>
                  {formatDateTime(selectedOrder.createdAt)}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <StatusBadge status={selectedOrder.status} />
                <button
                  onClick={() => setSelectedOrder(null)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: 18, lineHeight: 1 }}
                  title="Close"
                >
                  ×
                </button>
              </div>
            </div>

            {selectedOrder.status === 'cancelled' && selectedOrder.cancellationReason && (
              <div style={{
                marginBottom: 14,
                background: 'var(--red-light)',
                border: '1px solid rgba(248, 113, 113, 0.35)',
                borderRadius: 'var(--radius-md)',
                padding: '9px 11px',
                fontSize: 11,
                color: 'var(--red)',
              }}>
                <strong>Cancellation Reason:</strong> {selectedOrder.cancellationReason}
              </div>
            )}

            <div style={{ display: 'grid', gap: 4, marginBottom: 16 }}>
              <div className="info-row"><span className="info-key">Fee</span><span className="info-val" style={{ color: 'var(--brand)', fontFamily: 'Orbitron, sans-serif' }}>{formatPrice(selectedOrder.price)}</span></div>
              {(selectedOrder.escalation?.stage || 0) > 0 && (
                <div className="info-row"><span className="info-key">Escalation Stage</span><span className="info-val" style={{ color: 'var(--amber)' }}>Stage {selectedOrder.escalation.stage}</span></div>
              )}
              <div className="info-row"><span className="info-key">Sender</span><span className="info-val">{selectedOrder.sender?.name || '—'}</span></div>
              <div className="info-row"><span className="info-key">Agent</span><span className="info-val">{selectedOrder.agent?.name || 'Unassigned'}</span></div>
              {selectedOrder.receiverName && (
                <div className="info-row"><span className="info-key">Receiver</span><span className="info-val">{selectedOrder.receiverName} ({selectedOrder.receiverPhone || '—'})</span></div>
              )}
              <div className="info-row"><span className="info-key">OTP Verified</span><span className="info-val" style={{ color: selectedOrder.otpStatus?.verifiedAt ? 'var(--green)' : 'var(--text-secondary)' }}>{selectedOrder.otpStatus?.verifiedAt ? 'Verified' : 'Pending'}</span></div>
            </div>

            <div className="detail-section-title" style={{ marginBottom: 8 }}>Order & Escalation Timeline</div>
            <OrderTimeline statusHistory={selectedOrder.statusHistory} />
          </div>
        </div>
      )}
    </>
  )
}