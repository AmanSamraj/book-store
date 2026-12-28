import app from './app.js';
import { env } from './config/env.js';

const server = app.listen(env.port, () => {
  console.log(`Bookstore API ready at http://localhost:${env.port}`);
});

server.on('error', (error) => {
  console.error('HTTP server failed to start:', error);
  process.exitCode = 1;
});

let shuttingDown = false;
function shutdown(reason, exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${reason}: closing HTTP server…`);

  const forceExit = setTimeout(() => {
    console.error('Graceful shutdown timed out; closing remaining connections.');
    server.closeAllConnections?.();
    process.exit(exitCode || 1);
  }, 10_000);
  forceExit.unref();

  server.close((error) => {
    clearTimeout(forceExit);
    if (error) {
      console.error('Error while closing HTTP server:', error);
      process.exitCode = 1;
    } else {
      console.log('HTTP server closed.');
    }
    process.exit(exitCode || process.exitCode || 0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
  shutdown('Unhandled rejection', 1);
});
