import express from 'express';
import { createServer } from 'node:http';
import { api } from '../../src/server.js';

const app = express();
app.use(api);

export default createServer(app);
