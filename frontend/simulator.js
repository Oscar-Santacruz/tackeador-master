import { WebSocketServer } from 'ws';

const wss = new WebSocketServer({ port: 8080 });

let pulses = 0;

console.log('Pulse simulator started on ws://localhost:8080');
console.log('Connect your frontend to test. Pulses increase randomly every second.');

wss.on('connection', (ws) => {
  console.log('Frontend connected');

  // Send initial state
  ws.send(JSON.stringify({ pulses }));

  const interval = setInterval(() => {
    // Simulate pulses: add random amount (1-10) every second
    const increment = Math.floor(Math.random() * 10) + 1;
    pulses += increment;
    ws.send(JSON.stringify({ pulses }));
    console.log(`Sent pulses: ${pulses} (+${increment})`);
  }, 1000);

  ws.on('close', () => {
    clearInterval(interval);
    console.log('Frontend disconnected');
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
    clearInterval(interval);
  });
});

process.on('SIGINT', () => {
  console.log('Shutting down simulator...');
  wss.close();
  process.exit(0);
});