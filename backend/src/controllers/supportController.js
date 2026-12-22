import SupportTicket from '../models/SupportTicket.js';
import Booking from '../models/Booking.js';
import Provider from '../models/Provider.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';

const isAdmin = (user) => ['admin', 'superadmin'].includes(user.role);

const canAccessBooking = async (booking, user) => {
  if (!booking) return false;
  if (String(booking.customer) === String(user._id) || isAdmin(user)) return true;
  if (user.role !== 'provider') return false;
  const provider = await Provider.findOne({ user: user._id }).select('_id').lean();
  return Boolean(provider && String(booking.provider) === String(provider._id));
};

export const createTicket = catchAsync(async (req, res) => {
  const subject = String(req.body.subject || '').trim();
  const message = String(req.body.message || '').trim();
  if (subject.length < 4 || subject.length > 160) throw new AppError('Subject must be 4–160 characters.', 400);
  if (message.length < 10 || message.length > 4000) throw new AppError('Message must be 10–4000 characters.', 400);
  let booking = null;
  if (req.body.bookingId) {
    booking = await Booking.findById(req.body.bookingId).select('_id customer provider').lean();
    if (!booking) throw new AppError('Booking not found.', 404);
    if (!(await canAccessBooking(booking, req.user))) throw new AppError('You cannot open a ticket for this booking.', 403);
  }
  const categories = ['general', 'booking', 'payment', 'refund', 'provider', 'customer_safety', 'quality', 'other'];
  const category = categories.includes(req.body.category) ? req.body.category : 'general';
  const ticket = await SupportTicket.create({
    user: req.user._id, booking: booking?._id || null, subject, message, category,
    auditLog: [{ actor: req.user._id, action: 'created', note: booking ? `Linked to booking ${booking._id}` : 'General support request' }],
  });
  res.status(201).json({ success: true, data: ticket });
});

export const getMyTickets = catchAsync(async (req, res) => {
  const tickets = await SupportTicket.find({ user: req.user._id })
    .populate('booking', 'bookingId status scheduledAt').populate('replies.user', 'name role').sort('-createdAt');
  res.json({ success: true, data: tickets });
});

export const getAllTickets = catchAsync(async (req, res) => {
  const filter = {};
  if (['open', 'in_progress', 'resolved', 'closed'].includes(req.query.status)) filter.status = req.query.status;
  const tickets = await SupportTicket.find(filter).populate('user', 'name email phone role')
    .populate('booking', 'bookingId status scheduledAt').populate('assignedTo', 'name email')
    .sort({ priority: -1, createdAt: 1 }).limit(200);
  res.json({ success: true, data: tickets });
});

export const replyToTicket = catchAsync(async (req, res) => {
  const message = String(req.body.message || '').trim();
  if (message.length < 2 || message.length > 4000) throw new AppError('Reply must be 2–4000 characters.', 400);
  const ticket = await SupportTicket.findById(req.params.id);
  if (!ticket) throw new AppError('Ticket not found.', 404);
  if (!isAdmin(req.user) && String(ticket.user) !== String(req.user._id)) throw new AppError('You cannot reply to this ticket.', 403);
  if (ticket.status === 'closed') throw new AppError('This ticket is closed.', 409);
  ticket.replies.push({ user: req.user._id, message });
  ticket.auditLog.push({ actor: req.user._id, action: 'reply_added' });
  if (isAdmin(req.user) && ticket.status === 'open') ticket.status = 'in_progress';
  await ticket.save();
  res.status(201).json({ success: true, data: ticket });
});

export const updateTicket = catchAsync(async (req, res) => {
  const ticket = await SupportTicket.findById(req.params.id);
  if (!ticket) throw new AppError('Ticket not found.', 404);
  const changes = [];
  if (req.body.status !== undefined) {
    if (!['open', 'in_progress', 'resolved', 'closed'].includes(req.body.status)) throw new AppError('Invalid ticket status.', 400);
    if (ticket.status !== req.body.status) {
      ticket.status = req.body.status;
      changes.push({ action: req.body.status === 'resolved' ? 'resolved' : 'status_changed', note: req.body.resolutionNote || '' });
    }
  }
  if (req.body.priority !== undefined) {
    if (!['low', 'medium', 'high'].includes(req.body.priority)) throw new AppError('Invalid ticket priority.', 400);
    if (ticket.priority !== req.body.priority) { ticket.priority = req.body.priority; changes.push({ action: 'priority_changed', note: req.body.priority }); }
  }
  if (req.body.assignedTo !== undefined) {
    ticket.assignedTo = req.body.assignedTo || null;
    changes.push({ action: 'assigned', note: ticket.assignedTo ? String(ticket.assignedTo) : 'Unassigned' });
  }
  if (req.body.resolutionNote !== undefined) {
    const note = String(req.body.resolutionNote).trim();
    if (note.length > 2000) throw new AppError('Resolution note is too long.', 400);
    ticket.resolutionNote = note;
  }
  if (!changes.length && req.body.resolutionNote === undefined) throw new AppError('No supported ticket updates were provided.', 400);
  changes.forEach((change) => ticket.auditLog.push({ actor: req.user._id, ...change }));
  await ticket.save();
  res.json({ success: true, data: ticket });
});
