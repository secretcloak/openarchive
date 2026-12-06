'use strict';
const request = require('supertest');

/** Fetches a page and returns the CSRF token embedded in its form. */
async function csrfFrom(agent, path) {
  const res = await agent.get(path);
  const match = res.text.match(/name="_csrf" value="([^"]+)"/);
  if (!match) throw new Error(`No CSRF token on ${path}`);
  return match[1];
}

function newAgent(app) {
  return request.agent(app);
}

module.exports = { csrfFrom, newAgent };
