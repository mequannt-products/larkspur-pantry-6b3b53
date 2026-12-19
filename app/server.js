import fs from 'node:fs';
import { createApp } from '../lib/app-kit.js';
import { ticketCreated } from './ticket.js';
import { approvalDecided, refundSettled, scheduled } from './handlers.js';

const mold = JSON.parse(fs.readFileSync(new URL('./mold.json', import.meta.url), 'utf8'));

await createApp({
  mold,
  handlers: {
    'ticket.created': ticketCreated,
    'approval.decided': approvalDecided,
    'refund.settled': refundSettled,
    'schedule.*': scheduled,
    '*': async () => ({ status: 'deferred', summary: 'Recorded for a person.' }),
  },
});
