'use strict';

/**
 * server.js
 * ---------
 * Zero-dependency REST API backend for a blood donation app.
 * Uses only Node's built-in http + node:sqlite modules, so it runs with
 * nothing more than `node server.js` - no `npm install` required.
 *
 * Endpoints:
 *   GET  /api/health
 *   GET  /api/stats
 *   GET  /api/donors?bloodGroup=O%2B&city=chennai
 *   POST /api/donors                 { name, phone, bloodGroup, city, lastDonated? }
 *   GET  /api/requests?bloodGroup=&city=&status=
 *   POST /api/requests                { patientName, bloodGroup, hospital, city, contact, urgency? }
 *   POST /api/requests/:id/fulfill    marks a request as fulfilled
 *
 * API-only build - there is no frontend here. Any client (a web app, a
 * native Android/iOS app, Postman, curl) can talk to this over HTTP/JSON.
 * CORS is open so a browser-based frontend hosted anywhere can call it too.
 */

const http = require('node:http');
const { URL } = require('node:url');

const db = require('./db');

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { error: message });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let tooLarge = false;
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        tooLarge = true;
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (tooLarge) return;
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidPhone(value) {
  return typeof value === 'string' && /^[0-9]{10}$/.test(value.trim());
}

// ---------- Route handlers ----------

async function handleGetDonors(req, res, query) {
  const donors = db.listDonors({
    bloodGroup: query.get('bloodGroup') || undefined,
    city: query.get('city') || undefined,
  });
  sendJson(res, 200, { donors });
}

async function handleCreateDonor(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendError(res, 400, err.message);
  }

  const { name, phone, bloodGroup, city, lastDonated } = body;

  if (!isNonEmptyString(name)) return sendError(res, 422, 'name is required');
  if (!isValidPhone(phone)) return sendError(res, 422, 'phone must be a 10-digit number');
  if (!db.VALID_BLOOD_GROUPS.includes(bloodGroup)) {
    return sendError(res, 422, `bloodGroup must be one of ${db.VALID_BLOOD_GROUPS.join(', ')}`);
  }
  if (!isNonEmptyString(city)) return sendError(res, 422, 'city is required');

  const donor = db.createDonor({
    name: name.trim(),
    phone: phone.trim(),
    bloodGroup,
    city: city.trim(),
    lastDonated: lastDonated || null,
  });
  sendJson(res, 201, { donor });
}

async function handleGetRequests(req, res, query) {
  const requests = db.listRequests({
    bloodGroup: query.get('bloodGroup') || undefined,
    city: query.get('city') || undefined,
    status: query.get('status') || undefined,
  });
  sendJson(res, 200, { requests });
}

async function handleCreateRequest(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendError(res, 400, err.message);
  }

  const { patientName, bloodGroup, hospital, city, contact, urgency } = body;

  if (!isNonEmptyString(patientName)) return sendError(res, 422, 'patientName is required');
  if (!db.VALID_BLOOD_GROUPS.includes(bloodGroup)) {
    return sendError(res, 422, `bloodGroup must be one of ${db.VALID_BLOOD_GROUPS.join(', ')}`);
  }
  if (!isNonEmptyString(hospital)) return sendError(res, 422, 'hospital is required');
  if (!isNonEmptyString(city)) return sendError(res, 422, 'city is required');
  if (!isValidPhone(contact)) return sendError(res, 422, 'contact must be a 10-digit number');
  const urgencyValue = urgency && db.VALID_URGENCY.includes(urgency) ? urgency : 'Normal';

  const request = db.createRequest({
    patientName: patientName.trim(),
    bloodGroup,
    hospital: hospital.trim(),
    city: city.trim(),
    contact: contact.trim(),
    urgency: urgencyValue,
  });
  sendJson(res, 201, { request });
}

async function handleFulfillRequest(req, res, id) {
  const updated = db.closeRequest(id);
  if (!updated) return sendError(res, 404, 'Request not found');
  sendJson(res, 200, { request: updated });
}

async function handleStats(req, res) {
  sendJson(res, 200, db.getStats());
}

// ---------- Root route ----------

function sendApiIndex(req, res) {
  sendJson(res, 200, {
    service: 'uyir-kodai-backend',
    status: 'ok',
    endpoints: [
      'GET  /api/health',
      'GET  /api/stats',
      'GET  /api/donors',
      'POST /api/donors',
      'GET  /api/requests',
      'POST /api/requests',
      'POST /api/requests/:id/fulfill',
    ],
  });
}

// ---------- Router ----------

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const { pathname, searchParams } = requestUrl;
  const method = req.method || 'GET';

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }

  try {
    if (pathname === '/api/health' && method === 'GET') {
      return sendJson(res, 200, { status: 'ok', service: 'uyir-kodai-backend' });
    }
    if (pathname === '/api/stats' && method === 'GET') {
      return await handleStats(req, res);
    }
    if (pathname === '/api/donors' && method === 'GET') {
      return await handleGetDonors(req, res, searchParams);
    }
    if (pathname === '/api/donors' && method === 'POST') {
      return await handleCreateDonor(req, res);
    }
    if (pathname === '/api/requests' && method === 'GET') {
      return await handleGetRequests(req, res, searchParams);
    }
    if (pathname === '/api/requests' && method === 'POST') {
      return await handleCreateRequest(req, res);
    }
    const fulfillMatch = pathname.match(/^\/api\/requests\/(\d+)\/fulfill$/);
    if (fulfillMatch && method === 'POST') {
      return await handleFulfillRequest(req, res, Number(fulfillMatch[1]));
    }
    if (pathname.startsWith('/api/')) {
      return sendError(res, 404, 'Unknown API route');
    }
    if (pathname === '/' && method === 'GET') {
      return sendApiIndex(req, res);
    }

    return sendError(res, 404, 'Not found');
  } catch (err) {
    console.error('Unhandled server error:', err);
    return sendError(res, 500, 'Internal server error');
  }
});

server.listen(PORT, () => {
  console.log(`Uyir Kodai backend running at http://localhost:${PORT}`);
  console.log(`API base:  http://localhost:${PORT}/api`);
});
