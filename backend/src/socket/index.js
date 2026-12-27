import { verifyToken } from '../utils/generateToken.js';
import User from '../models/User.js';
import Booking from '../models/Booking.js';
import Provider from '../models/Provider.js';
import Chat from '../models/Chat.js';

export const initSocket = (io) => {
  io.use(async (socket, next) => {
    try {
      const cookieToken = socket.handshake.headers?.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith('token='))?.slice(6);
      const token = socket.handshake.auth?.token
        || socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '')
        || cookieToken;
      if (!token) return next(new Error('Authentication required'));
      const decoded = verifyToken(token);
      const user = await User.findById(decoded.id).select('_id role isBlocked deletedAt');
      if (!user || user.isBlocked || user.deletedAt) return next(new Error('Unauthorized'));
      socket.data.user = user;
      next();
    } catch {
      next(new Error('Invalid or expired socket token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = String(socket.data.user._id);
    socket.join(`user:${userId}`);

    socket.on('join:booking', async (bookingId, acknowledge = () => {}) => {
      try {
        if (typeof bookingId !== 'string' || bookingId.length > 100) return acknowledge({ success: false });
        const booking = await Booking.findById(bookingId).select('customer provider');
        if (!booking) return acknowledge({ success: false });
        const provider = await Provider.findOne({ user: socket.data.user._id }).select('_id');
        const isCustomer = String(booking.customer) === userId;
        const isProvider = provider && String(booking.provider) === String(provider._id);
        const isAdmin = ['admin', 'superadmin'].includes(socket.data.user.role);
        if (!isCustomer && !isProvider && !isAdmin) return acknowledge({ success: false });
        socket.join(`booking:${bookingId}`);
        acknowledge({ success: true });
      } catch {
        acknowledge({ success: false });
      }
    });

    socket.on('join:chat', async (chatId, acknowledge = () => {}) => {
      try {
        if (typeof chatId !== 'string' || chatId.length > 100) return acknowledge({ success: false });
        const chat = await Chat.findById(chatId).select('participants');
        const isParticipant = chat?.participants?.some((participant) => String(participant) === userId);
        if (!isParticipant) return acknowledge({ success: false });
        socket.join(`chat:${chatId}`);
        acknowledge({ success: true });
      } catch {
        acknowledge({ success: false });
      }
    });

    socket.on('typing', ({ chatId } = {}) => {
      if (typeof chatId !== 'string' || !socket.rooms.has(`chat:${chatId}`)) return;
      socket.to(`chat:${chatId}`).emit('chat:typing', { userId });
    });
  });
};
