import { connectDB } from './config/db.js';
import { configureCloudinary } from './config/cloudinary.js';
import { validateEnvironment } from './utils/validateEnv.js';
import http from 'http';
import { app } from './appInstance.js';
import { Server } from 'socket.io';
import { initSocket } from './socket/index.js';
import { syncCatalogue } from './scripts/sync-services.js';

const server = http.createServer(app);

const socketOrigins = [...new Set([
  ...(process.env.CLIENT_URL || 'http://localhost:3000').split(',').map((s) => s.trim()).filter(Boolean),
  'https://servdeal-frontend.onrender.com',
  'https://servdeal.in',
  'https://www.servdeal.in',
])];

const io = new Server(server, {
  cors: {
    origin: socketOrigins,
    credentials: true,
  },
});

app.set('io', io);
initSocket(io);

const PORT = process.env.PORT || 5000;

const start = async () => {
  try {
    validateEnvironment();
    await connectDB();
    const catalogue = await syncCatalogue({ connect: false });
    console.log(`✅ Master catalogue synced: ${catalogue.serviceCount} services, ${catalogue.skillCount} worker skills, ${catalogue.categoryCount} categories`);
    configureCloudinary();
    server.listen(PORT, () => {
      console.log(`✅ ServDeal API running on port ${PORT}`);
    });
  } catch (err) {
    console.error('❌ Server startup failed:', err.message);
    process.exit(1);
  }
};

start();
