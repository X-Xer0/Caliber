import { config } from 'dotenv';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import app from './src/app.js';
import connectDB from './src/config/database.js';

// Load the backend-local env file regardless of the working directory.
config({
  path: join(dirname(fileURLToPath(import.meta.url)), '.env'),
});

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '127.0.0.1';

await connectDB();

const server = app.listen(PORT, HOST, () => {
  console.log(`🚀 Server running on http://${HOST}:${PORT}`);
  console.log(`📊 Environment: ${process.env.NODE_ENV || 'development'}`);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', err => {
  console.error('❌ Unhandled Rejection:', err.message);
  server.close(() => process.exit(1));
});
